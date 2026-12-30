import { useCallback, useRef, useState } from 'react';
import { History } from 'lucide-react';
import type { BoardVersion, BoardVersionDrawing } from '@canvasflow/types';
import { rich, useT } from '../i18n';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import type { SurfaceTheme } from '../ui/surface-palette';
import { WorkspaceApiError } from '../workspace/workspace-api';
import { keepCurrent } from './version-api';

/** Refusals that say something a person can act on; any other is told in our own words. */
const TELLING: ReadonlySet<number> = new Set([401, 429]);

/**
 * The question before an earlier version is brought back. Saying yes first
 * keeps the board as it is now, as a version of its own; only once that has
 * worked is the drawing handed on, so what is on the board is never lost to it.
 */
export function RestoreVersionDialog({
  open,
  boardId,
  version,
  when,
  drawing,
  connected,
  theme,
  onRestore,
  onClose,
}: {
  open: boolean;
  boardId: string;
  version: BoardVersion;
  /** The version, named by when it was. */
  when: string;
  drawing: BoardVersionDrawing;
  /** Changes made while cut off have not been kept anywhere to go back to. */
  connected: boolean;
  theme: SurfaceTheme;
  onRestore: (version: BoardVersion, drawing: BoardVersionDrawing) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Goes up when the question is closed, so an answer that comes after is let go.
  const asked = useRef(0);

  const close = useCallback(() => {
    asked.current += 1;
    setBusy(false);
    setError(null);
    onClose();
  }, [onClose]);

  const confirm = useCallback(async () => {
    if (!connected) {
      setError(t('history.restoreFailed'));
      return;
    }
    const mine = ++asked.current;
    setBusy(true);
    setError(null);
    try {
      await keepCurrent(boardId);
      if (asked.current === mine) onRestore(version, drawing);
    } catch (cause) {
      if (asked.current !== mine) return;
      setBusy(false);
      setError(
        cause instanceof WorkspaceApiError && TELLING.has(cause.status)
          ? cause.message
          : t('history.restoreFailed'),
      );
    }
  }, [boardId, connected, drawing, onRestore, t, version]);

  return (
    <ConfirmDialog
      open={open}
      title={t('history.restoreTitle')}
      confirmLabel={busy ? t('history.restoring') : t('history.restore')}
      icon={<History aria-hidden="true" />}
      busy={busy}
      theme={theme}
      onConfirm={() => void confirm()}
      onClose={close}
    >
      {rich(t('history.restoreBody'), { when: <strong>{version.label ?? when}</strong> })}
      {error && (
        <span role="alert" className="mt-2 block text-red-600 dark:text-red-400">
          {error}
        </span>
      )}
    </ConfirmDialog>
  );
}
