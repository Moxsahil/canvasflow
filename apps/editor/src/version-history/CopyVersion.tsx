import { useEffect, useRef, useState } from 'react';
import type { BoardVersion } from '@canvasflow/types';
import { useT } from '../i18n';
import { WorkspaceApiError, type BoardSummary } from '../workspace/workspace-api';
import { NameWindow, type NameWindowPlace } from './NameWindow';
import { copyVersion, tellingMessage } from './version-api';

/** The server's own limit on a board's title. */
const MAX_BOARD_TITLE = 200;

/** A new board made of a version, once it has a name. This board is left as it is. */
export function CopyVersion({
  version,
  boardId,
  boardTitle,
  onDone,
  ...place
}: NameWindowPlace & {
  version: BoardVersion;
  boardId: string;
  boardTitle: string;
  /** `waiting` unless the window was closed first, when nobody expects to be taken there. */
  onDone: (board: BoardSummary, waiting: boolean) => void;
}) {
  const t = useT();
  const [name, setName] = useState(() =>
    t('history.copyName', { name: boardTitle }).slice(0, MAX_BOARD_TITLE),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = name.trim();

  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const copy = async () => {
    setBusy(true);
    setError(null);
    try {
      onDone(await copyVersion(boardId, version.id, trimmed), open.current);
    } catch (cause) {
      setBusy(false);
      const full = cause instanceof WorkspaceApiError && cause.status === 409;
      setError(full ? t('history.copyFull') : (tellingMessage(cause) ?? t('history.copyFailed')));
    }
  };

  return (
    <NameWindow
      {...place}
      title={t('history.copyTitle')}
      hint={t('history.copyHint')}
      name={name}
      onName={setName}
      maxLength={MAX_BOARD_TITLE}
      action={busy ? t('history.copying') : t('history.copy')}
      canSubmit={trimmed !== '' && !busy}
      onSubmit={() => void copy()}
      error={error}
      testId="copy-version"
    />
  );
}
