import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { desc, eq, sql } from 'drizzle-orm';
import { PLAN_ALLOWANCES, WORKSPACE_PLANS } from '@canvasflow/types';
import type { Database } from '../client.js';
import { boardVersions } from '../schema/boards.js';

const compress = promisify(gzip);

/**
 * A board's version history: what is kept of how it looked before.
 *
 * The newest version follows the board. Each save writes over it until it is
 * ten minutes old or the drawing has rested for two, and the save after that
 * starts another, leaving it as it was. So a board always has its latest
 * drawing as a version, and what somebody finished and left alone is still
 * there after the next person changes it, minutes later or weeks.
 */
export const BOARD_VERSION_WINDOW_MS = 10 * 60 * 1000;

/**
 * A rest this long ends a version early. Well past the 30 seconds that steady
 * drawing can go between saves, so only a real pause counts.
 */
export const BOARD_VERSION_PAUSE_MS = 2 * 60 * 1000;

/** For this many days every version is kept; older ones thin out to the last of each day. */
export const BOARD_VERSION_FULL_DAYS = 7;

/** How long a workspace that moves to a smaller plan keeps the larger one's history. */
export const BOARD_VERSION_GRACE_DAYS = 30;

export interface RecordVersionInput {
  boardId: string;
  authorId: string;
  /** The drawing as JSON. The same drawing must always give the same text. */
  drawing: string;
  /** When the board looked like this. */
  at?: Date;
  windowMs?: number;
}

export type RecordVersionOutcome = 'started' | 'updated' | 'unchanged';

/** Keep this drawing: in the version still being written, or as the start of another. */
export async function recordBoardVersion(
  db: Database,
  input: RecordVersionInput,
): Promise<RecordVersionOutcome> {
  const { boardId, authorId, at = new Date(), windowMs = BOARD_VERSION_WINDOW_MS } = input;
  const contentHash = createHash('sha256').update(input.drawing).digest('hex');

  const [newest] = await db
    .select({
      id: boardVersions.id,
      label: boardVersions.label,
      contentHash: boardVersions.contentHash,
      createdAt: boardVersions.createdAt,
      updatedAt: boardVersions.updatedAt,
    })
    .from(boardVersions)
    .where(eq(boardVersions.boardId, boardId))
    .orderBy(desc(boardVersions.createdAt))
    .limit(1);
  if (newest?.contentHash === contentHash) return 'unchanged';

  const drawing = new Uint8Array(await compress(input.drawing));
  const content = { authorId, drawing, contentHash, sizeBytes: drawing.length, updatedAt: at };

  // One somebody named is theirs, and is never written over.
  const stillOpen =
    newest?.label === null &&
    at.getTime() - newest.createdAt.getTime() < windowMs &&
    at.getTime() - newest.updatedAt.getTime() < BOARD_VERSION_PAUSE_MS;
  if (newest && stillOpen) {
    await db.update(boardVersions).set(content).where(eq(boardVersions.id, newest.id));
    return 'updated';
  }
  await db.insert(boardVersions).values({ boardId, ...content, createdAt: at });
  return 'started';
}

/** Whether a board has any history yet. */
export async function hasBoardVersion(db: Database, boardId: string): Promise<boolean> {
  const rows = await db
    .select({ id: boardVersions.id })
    .from(boardVersions)
    .where(eq(boardVersions.boardId, boardId))
    .limit(1);
  return rows.length > 0;
}

/**
 * Delete the versions no plan keeps any longer. Returns how many went.
 *
 * A version's age counts from when the next one replaced it, not from when it
 * was drawn: a board untouched for a month still looked like that until
 * today's edit, and that drawing is the one somebody will want back. It also
 * means a board's newest version never goes.
 *
 * What a workspace keeps is the most of the plan it is on and any it was on in
 * the last 30 days, read from the audit log.
 */
export async function pruneBoardVersions(db: Database, now: Date = new Date()): Promise<number> {
  const at = sql`${now.toISOString()}::timestamptz`;
  const planDays = sql.join(
    WORKSPACE_PLANS.map((plan) => sql`(${plan}::text, ${PLAN_ALLOWANCES[plan].historyDays}::int)`),
    sql`, `,
  );
  const result = await db.execute(sql`
    WITH plan_days(plan, days) AS (VALUES ${planDays}),
    held AS (
      SELECT id AS workspace_id, plan::text AS plan FROM workspace
      UNION
      SELECT workspace_id, metadata->>'from' FROM audit_log
      WHERE action = 'workspace.plan.changed'
        AND created_at > ${at} - make_interval(days => ${BOARD_VERSION_GRACE_DAYS}::int)
    ),
    -- No days at all means all of it.
    kept AS (
      SELECT held.workspace_id,
        CASE WHEN bool_or(plan_days.days IS NULL) THEN NULL ELSE max(plan_days.days) END AS days
      FROM held INNER JOIN plan_days ON plan_days.plan = held.plan
      GROUP BY held.workspace_id
    ),
    versions AS (
      SELECT version.id, version.label, version.updated_at, kept.days,
        lead(version.created_at) OVER (
          PARTITION BY version.board_id ORDER BY version.created_at
        ) AS replaced_at,
        row_number() OVER (
          PARTITION BY version.board_id, (version.updated_at AT TIME ZONE 'UTC')::date
          ORDER BY version.created_at DESC
        ) AS from_day_end
      FROM board_versions version
      INNER JOIN boards ON boards.id = version.board_id
      INNER JOIN kept ON kept.workspace_id = boards.workspace_id
    )
    DELETE FROM board_versions WHERE id IN (
      SELECT id FROM versions
      WHERE replaced_at < ${at} - make_interval(days => days)
        OR (
          label IS NULL AND from_day_end > 1
          AND updated_at < ${at} - make_interval(days => ${BOARD_VERSION_FULL_DAYS}::int)
        )
    )
  `);
  return result.rowCount ?? 0;
}
