import { useState } from 'react';
import { BOARD_VERSION_NAME_MAX, type BoardVersion } from '@canvasflow/types';
import { useT } from '../i18n';
import { Row } from '../settings/phone/shell';
import { NameWindow, type NameWindowPlace } from './NameWindow';
import { keepCurrent, nameVersion, tellingMessage } from './version-api';

/** What is being named: the board as it is now, saved under the name, or a version already kept. */
export type NamingTarget = 'current' | BoardVersion;

/** A name for a version. It stays open, with what was typed, until the name is kept. */
export function NameVersion({
  target,
  boardId,
  connected,
  onDone,
  ...place
}: NameWindowPlace & {
  target: NamingTarget;
  boardId: string;
  /** Changes made while cut off have not reached the server to be saved. */
  connected: boolean;
  /** The version as it is now named, or null for one just saved. */
  onDone: (version: BoardVersion | null) => void;
}) {
  const t = useT();
  const saving = target === 'current';
  const held = saving ? null : target.label;
  const [name, setName] = useState(held ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = name.trim().replace(/\s+/g, ' ');

  const keep = async (label: string | null) => {
    const failed = saving ? t('history.saveFailed') : t('history.nameFailed');
    if (saving && !connected) {
      setError(failed);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (saving) await keepCurrent(boardId, trimmed);
      onDone(saving ? null : await nameVersion(boardId, target.id, label));
    } catch (cause) {
      setBusy(false);
      setError(tellingMessage(cause) ?? failed);
    }
  };

  return (
    <NameWindow
      {...place}
      title={
        saving
          ? t('history.saveTitle')
          : held === null
            ? t('history.nameTitle')
            : t('history.renameTitle')
      }
      hint={saving ? t('history.saveHint') : t('history.nameHint')}
      name={name}
      onName={setName}
      maxLength={BOARD_VERSION_NAME_MAX}
      placeholder={t('history.namePlaceholder')}
      action={busy ? t('common.saving') : t('common.save')}
      canSubmit={trimmed !== '' && trimmed !== held && !busy}
      onSubmit={() => void keep(trimmed)}
      error={error}
      extra={
        held !== null && (
          <div className="st-g" style={{ marginTop: 20 }}>
            <Row
              red
              chevron={false}
              onClick={busy ? undefined : () => void keep(null)}
              testId="version-name-remove"
            >
              {t('history.removeName')}
            </Row>
          </div>
        )
      }
      testId="name-version"
    />
  );
}
