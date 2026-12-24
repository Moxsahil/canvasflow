import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { RotateCcw, Trash2 } from 'lucide-react';
import { BOARD_TRASH_DAYS } from '@canvasflow/types';
import { cn } from '@/lib/utils';
import { useT } from '../i18n';
import { EASE, SCROLLBAR } from '../settings/settings-ui';
import { SurfaceWindow, WindowButton, WindowFooter, WindowHeader } from '../ui/SurfaceWindow';
import type { SurfaceTheme } from '../ui/surface-palette';
import { usePhoneWindow } from '../ui/breakpoints';
import { ColorDot } from './board-presentation';
import { DeleteWarningDialog } from './DeleteWarningDialog';
import { PhoneRecycleBinSheet } from './PhoneRecycleBinSheet';
import { useDeletedBoards, useDeletedDetail, type DeletedBoards } from './useDeletedBoards';
import type { BoardSwitcherState } from './useBoardSwitcher';
import { eraseBoard, restoreBoard, type DeletedBoard } from './workspace-api';
import { announceWorkspaceChanged } from './workspace-events';

interface RecycleBinDialogProps {
  state: BoardSwitcherState;
  /** The theme on screen — the window carries its own palette for each. */
  theme: SurfaceTheme;
}

/**
 * Recycle bin: the boards deleted from one workspace in the last
 * `BOARD_TRASH_DAYS` days, each with how long it has left, and the two things
 * to do with one — restore it, or delete it for good now.
 *
 * Owners and admins of the workspace see every board deleted from it; anyone
 * else sees the ones they own. Both are the server's answer, not decided here.
 * A restored board goes back where it was, and every list re-reads at once.
 */
