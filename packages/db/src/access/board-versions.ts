import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';
import { and, desc, eq, gte, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import {
  BOARD_VERSION_NAME_MAX,
  PLAN_ALLOWANCES,
  WORKSPACE_PLANS,
  type BoardVersion,
} from '@canvasflow/types';
import type { Database } from '../client.js';
import { boardVersions } from '../schema/boards.js';
import { users } from '../schema/users.js';

const compress = promisify(gzip);
const decompress = promisify(gunzip);

/**
 * A board's version history: what is kept of how it looked before.
 *
 * The newest version follows the board. Each save writes over it until it is
 * ten minutes old or the drawing has rested for two, and the save after that
 * starts another, leaving it as it was. So a board always has its latest
 * drawing as a version, and what somebody finished and left alone is still
 * there after the next person changes it, minutes later or weeks. One that is
 * sealed is finished whatever its age: how the board was just before an older
 * version was brought back.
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
  /** Finish the version with this drawing, so that no later save writes over it. */
  seal?: boolean;
  /** A name for it, which finishes it as `seal` does. */
  label?: string;
}

export type RecordVersionOutcome = 'started' | 'updated' | 'unchanged';

/** Keep this drawing: in the version still being written, or as the start of another. */
export async function recordBoardVersion(
  db: Database,
  input: RecordVersionInput,
): Promise<RecordVersionOutcome> {
  const {
    boardId,
    authorId,
    at = new Date(),
    windowMs = BOARD_VERSION_WINDOW_MS,
    label = null,
    seal = label !== null,
  } = input;
  const contentHash = createHash('sha256').update(input.drawing).digest('hex');

  const [newest] = await db
    .select({
      id: boardVersions.id,
      label: boardVersions.label,
      sealed: boardVersions.sealed,
      contentHash: boardVersions.contentHash,
      createdAt: boardVersions.createdAt,
      updatedAt: boardVersions.updatedAt,
    })
    .from(boardVersions)
    .where(eq(boardVersions.boardId, boardId))
    .orderBy(desc(boardVersions.createdAt))
    .limit(1);
  if (newest?.contentHash === contentHash) {
    if (label === null ? !seal || newest.sealed : newest.label === label) return 'unchanged';
    // Only while it still holds this drawing, which a save may have written
    // over since it was read; then this one is kept below. So is one that has
    // another name already, which this does not take from it.
    const kept = await db
      .update(boardVersions)
      .set({ sealed: true, ...(label === null ? {} : { label }) })
      .where(
        and(
          eq(boardVersions.id, newest.id),
          eq(boardVersions.contentHash, contentHash),
          label === null ? undefined : isNull(boardVersions.label),
        ),
      )
      .returning({ id: boardVersions.id });
    if (kept.length > 0) return 'unchanged';
  }

  const drawing = new Uint8Array(await compress(input.drawing));
  const content = {
    authorId,
    drawing,
    contentHash,
    sizeBytes: drawing.length,
    label,
    sealed: seal,
    updatedAt: at,
  };

  // One somebody named is theirs, and is never written over.
  const stillOpen =
    newest?.label === null &&
    !newest.sealed &&
    at.getTime() - newest.createdAt.getTime() < windowMs &&
    at.getTime() - newest.updatedAt.getTime() < BOARD_VERSION_PAUSE_MS;
  if (newest && stillOpen) {
    // Asked again as it is written, for one sealed since it was read.
    const written = await db
      .update(boardVersions)
      .set(content)
      .where(and(eq(boardVersions.id, newest.id), eq(boardVersions.sealed, false)))
      .returning({ id: boardVersions.id });
    if (written.length > 0) return 'updated';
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

const DAY_MS = 24 * 60 * 60 * 1000;

export interface VersionReach {
  boardId: string;
  /** The plan's `historyDays`: null for all of it. */
  historyDays: number | null;
  now?: Date;
}

/**
 * The board's versions that its plan lets it see, by the rule the prune keeps
 * them by: a version's age counts from when the next one replaced it. What a
 * smaller plan is still keeping, in the month after a move down, is left out.
 */
function reachable(db: Database, { boardId, historyDays, now = new Date() }: VersionReach) {
  const versions = db
    .select({
      id: boardVersions.id,
      label: boardVersions.label,
      authorId: boardVersions.authorId,
      createdAt: boardVersions.createdAt,
      updatedAt: boardVersions.updatedAt,
      replacedAt: sql<Date | null>`lead(${boardVersions.createdAt}) over (
        order by ${boardVersions.createdAt}
      )`
        .mapWith(boardVersions.createdAt)
        .as('replaced_at'),
    })
    .from(boardVersions)
    .where(eq(boardVersions.boardId, boardId))
    .as('versions');
  const within =
    historyDays === null
      ? undefined
      : or(
          isNull(versions.replacedAt),
          gte(versions.replacedAt, new Date(now.getTime() - historyDays * DAY_MS)),
        );
  return { versions, within };
}

/** How many versions one page of the list holds. */
export const BOARD_VERSION_PAGE = 200;

/** A page of a board's history, newest first, without the drawings themselves. */
export async function listBoardVersions(
  db: Database,
  input: VersionReach & { before?: Date; limit?: number },
): Promise<{ versions: BoardVersion[]; nextBefore: Date | null }> {
  const { before, limit = BOARD_VERSION_PAGE } = input;
  const { versions, within } = reachable(db, input);
  // One more than asked for says whether there is another page.
  const rows = await db
    .select({
      id: versions.id,
      label: versions.label,
      createdAt: versions.createdAt,
      updatedAt: versions.updatedAt,
      authorId: versions.authorId,
      authorName: users.name,
    })
    .from(versions)
    .innerJoin(users, eq(users.id, versions.authorId))
    .where(and(within, before ? lt(versions.createdAt, before) : undefined))
    .orderBy(desc(versions.createdAt))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  return {
    versions: page.map((row) => ({
      id: row.id,
      label: row.label,
      savedAt: row.updatedAt.toISOString(),
      author: { id: row.authorId, name: row.authorName },
    })),
    nextBefore: rows.length > limit ? page.at(-1)!.createdAt : null,
  };
}

/**
 * One version with its drawing, or null when the board has no such version
 * within its plan's reach.
 */
export async function readBoardVersion(
  db: Database,
  input: VersionReach & { versionId: string },
): Promise<{ version: BoardVersion; drawing: unknown } | null> {
  const { versions, within } = reachable(db, input);
  const [row] = await db
    .select({
      label: versions.label,
      updatedAt: versions.updatedAt,
      authorId: versions.authorId,
      authorName: users.name,
      drawing: boardVersions.drawing,
    })
    .from(versions)
    .innerJoin(boardVersions, eq(boardVersions.id, versions.id))
    .innerJoin(users, eq(users.id, versions.authorId))
    .where(and(eq(versions.id, input.versionId), within));
  if (!row) return null;
  return {
    version: {
      id: input.versionId,
      label: row.label,
      savedAt: row.updatedAt.toISOString(),
      author: { id: row.authorId, name: row.authorName },
    },
    drawing: JSON.parse((await decompress(row.drawing)).toString('utf8')) as unknown,
  };
}

/** A version's name as kept: spaces tidied, and neither empty nor too long. */
export function parseVersionName(
  value: unknown,
): { ok: true; name: string } | { ok: false; error: string } {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (name.length === 0) return { ok: false, error: 'A name is needed' };
  if (name.length > BOARD_VERSION_NAME_MAX) {
    return { ok: false, error: `Names are at most ${BOARD_VERSION_NAME_MAX} characters` };
  }
  return { ok: true, name };
}

/**
 * Name a version, name it again, or take its name away with null. Returns it
 * as it then is, or null when the board has no such version within its plan's
 * reach.
 *
 * Naming one finishes it, so a save already on its way cannot write over what
 * was named; it stays finished without the name.
 */
export async function nameBoardVersion(
  db: Database,
  input: VersionReach & { versionId: string; label: string | null },
): Promise<BoardVersion | null> {
  const { versions, within } = reachable(db, input);
  const found = db
    .select({ id: versions.id })
    .from(versions)
    .where(and(eq(versions.id, input.versionId), within));
  const [row] = await db
    .update(boardVersions)
    .set({ label: input.label, sealed: true })
    .where(inArray(boardVersions.id, found))
    .returning({ authorId: boardVersions.authorId, updatedAt: boardVersions.updatedAt });
  if (!row) return null;
  const [author] = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, row.authorId));
  return {
    id: input.versionId,
    label: input.label,
    savedAt: row.updatedAt.toISOString(),
    author: { id: row.authorId, name: author?.name ?? '' },
  };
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
