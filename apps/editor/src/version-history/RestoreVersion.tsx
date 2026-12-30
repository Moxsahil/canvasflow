import { useCallback, useRef, useState } from 'react';
import { History } from 'lucide-react';
import type { BoardVersion, BoardVersionDrawing } from '@canvasflow/types';
import { rich, useT } from '../i18n';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import type { SurfaceTheme } from '../ui/surface-palette';
import { keepCurrent, tellingMessage } from './version-api';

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
  /** When the version was. */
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
      setError(tellingMessage(cause) ?? t('history.restoreFailed'));
    }
  }, [boardId, connected, drawing, onRestore, t, version]);

  return (
    <ConfirmDialog
      open={open}
      title={
        version.label
          ? t('history.restoreNamed', { name: version.label })
          : t('history.restoreTitle')
      }
      confirmLabel={busy ? t('history.restoring') : t('history.restore')}
      icon={<History aria-hidden="true" />}
      busy={busy}
      theme={theme}
      onConfirm={() => void confirm()}
      onClose={close}
    >
      {rich(t('history.restoreBody'), { when: <strong>{when}</strong> })}
      {error && (
        <span role="alert" className="mt-2 block text-red-600 dark:text-red-400">
          {error}
        </span>
      )}
    </ConfirmDialog>
  );
}