export function RecycleBinDialog({ state, theme }: RecycleBinDialogProps) {
  const t = useT();
  const titleId = useId();
  const phone = usePhoneWindow();
  const open = state.trashWorkspaceId;
  const { closeTrash } = state;

  // What the window shows, kept while it sinks away on close.
  const lastOpen = useRef(open);
  if (open) lastOpen.current = open;
  const workspaceId = open ?? lastOpen.current;

  const { list, drop, retry } = useDeletedBoards(open);
  const workspace = state.workspaces?.find((it) => it.id === workspaceId) ?? null;
  const runsIt = workspace?.role === 'owner' || workspace?.role === 'admin';

  const [restoring, setRestoring] = useState<string | null>(null);
  const [said, setSaid] = useState<{ text: string; danger: boolean } | null>(null);
  const [erasing, setErasing] = useState<DeletedBoard | null>(null);
  // The warning's words, kept while it sinks away like the window's own.
  const lastErasing = useRef(erasing);
  if (erasing) lastErasing.current = erasing;
  const [eraseBusy, setEraseBusy] = useState(false);
  const [eraseError, setEraseError] = useState<string | null>(null);

  // Opened again, it starts from how things stand, not from what it said last.
  useEffect(() => {
    if (!open) return;
    setSaid(null);
    setErasing(null);
    setEraseError(null);
  }, [open]);

  const messageOf = (err: unknown) =>
    err instanceof Error ? err.message : t('common.somethingWentWrong');

  const restore = (board: DeletedBoard) => {
    if (restoring) return;
    setRestoring(board.id);
    setSaid(null);
    restoreBoard(board.id)
      .then(
        () => {
          drop(board.id);
          setSaid({ text: t('trash.restored', { title: board.title }), danger: false });
          // Back in the sidebar, and its count, without waiting for the socket.
          announceWorkspaceChanged(board.workspaceId);
        },
        (err: unknown) => setSaid({ text: messageOf(err), danger: true }),
      )
      .finally(() => setRestoring(null));
  };

  const askToErase = (board: DeletedBoard) => {
    setEraseError(null);
    setErasing(board);
  };

  const erase = () => {
    const board = erasing;
    if (!board || eraseBusy) return;
    setEraseBusy(true);
    setEraseError(null);
    eraseBoard(board.id)
      .then(
        () => {
          drop(board.id);
          setErasing(null);
          setSaid({ text: t('trash.erased', { title: board.title }), danger: false });
          announceWorkspaceChanged(board.workspaceId);
        },
        // Read in the warning, which stays open, rather than lost with it.
        (err: unknown) => setEraseError(messageOf(err)),
      )
      .finally(() => setEraseBusy(false));
  };

  const eraseWarning = (
    <DeleteWarningDialog
      open={erasing !== null}
      onOpenChange={(next) => {
        if (!next) setErasing(null);
      }}
      theme={theme}
      busy={eraseBusy}
      error={eraseError}
      onConfirm={erase}
      title={t('trash.eraseTitle', {
        title: lastErasing.current?.title ?? t('boards.thisBoard'),
      })}
      confirmLabel={t('trash.erase')}
      description={t('trash.eraseWarning')}
    />
  );

  if (phone) {
    return (
      <>
        {open !== null && (
          <PhoneRecycleBinSheet
            list={list}
            workspaceName={workspace?.name ?? null}
            userId={state.userId}
            theme={theme}
            restoring={restoring}
            said={said}
            onRestore={restore}
            onErase={askToErase}
            onRetry={retry}
            onClose={closeTrash}
          />
        )}
        {eraseWarning}
      </>
    );
  }

  let foot: string | null = null;
  if (list.status === 'ready') {
    foot = t('boards.count', { count: list.boards.length });
    // Somebody who does not run the workspace sees only what they own.
    if (!runsIt) foot += ` · ${t('trash.onlyYours')}`;
  }

  return (
    <>
      <SurfaceWindow
        open={open !== null}
        theme={theme}
        onClose={closeTrash}
        width={520}
        labelledBy={titleId}
        data-testid="recycle-bin-dialog"
      >
        <WindowHeader
          titleId={titleId}
          title={t('trash.title')}
          description={t('trash.hint', {
            workspace: workspace?.name ?? t('trash.thisWorkspace'),
            days: BOARD_TRASH_DAYS,
          })}
          onClose={closeTrash}
        />

        <div className="flex min-h-0 flex-col px-[20px] pt-[12px]">
          <SmoothHeight>
            <div className={cn('flex max-h-[300px] min-h-0 flex-col overflow-y-auto', SCROLLBAR)}>
              <DeletedList
                list={list}
                userId={state.userId}
                restoring={restoring}
                onRestore={restore}
                onErase={askToErase}
                onRetry={retry}
              />
            </div>
          </SmoothHeight>
        </div>

        <WindowFooter status={said?.text ?? foot} danger={said?.danger ?? false}>
          <WindowButton variant="primary" onClick={closeTrash}>
            {t('common.done')}
          </WindowButton>
        </WindowFooter>
      </SurfaceWindow>

      {eraseWarning}
    </>
  );
}

/**
 * The window's list: each deleted board with who deleted it and how long it
 * has left, and its two buttons — or a line saying it is loading, empty or
 * failed.
 */
