import { Settings } from 'lucide-react';
import { GlassDockItem } from '@/components/ui/glass-dock';
import {
  InlineDropdownMenu,
  InlineDropdownMenuContent,
  InlineDropdownMenuLabel,
  InlineDropdownMenuSeparator,
  InlineDropdownMenuToggleItem,
  InlineDropdownMenuTrigger,
} from '@/components/ui/inline-dropdown-menu';
import { useT } from '../i18n';
import { TOP_ACTION_BUTTON } from '../toolbar/top-actions';
import type { PresentSetting, PresentSettings } from './present-settings';

const ROWS = [
  {
    key: 'animate',
    label: 'present.settings.animate',
    hint: 'present.settings.animateHint',
  },
  {
    key: 'cursor',
    label: 'present.settings.cursor',
    hint: 'present.settings.cursorHint',
  },
  {
    key: 'title',
    label: 'present.settings.title',
    hint: 'present.settings.titleHint',
  },
] as const satisfies readonly { key: PresentSetting; label: string; hint: string }[];

/**
 * The presentation's settings, from the gear on the presenting bar: how the
 * board moves between slides, whether people following see the presenter's
 * pointer, whether each slide's name shows on it, and the presenter view.
 * The first three are the board's, for everyone, and only someone who can
 * edit the board changes them; the presenter view is this screen's own.
 */
export function PresentSettingsMenu({
  settings,
  canChange,
  onChange,
  onPresenterView,
  viewOpen,
  open,
  onOpenChange,
  container,
}: {
  settings: PresentSettings;
  canChange: boolean;
  onChange: (key: PresentSetting, value: boolean) => void;
  /** Puts the presenter view up beside the slide, or away; absent where there is no room for it. */
  onPresenterView?: () => void;
  viewOpen: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The editor root, which the menu portals into for its theme. */
  container: HTMLElement | null;
}) {
  const t = useT();
  const label = t('present.settings');
  return (
    <InlineDropdownMenu open={open} onOpenChange={onOpenChange}>
      <GlassDockItem id="settings" label={label}>
        <InlineDropdownMenuTrigger asChild>
          <button
            type="button"
            className={TOP_ACTION_BUTTON}
            aria-label={label}
            data-testid="present-settings-button"
          >
            <Settings aria-hidden="true" />
          </button>
        </InlineDropdownMenuTrigger>
      </GlassDockItem>
      <InlineDropdownMenuContent
        side="top"
        align="center"
        sideOffset={10}
        collisionPadding={8}
        container={container}
        aria-label={label}
        className="w-60 max-w-none min-w-0"
        data-testid="present-settings"
      >
        {ROWS.map((row) => (
          <InlineDropdownMenuToggleItem
            key={row.key}
            checked={settings[row.key]}
            onToggle={() => onChange(row.key, !settings[row.key])}
            disabled={!canChange}
            title={t(row.hint)}
            data-testid={`present-setting-${row.key}`}
          >
            {t(row.label)}
          </InlineDropdownMenuToggleItem>
        ))}
        {!canChange && (
          <InlineDropdownMenuLabel className="pb-1 whitespace-normal">
            {t('present.settings.editorsOnly')}
          </InlineDropdownMenuLabel>
        )}
        {onPresenterView && (
          <>
            <InlineDropdownMenuSeparator />
            <InlineDropdownMenuToggleItem
              checked={viewOpen}
              onToggle={onPresenterView}
              data-testid="present-view-item"
            >
              {t('present.view.open')}
            </InlineDropdownMenuToggleItem>
          </>
        )}
      </InlineDropdownMenuContent>
    </InlineDropdownMenu>
  );
}
