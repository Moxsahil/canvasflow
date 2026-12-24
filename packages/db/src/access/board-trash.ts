import { and, desc, eq, gt, isNotNull, isNull, lte, not, sql } from 'drizzle-orm';
import { BOARD_TRASH_DAYS } from '@canvasflow/types';
import type { Database } from '../client.js';
import { accountDeletions } from '../schema/account-deletion.js';
import { boards } from '../schema/boards.js';
import { users } from '../schema/users.js';
import { memberships, workspaces } from '../schema/workspaces.js';
import { emptyFolder, type ObjectStore } from './account-purge.js';
import { toBoardSummary, workspaceRoleOf, type BoardSummary } from './workspaces.js';

/**
 * Recently deleted: where a deleted board waits `BOARD_TRASH_DAYS` before it
 * is erased, and from where its owner or an admin of its workspace can bring
 * it back.
 *
 * A board is in Recently deleted exactly while `purgeAfter` is set and still
 * ahead. Deleting a board sets it (`softDeleteBoard`); restoring clears it;
 * once it has passed the board is due, and nothing but erasing it is offered.
 * Boards an account deletion hid never have it set: that deletion finishes or
 * undoes them itself, by its own timestamp, and nothing here touches them.
 *
 * Authorization lives here rather than in `resolveBoardAccess`, which answers
 * "no such board" for every deleted one — as it must, for every other route.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** When a board deleted at `deletedAt` is erased, and until when it can come back. */
export function trashPurgeAfter(deletedAt: Date): Date {
  return new Date(deletedAt.getTime() + BOARD_TRASH_DAYS * DAY_MS);
}

/**
 * The storage folder holding a board's pictures — the key the gateway writes
 * them under, `boards/<board id>/<file>`.
 *
 * Checked before it is built: a listing handed an empty or malformed id would
 * be handed `boards/`, every board's pictures, so this refuses instead.
 */
export function boardStorageFolder(boardId: string): string {
  if (!UUID.test(boardId)) {
    throw new Error(`Refusing to build a storage prefix from ${JSON.stringify(boardId)}`);
  }
  return `boards/${boardId}/`;
}

/** In Recently deleted, and still restorable. */
const inTrash = (now: Date) => and(isNotNull(boards.deletedAt), gt(boards.purgeAfter, now));

/** In Recently deleted, and its time is up: to be erased, never restored. */
const due = (now: Date) =>
  and(isNotNull(boards.deletedAt), isNotNull(boards.purgeAfter), lte(boards.purgeAfter, now));

/**
 * The owner's account deletion is waiting to finish. That erases every board
 * they own, the ones in Recently deleted too, so none of theirs is offered
 * back: a board restored now would go with the account a few days later.
 */
const ownerLeaving = sql`exists (
  select 1 from ${accountDeletions}
  where ${accountDeletions.userId} = ${boards.ownerId}
    and ${accountDeletions.status} = 'scheduled'
)`;

/** A board in Recently deleted, as the list of them shows it. */
export interface DeletedBoard extends BoardSummary {
  deletedAt: Date;
  /** When it is erased for good; it can be restored until then. */
  purgeAfter: Date;
  /** Who deleted it; null for a board deleted before that was recorded. */
  deletedBy: { id: string; name: string } | null;
}

/**
 * The boards in one workspace's Recently deleted that the caller may restore,
 * most recently deleted first: all of them for an owner or admin of the
 * workspace, and only their own boards for anyone else in it — the same
 * people who could have deleted each one.
 *
 * Null when the caller is not in the workspace, or it was deleted: the route
 * answers 404 for both, as for a workspace that does not exist.
 */
export async function listDeletedBoards(
  db: Database,
  userId: string,
  workspaceId: string,
  now: Date = new Date(),
): Promise<DeletedBoard[] | null> {
  const role = await workspaceRoleOf(db, userId, workspaceId);
  if (!role) return null;
  const runsIt = role === 'owner' || role === 'admin';

  const rows = await db
    .select({ board: boards, deleterName: users.name })
    .from(boards)
    .leftJoin(users, eq(users.id, boards.deletedBy))
    .where(
      and(
        eq(boards.workspaceId, workspaceId),
        inTrash(now),
        not(ownerLeaving),
        runsIt ? undefined : eq(boards.ownerId, userId),
      ),
    )
    .orderBy(desc(boards.deletedAt));

  return rows.flatMap(({ board, deleterName }) => {
    if (!board.deletedAt || !board.purgeAfter) return [];
    return [
      {
        ...toBoardSummary(board),
        deletedAt: board.deletedAt,
        purgeAfter: board.purgeAfter,
        deletedBy:
          board.deletedBy && deleterName !== null
            ? { id: board.deletedBy, name: deleterName }
            : null,
      },
    ];
  });
}

