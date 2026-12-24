import { and, asc, count, inArray, isNotNull, isNull, lte, sql } from 'drizzle-orm';
import { BOARD_TRASH_DAYS } from '@canvasflow/types';
import type { Database } from '../client.js';
import { accountDeletions } from '../schema/account-deletion.js';
import { boards } from '../schema/boards.js';
import { listFolder, type ObjectStore } from './account-purge.js';
import { boardStorageFolder, eraseDueBoard } from './board-trash.js';

/**
 * The nightly erase of the Recycle bin: every board whose 30 days are up, its
 * pictures first, then the board and everything that hangs off it. Kept here,
 * typechecked and tested with the rest of the package, so the script that
 * runs it only has to connect things.
 *
 * Restoring stops at `purgeAfter`, so nothing here races a person: a board it
 * reaches is one nobody can bring back any more.
 */

/**
 * How many boards one run erases at most. Far more than a day's deletes at
 * CanvasFlow's size; more than this due at once is far likelier a bug than
 * real, so the job erases this many and then fails loudly.
 */
export const BOARD_PURGE_LIMIT = 200;

/**
 * Deleted, but with no time set to erase it: neither in the Recycle bin nor
 * hidden by an account deletion still waiting, which brings its boards back by
 * this exact timestamp, or erases them itself.
 *
 * The one way such a board comes about is a delete answered by a gateway from
 * before the Recycle bin, in the minutes between its migration and the deploy
 * after it.
 */
function unclocked(boardIds?: readonly string[]) {
  return and(
    isNotNull(boards.deletedAt),
    isNull(boards.purgeAfter),
    sql`not exists (
      select 1 from ${accountDeletions}
      where ${accountDeletions.userId} = ${boards.ownerId}
        and ${accountDeletions.status} = 'scheduled'
        and ${accountDeletions.requestedAt} = ${boards.deletedAt}
    )`,
    boardIds ? inArray(boards.id, [...boardIds]) : undefined,
  );
}

/**
 * Give such boards the Recycle bin's 30 days, counted from when they were
 * deleted, as every other delete has them. Returns how many; a dry run only
 * counts.
 */
export async function clockUnclockedBoards(
  db: Database,
  dryRun: boolean,
  boardIds?: readonly string[],
): Promise<number> {
  if (dryRun) {
    const [row] = await db.select({ n: count() }).from(boards).where(unclocked(boardIds));
    return row?.n ?? 0;
  }
  const clocked = await db
    .update(boards)
    .set({ purgeAfter: sql`${boards.deletedAt} + make_interval(days => ${BOARD_TRASH_DAYS}::int)` })
    .where(unclocked(boardIds))
    .returning({ id: boards.id });
  return clocked.length;
}

/** In the Recycle bin, and its time is up. */
function due(now: Date, boardIds?: readonly string[]) {
  return and(
    isNotNull(boards.deletedAt),
    isNotNull(boards.purgeAfter),
    lte(boards.purgeAfter, now),
    boardIds ? inArray(boards.id, [...boardIds]) : undefined,
  );
}

/** One board the run erased — or, on a dry run, would have. */
export interface PurgedBoard {
  boardId: string;
  files: number;
}

export interface BoardPurgeReport {
  dryRun: boolean;
  /** Deleted boards that had no time to erase them, and now do. */
  clocked: number;
  purged: PurgedBoard[];
  /** Left as they were, apart from any pictures already gone; the next run tries again. */
  failed: { boardId: string; error: string }[];
  /** Due, but past this run's limit. */
  waiting: number;
}

export interface BoardPurgeOptions {
  db: Database;
  store: ObjectStore;
  /** Count what would go, and change nothing. */
  dryRun: boolean;
  now?: Date;
  limit?: number;
  /** Only these boards — for a test sharing its database with other work. */
  boardIds?: readonly string[];
}

/**
 * Erase every board whose time in the Recycle bin is up, oldest first, up to
 * the limit — after giving a time to any deleted board that has none.
 *
 * One board failing does not stop the others: it is reported, left for the
 * next run, and makes the job fail so somebody looks.
 */
export async function runBoardPurge(options: BoardPurgeOptions): Promise<BoardPurgeReport> {
  const { db, store, dryRun, now = new Date(), limit = BOARD_PURGE_LIMIT, boardIds } = options;

  const clocked = await clockUnclockedBoards(db, dryRun, boardIds);

  const [total] = await db.select({ n: count() }).from(boards).where(due(now, boardIds));
  const batch = await db
    .select({ id: boards.id })
    .from(boards)
    .where(due(now, boardIds))
    .orderBy(asc(boards.purgeAfter), asc(boards.id))
    .limit(limit);

  const report: BoardPurgeReport = {
    dryRun,
    clocked,
    purged: [],
    failed: [],
    waiting: Math.max(0, (total?.n ?? 0) - batch.length),
  };

  for (const { id } of batch) {
    try {
      if (dryRun) {
        const files = (await listFolder(store, boardStorageFolder(id))).length;
        report.purged.push({ boardId: id, files });
        continue;
      }
      const erased = await eraseDueBoard(db, store, id, now);
      // Gone already — erased by an account deletion's own purge in between.
      if (erased) report.purged.push({ boardId: id, files: erased.files });
    } catch (error) {
      report.failed.push({
        boardId: id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return report;
}