export function DeletedList({
  list,
  userId,
  restoring,
  onRestore,
  onErase,
  onRetry,
}: {
  list: DeletedBoards;
  userId: string | null;
  /** The board being restored right now, if any: every Restore waits for it. */
  restoring: string | null;
  onRestore: (board: DeletedBoard) => void;
  onErase: (board: DeletedBoard) => void;
  onRetry: () => void;
}) {
  const t = useT();
  const detail = useDeletedDetail();

  if (list.status === 'loading') return <ListNote>{t('trash.loading')}</ListNote>;
  if (list.status === 'error') {
    return (
      <ListNote error>
        {list.error}{' '}
        <button
          type="button"
          onClick={onRetry}
          className="font-medium text-[var(--surface-fg)] underline underline-offset-2"
        >
          {t('common.tryAgain')}
        </button>
      </ListNote>
    );
  }
  if (list.boards.length === 0) return <ListNote>{t('trash.empty')}</ListNote>;

  return (
    <>
      {list.boards.map((board) => (
        <div key={board.id} className={ROW} data-testid={`deleted-board-${board.id}`}>
          <ColorDot color={board.color} className="mx-[4px] size-[9px]" />
          <div className="grid min-w-0 flex-1 gap-[1px]">
            <span className="truncate text-[12.5px] font-medium text-[var(--surface-fg)]">
              {board.title}
            </span>
            <span className="truncate text-[11.5px] text-[var(--surface-fg-muted)]">
              {detail(board, userId)}
            </span>
          </div>
          <button
            type="button"
            className={TEXT_BUTTON}
            disabled={restoring !== null}
            aria-label={t('trash.restoreLabel', { title: board.title })}
            onClick={() => onRestore(board)}
            data-testid={`deleted-board-restore-${board.id}`}
          >
            <RotateCcw aria-hidden="true" />
            {restoring === board.id ? t('trash.restoring') : t('trash.restore')}
          </button>
          <button
            type="button"
            className={ERASE_BUTTON}
            disabled={restoring === board.id}
            aria-label={t('trash.eraseLabel', { title: board.title })}
            title={t('trash.erase')}
            onClick={() => onErase(board)}
            data-testid={`deleted-board-erase-${board.id}`}
          >
            <Trash2 className="size-[14px]" aria-hidden="true" />
          </button>
        </div>
      ))}
    </>
  );
}

/**
 * Grows and shrinks to what it holds over a moment, rather than at once.
 *
 * The window is centred, so a list that changes length — read for the first
 * time, or a row restored — would move both its edges in one frame. Eased,
 * the window settles to its new size instead. The first size is taken as it
 * is, so the window opens at its height rather than growing into it.
 */
function SmoothHeight({ children }: { children: ReactNode }) {
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | 'auto'>('auto');

  useLayoutEffect(() => {
    const element = inner.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    setHeight(element.offsetHeight);
    const observer = new ResizeObserver(() => setHeight(element.offsetHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <motion.div
      initial={false}
      animate={{ height }}
      transition={{ duration: 0.22, ease: EASE }}
      // A block, not a flex column: as a flex item the list would shrink with
      // the height while it eases down, and be measured at that size.
      className="overflow-hidden"
    >
      <div ref={inner}>{children}</div>
    </motion.div>
  );
}

/** A row of the list: split from the next by a hairline, not boxed, as Manage's are. */
const ROW =
  'flex min-h-[52px] w-full shrink-0 items-center gap-[10px] border-t border-[var(--surface-line)] first:border-t-0';

/** Restore: a word as well as an icon, since it is the one most come here for. */
const TEXT_BUTTON =
  'flex h-[28px] shrink-0 items-center gap-[5px] rounded-[7px] border border-[var(--surface-border)] px-[9px] text-[12px] font-medium text-[var(--surface-fg)] outline-hidden transition-colors hover:bg-[var(--surface-wash)] focus-visible:ring-2 focus-visible:ring-[var(--surface-accent)] disabled:opacity-50 [&_svg]:size-[13px]';

/** Delete forever: quiet until reached for, then red, as the menus' Delete is. */
const ERASE_BUTTON =
  'flex size-[28px] shrink-0 items-center justify-center rounded-[7px] text-[var(--surface-fg-muted)] outline-hidden transition-colors hover:bg-[var(--surface-danger-wash)] hover:text-[var(--surface-danger)] focus-visible:ring-2 focus-visible:ring-[var(--surface-accent)] disabled:opacity-50';

/** A line in place of the list: loading, empty, or failed. */
function ListNote({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return (
    <p
      role={error ? 'alert' : undefined}
      className={cn(
        'py-[14px] text-[12px]',
        error ? 'text-[var(--surface-danger)]' : 'text-[var(--surface-fg-muted)]',
      )}
    >
      {children}
    </p>
  );
}