/** What a route needs to know about a board in Recently deleted it may act on. */
export interface DeletedBoardAccess {
  boardId: string;
  workspaceId: string;
}

/**
 * Whether the caller may restore this board, or erase it now: it is in
 * Recently deleted, its workspace still exists, and they are its owner or an
 * owner or admin of its workspace — the bar for deleting it, `canManageBoard`.
 *
 * Null for "no such board", "not in Recently deleted" and "not yours" alike,
 * so ids cannot be probed through these routes either.
 */
export async function resolveDeletedBoardAccess(
  db: Database,
  userId: string,
  boardId: string,
  now: Date = new Date(),
): Promise<DeletedBoardAccess | null> {
  const [row] = await db
    .select({
      workspaceId: boards.workspaceId,
      ownerId: boards.ownerId,
      workspaceRole: memberships.role,
    })
    .from(boards)
    .innerJoin(workspaces, and(eq(workspaces.id, boards.workspaceId), isNull(workspaces.deletedAt)))
    .leftJoin(
      memberships,
      and(eq(memberships.workspaceId, boards.workspaceId), eq(memberships.userId, userId)),
    )
    .where(and(eq(boards.id, boardId), inTrash(now), not(ownerLeaving)))
    .limit(1);

  if (!row) return null;
  const allowed =
    row.ownerId === userId || row.workspaceRole === 'owner' || row.workspaceRole === 'admin';
  return allowed ? { boardId, workspaceId: row.workspaceId } : null;
}

/**
 * Bring a board back from Recently deleted, exactly as it was: its document,
 * pictures, share links, embeds, members and pins were never removed. An
 * archived board goes back to being archived. `updatedAt` stays put, so it
 * returns to where it used to sit in the list.
 *
 * Null for a board that is not in Recently deleted any more — restored a
 * moment ago, or its time ran out.
 */
export async function restoreDeletedBoard(
  db: Database,
  boardId: string,
  now: Date = new Date(),
): Promise<BoardSummary | null> {
  const [board] = await db
    .update(boards)
    .set({ deletedAt: null, deletedBy: null, purgeAfter: null })
    .where(and(eq(boards.id, boardId), inTrash(now), not(ownerLeaving)))
    .returning();

  return board ? toBoardSummary(board) : null;
}

/**
 * Make a board in Recently deleted due now, the first step of erasing it ahead
 * of time. From here it cannot be restored or listed, so nobody brings back a
 * board whose pictures are being deleted; if the erase that follows fails, the
 * nightly job finishes it.
 *
 * False when it was not in Recently deleted.
 */
export async function markBoardForErasure(
  db: Database,
  boardId: string,
  now: Date = new Date(),
): Promise<boolean> {
  const marked = await db
    .update(boards)
    .set({ purgeAfter: now })
    .where(and(eq(boards.id, boardId), inTrash(now)))
    .returning({ id: boards.id });
  return marked.length > 0;
}

/**
 * Erase a board whose time in Recently deleted is up: its pictures first,
 * then its row, which takes everything else that hangs off it — its update
 * log, versions, members, share links, embed, pins, activity and
 * notifications.
 *
 * Files before the row, because the row is what says the folder is to be
 * emptied: a stop halfway leaves the board due, and the next try finishes it.
 * The other way round, a stop would leave pictures nothing points at.
 *
 * Null when the board is not due — never deleted, restored, not yet expired,
 * or already erased. Throws when storage would not delete every picture,
 * leaving the row for the next try.
 */
export async function eraseDueBoard(
  db: Database,
  store: ObjectStore,
  boardId: string,
  now: Date = new Date(),
): Promise<{ files: number } | null> {
  const folder = boardStorageFolder(boardId);

  const [found] = await db
    .select({ id: boards.id })
    .from(boards)
    .where(and(eq(boards.id, boardId), due(now)))
    .limit(1);
  if (!found) return null;

  const files = await emptyFolder(store, folder);

  const erased = await db
    .delete(boards)
    .where(and(eq(boards.id, boardId), due(now)))
    .returning({ id: boards.id });
  return erased.length > 0 ? { files } : null;
}
