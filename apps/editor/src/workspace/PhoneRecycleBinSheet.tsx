import { useState } from 'react';
import { BOARD_TRASH_DAYS } from '@canvasflow/types';
import { useT } from '../i18n';
import { Tile } from '../settings/phone/icons';
import { Group, Hint, Row, T } from '../settings/phone/shell';
import { ShortSheet } from '../settings/phone/ShortSheet';
import type { SurfaceTheme } from '../ui/surface-palette';
import { boardSwatch } from './board-colors';
import { useDeletedDetail, type DeletedBoards } from './useDeletedBoards';
import type { DeletedBoard } from './workspace-api';

/**
 * Recycle bin on a phone: the deleted boards, and one of them — restore
 * it, or delete it for good. The same list, words and rules as the desktop
 * window, which does the work; this only lays it out as the phone's sheets.
 */
export function PhoneRecycleBinSheet({
  list,
  workspaceName,
  userId,
  theme,
  restoring,
  said,
  onRestore,
  onErase,
  onRetry,
  onClose,
}: {
  list: DeletedBoards;
  workspaceName: string | null;
  userId: string | null;
  theme: SurfaceTheme;
  /** The board being restored right now, if any. */
  restoring: string | null;
  /** What the last restore or delete came to. */
  said: { text: string; danger: boolean } | null;
  onRestore: (board: DeletedBoard) => void;
  onErase: (board: DeletedBoard) => void;
  onRetry: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const detail = useDeletedDetail();
  const [openId, setOpenId] = useState<string | null>(null);
  const boards = list.status === 'ready' ? list.boards : [];
  // Gone from the list — restored, or deleted for good — so back to the list.
  const board = boards.find((it) => it.id === openId) ?? null;

  if (board) {
    return (
      <ShortSheet
        title={board.title}
        sub={detail(board, userId)}
        theme={theme}
        page={`board:${board.id}`}
        onBack={() => setOpenId(null)}
        onClose={onClose}
        testId="phone-recycle-bin"
      >
        <Group>
          <Row
            onClick={restoring ? undefined : () => onRestore(board)}
            chevron={false}
            testId="phone-deleted-restore"
          >
            <Tile name="undo" color="#0a84ff" />
            <T>{restoring === board.id ? t('trash.restoring') : t('trash.restore')}</T>
          </Row>
        </Group>
        <div className="st-g" style={{ marginTop: 20 }}>
          <Row red chevron={false} onClick={() => onErase(board)} testId="phone-deleted-erase">
            {t('trash.eraseEllipsis')}
          </Row>
        </div>
        {said?.danger && <Hint error>{said.text}</Hint>}
      </ShortSheet>
    );
  }

  return (
    <ShortSheet
      title={t('trash.title')}
      sub={workspaceName ?? undefined}
      theme={theme}
      page="list"
      onClose={onClose}
      testId="phone-recycle-bin"
    >
      {list.status === 'loading' ? (
        <Hint>{t('trash.loading')}</Hint>
      ) : list.status === 'error' ? (
        <>
          <Hint error>{list.error}</Hint>
          <Group noIcons>
            <Row onClick={onRetry} chevron={false}>
              <T>{t('common.tryAgain')}</T>
            </Row>
          </Group>
        </>
      ) : boards.length === 0 ? (
        <Hint>{t('trash.empty')}</Hint>
      ) : (
        <div className="st-g">
          {boards.map((it) => (
            <Row
              key={it.id}
              onClick={() => setOpenId(it.id)}
              testId={`phone-deleted-board-${it.id}`}
            >
              <span className="st-dot" style={{ background: boardSwatch(it.color) }} />
              <T>
                {it.title}
                <small>{detail(it, userId)}</small>
              </T>
            </Row>
          ))}
        </div>
      )}
      {said && <Hint error={said.danger}>{said.text}</Hint>}
      <Hint>
        {t('trash.hint', {
          workspace: workspaceName ?? t('trash.thisWorkspace'),
          days: BOARD_TRASH_DAYS,
        })}
      </Hint>
    </ShortSheet>
  );
}
