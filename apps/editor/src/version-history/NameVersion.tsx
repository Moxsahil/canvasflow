import { useId, useState } from 'react';
import { BOARD_VERSION_NAME_MAX, type BoardVersion } from '@canvasflow/types';
import { useT } from '../i18n';
import { Icon } from '../settings/phone/icons';
import { Cta, Hint, Row } from '../settings/phone/shell';
import { ShortSheet } from '../settings/phone/ShortSheet';
import { INPUT } from '../settings/settings-ui';
import {
  SurfaceWindow,
  WindowBody,
  WindowButton,
  WindowFooter,
  WindowHeader,
} from '../ui/SurfaceWindow';
import type { SurfaceTheme } from '../ui/surface-palette';
import { keepCurrent, nameVersion, tellingMessage } from './version-api';

/** What is being named: the board as it is now, saved under the name, or a version already kept. */
export type NamingTarget = 'current' | BoardVersion;

/**
 * A name for a version: a window on a desktop, a short sheet on a phone. It
 * stays open, with what was typed, until the name is kept.
 */
export function NameVersion({
  target,
  boardId,
  connected,
  phone,
  theme,
  container,
  onDone,
  onClose,
}: {
  target: NamingTarget;
  boardId: string;
  /** Changes made while cut off have not reached the server to be saved. */
  connected: boolean;
  phone: boolean;
  theme: SurfaceTheme;
  container: HTMLElement | null;
  /** The version as it is now named, or null for one just saved. */
  onDone: (version: BoardVersion | null) => void;
  onClose: () => void;
}) {
  const t = useT();
  const titleId = useId();
  const hintId = useId();
  const saving = target === 'current';
  const held = saving ? null : target.label;
  const [name, setName] = useState(held ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmed = name.trim().replace(/\s+/g, ' ');
  const canSave = trimmed !== '' && trimmed !== held && !busy;
  const title = saving
    ? t('history.saveTitle')
    : held === null
      ? t('history.nameTitle')
      : t('history.renameTitle');
  const hint = saving ? t('history.saveHint') : t('history.nameHint');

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
  const submit = () => {
    if (canSave) void keep(trimmed);
  };

  if (phone) {
    return (
      <ShortSheet
        title={title}
        sub={hint}
        theme={theme}
        page="name"
        onClose={onClose}
        container={container}
        testId="phone-name-version"
      >
        <div className="st-card ren-field">
          <input
            value={name}
            maxLength={BOARD_VERSION_NAME_MAX}
            placeholder={t('history.namePlaceholder')}
            aria-label={t('common.name')}
            autoComplete="off"
            autoFocus
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submit();
            }}
            data-testid="version-name"
          />
          <span className="cnt">{`${name.length}/${BOARD_VERSION_NAME_MAX}`}</span>
          {name && (
            <button
              type="button"
              className="clr"
              aria-label={t('ps.clear')}
              onClick={() => setName('')}
            >
              <Icon name="x" size={13} />
            </button>
          )}
        </div>
        {held !== null && (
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
        )}
        {error && <Hint error>{error}</Hint>}
        <Cta>
          <button
            type="button"
            className="st-btn"
            onClick={submit}
            disabled={!canSave}
            data-testid="version-name-save"
          >
            {busy ? t('common.saving') : t('common.save')}
          </button>
        </Cta>
      </ShortSheet>
    );
  }

  return (
    <SurfaceWindow
      open
      theme={theme}
      onClose={onClose}
      width={420}
      labelledBy={titleId}
      describedBy={hintId}
      onSubmit={submit}
      data-testid="name-version"
    >
      <WindowHeader
        titleId={titleId}
        title={title}
        description={hint}
        descriptionId={hintId}
        onClose={onClose}
      />
      <WindowBody>
        <input
          type="text"
          value={name}
          maxLength={BOARD_VERSION_NAME_MAX}
          placeholder={t('history.namePlaceholder')}
          aria-label={t('common.name')}
          autoFocus
          data-autofocus
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => setName(event.target.value)}
          className={INPUT}
          data-testid="version-name"
        />
      </WindowBody>
      <WindowFooter status={error} danger>
        <WindowButton onClick={onClose}>{t('common.cancel')}</WindowButton>
        <WindowButton
          variant="primary"
          type="submit"
          disabled={!canSave}
          data-testid="version-name-save"
        >
          {busy ? t('common.saving') : t('common.save')}
        </WindowButton>
      </WindowFooter>
    </SurfaceWindow>
  );
}
