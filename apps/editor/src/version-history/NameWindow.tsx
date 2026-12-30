import { useId, type ReactNode } from 'react';
import { useT } from '../i18n';
import { Icon } from '../settings/phone/icons';
import { Cta, Hint } from '../settings/phone/shell';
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

export interface NameWindowPlace {
  phone: boolean;
  theme: SurfaceTheme;
  container: HTMLElement | null;
  onClose: () => void;
}

/**
 * One name asked for: a window on a desktop, a short sheet on a phone. What
 * was typed stays with whoever uses this, and it is up to them to close it.
 */
export function NameWindow({
  title,
  hint,
  name,
  onName,
  maxLength,
  placeholder,
  action,
  canSubmit,
  onSubmit,
  error,
  extra,
  testId,
  phone,
  theme,
  container,
  onClose,
}: NameWindowPlace & {
  title: string;
  hint: string;
  name: string;
  onName: (name: string) => void;
  maxLength: number;
  placeholder?: string;
  /** What the button says. */
  action: string;
  canSubmit: boolean;
  onSubmit: () => void;
  error: string | null;
  /** More to do, under the field on a phone. */
  extra?: ReactNode;
  testId: string;
}) {
  const t = useT();
  const titleId = useId();
  const hintId = useId();
  const submit = () => {
    if (canSubmit) onSubmit();
  };

  if (phone) {
    return (
      <ShortSheet
        title={title}
        sub={hint}
        wrapSub
        theme={theme}
        page="name"
        onClose={onClose}
        container={container}
        testId={`phone-${testId}`}
      >
        <div className="st-card ren-field">
          <input
            value={name}
            maxLength={maxLength}
            placeholder={placeholder}
            aria-label={t('common.name')}
            autoComplete="off"
            autoFocus
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => onName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submit();
            }}
            data-testid="version-name"
          />
          <span className="cnt">{`${name.length}/${maxLength}`}</span>
          {name && (
            <button
              type="button"
              className="clr"
              aria-label={t('ps.clear')}
              onClick={() => onName('')}
            >
              <Icon name="x" size={13} />
            </button>
          )}
        </div>
        {extra}
        {error && <Hint error>{error}</Hint>}
        <Cta>
          <button
            type="button"
            className="st-btn"
            onClick={submit}
            disabled={!canSubmit}
            data-testid="version-name-save"
          >
            {action}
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
      data-testid={testId}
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
          maxLength={maxLength}
          placeholder={placeholder}
          aria-label={t('common.name')}
          autoFocus
          data-autofocus
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => onName(event.target.value)}
          className={INPUT}
          data-testid="version-name"
        />
      </WindowBody>
      <WindowFooter status={error} danger>
        <WindowButton onClick={onClose}>{t('common.cancel')}</WindowButton>
        <WindowButton
          variant="primary"
          type="submit"
          disabled={!canSubmit}
          data-testid="version-name-save"
        >
          {action}
        </WindowButton>
      </WindowFooter>
    </SurfaceWindow>
  );
}
