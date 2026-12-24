import { useCallback, useEffect, useRef, useState } from 'react';
import { t, useT } from '../i18n';
import { listDeletedBoards, type DeletedBoard } from './workspace-api';
import { useWorkspaceChanges } from './workspace-events';

/** One workspace's Recycle bin, as far as it has got. */
export type DeletedBoards =
  | { status: 'loading' }
  | { status: 'ready'; boards: DeletedBoard[] }
  | { status: 'error'; error: string };

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Whole days until a board in the Recycle bin is deleted for good, counted
 * up: a board deleted a moment ago has all 30, and one in its last hours has 1.
 */
export function daysLeft(purgeAfter: string, now: number = Date.now()): number {
  return Math.max(1, Math.ceil((Date.parse(purgeAfter) - now) / DAY_MS));
}

/**
 * The last list read for each workspace, for as long as the tab is open.
 *
 * The window is centred, so a list that arrives after it has opened grows it
 * from both edges at once — the jump people felt as a jitter. Kept here, a
 * list read once (or ahead of the click, by `prefetchDeletedBoards`) is on
 * screen from the window's first frame, and the fresh read behind it changes
 * nothing that has not changed.
 */
const lastRead = new Map<string, { boards: DeletedBoard[]; at: number }>();
const reading = new Map<string, Promise<DeletedBoard[]>>();
const started = new Map<string, number>();

/** Long enough for a hover and the click after it to share one read; no longer. */
const FRESH_MS = 3_000;

/**
 * One read per workspace at a time, shared by whoever asks while it is on its
 * way. `fresh` starts a new one regardless, for a workspace said to have
 * changed since the last began; only the newest read is kept.
 */
function readInto(workspaceId: string, fresh = false): Promise<DeletedBoard[]> {
  const pending = reading.get(workspaceId);
  if (pending && !fresh) return pending;
  const mine = (started.get(workspaceId) ?? 0) + 1;
  started.set(workspaceId, mine);
  const next: Promise<DeletedBoard[]> = listDeletedBoards(workspaceId)
    .then((boards) => {
      if (started.get(workspaceId) === mine) lastRead.set(workspaceId, { boards, at: Date.now() });
      return boards;
    })
    .finally(() => {
      if (reading.get(workspaceId) === next) reading.delete(workspaceId);
    });
  reading.set(workspaceId, next);
  return next;
}

/**
 * Read a workspace's Recycle bin ahead of opening it — from the row as the
 * pointer reaches it, or the drawer as it opens — so the window opens full.
 * Does nothing when a read is on its way or has just landed.
 */
export function prefetchDeletedBoards(workspaceId: string): void {
  const kept = lastRead.get(workspaceId);
  if (reading.has(workspaceId) || (kept && Date.now() - kept.at < FRESH_MS)) return;
  readInto(workspaceId).catch(() => {});
}

/**
 * The boards in a workspace's Recycle bin, read when it opens, and again,
 * quietly, whenever the workspace is said to have changed — a board deleted or
 * restored here, in another tab, or by somebody else. Null reads nothing.
 *
 * A list read before is shown at once while the fresh one is fetched; only a
 * workspace never read shows "loading" first.
 *
 * `drop` takes a board off the list at once, for one just restored or
 * deleted for good, ahead of the next read.
 */
export function useDeletedBoards(workspaceId: string | null): {
  list: DeletedBoards;
  drop: (boardId: string) => void;
  retry: () => void;
} {
  const kept = (id: string | null): DeletedBoards | null => {
    const last = id ? lastRead.get(id) : undefined;
    return last ? { status: 'ready', boards: last.boards } : null;
  };
  // Kept with the workspace it is of: opened on another, the last one's list
  // is never shown for the moment before the new read starts.
  const [held, setHeld] = useState<{ of: string | null; list: DeletedBoards }>(() => ({
    of: workspaceId,
    list: kept(workspaceId) ?? { status: 'loading' },
  }));
  // Only the newest read may land: an older one answering late would put back
  // a board just restored.
  const turn = useRef(0);

  const read = useCallback(
    (quiet: boolean) => {
      if (!workspaceId) return;
      turn.current += 1;
      const mine = turn.current;
      // With a list to show, a read is always a quiet one: the list stays
      // until the new one replaces it, rather than going to "loading" and
      // back, which is a collapse and a jump.
      const shown = kept(workspaceId);
      if (shown) setHeld({ of: workspaceId, list: shown });
      else if (!quiet) setHeld({ of: workspaceId, list: { status: 'loading' } });
      const quietly = quiet || shown !== null;
      // A changed workspace needs a fresh answer, not the read already on its way.
      readInto(workspaceId, quiet).then(
        (boards) => {
          if (turn.current === mine) {
            setHeld({ of: workspaceId, list: { status: 'ready', boards } });
          }
        },
        (err: unknown) => {
          // A quiet re-read that fails leaves the list as it was.
          if (turn.current !== mine || quietly) return;
          setHeld({
            of: workspaceId,
            list: {
              status: 'error',
              error: err instanceof Error ? err.message : t('common.somethingWentWrong'),
            },
          });
        },
      );
    },
    [workspaceId],
  );

  useEffect(() => {
    read(false);
  }, [read]);

  useWorkspaceChanges(workspaceId, () => read(true));

  const drop = useCallback(
    (boardId: string) => {
      if (workspaceId) {
        const last = lastRead.get(workspaceId);
        if (last) {
          lastRead.set(workspaceId, {
            boards: last.boards.filter((board) => board.id !== boardId),
            at: last.at,
          });
        }
      }
      setHeld((prev) =>
        prev.list.status === 'ready'
          ? {
              of: prev.of,
              list: {
                status: 'ready',
                boards: prev.list.boards.filter((board) => board.id !== boardId),
              },
            }
          : prev,
      );
    },
    [workspaceId],
  );

  const retry = useCallback(() => read(false), [read]);

  // Closed (null), the last list stays, for the window sinking away with it.
  // Opened on a workspace this has not shown yet, whatever was read for it
  // before is shown at once.
  let list = held.list;
  if (workspaceId !== null && held.of !== workspaceId) {
    list = kept(workspaceId) ?? { status: 'loading' };
  }
  return { list, drop, retry };
}

/** What a row says under the board's name: who deleted it, and how long it has left. */
export function useDeletedDetail(): (board: DeletedBoard, userId: string | null) => string {
  // In the language on screen, re-rendering when it changes, unlike `t`.
  const say = useT();
  return (board, userId) =>
    [
      board.deletedBy
        ? board.deletedBy.id === userId
          ? say('trash.deletedByYou')
          : say('trash.deletedBy', { name: board.deletedBy.name })
        : null,
      say('trash.daysLeft', { count: daysLeft(board.purgeAfter) }),
    ]
      .filter(Boolean)
      .join(' · ');
}
