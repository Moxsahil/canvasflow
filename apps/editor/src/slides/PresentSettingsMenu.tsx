import { Download, Settings } from 'lucide-react';
import { GlassDockItem } from '@/components/ui/glass-dock';
import {
  InlineDropdownMenu,
  InlineDropdownMenuContent,
  InlineDropdownMenuItem,
  InlineDropdownMenuLabel,
  InlineDropdownMenuSeparator,
  InlineDropdownMenuSub,
  InlineDropdownMenuSubContent,
  InlineDropdownMenuSubTrigger,
  InlineDropdownMenuToggleItem,
  InlineDropdownMenuTrigger,
} from '@/components/ui/inline-dropdown-menu';
import { cn } from '@/lib/utils';
import { useT } from '../i18n';
import { QRCode } from '../share';
import { TOP_ACTION_BUTTON } from '../toolbar/top-actions';
import type { PresentSetting, PresentSettings } from './present-settings';

/** The files the deck can be downloaded as. */
export type SlidesDownload = 'pdf' | 'pptx';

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
 * pointer, whether each slide's name shows on it; the deck as a PDF or a
 * PowerPoint file; a phone as the remote; and the presenter view. The first
 * three are the board's,
 * for everyone, and only someone who can edit the board changes them; the
 * rest are this screen's own.
 */
export function PresentSettingsMenu({
  settings,
  canChange,
  onChange,
  onPresenterView,
  viewOpen,
  onDownload,
  remote,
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
  /** Downloads the slides as a file; absent while there are none to download. */
  onDownload?: (format: SlidesDownload) => void;
  /** The code a phone scans to be the remote, and whether one is on now; absent where there is none. */
  remote?: { readonly link: string; readonly connected: boolean };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The editor root, which the menu portals into for its theme. */
  container: HTMLElement | null;
}) {
  const t = useT();
  const label = t('present.settings');
  return (
    // Not modal: the rest of the screen stays live under the pointer while the
    // menu is up, so one press on the presenter view, or on the bar, both
    // closes the menu and does what it was aimed at.
    <InlineDropdownMenu open={open} onOpenChange={onOpenChange} modal={false}>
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
        {onDownload && (
          <>
            <InlineDropdownMenuSeparator />
            <InlineDropdownMenuItem
              icon={<Download aria-hidden="true" />}
              onSelect={() => onDownload('pdf')}
              data-testid="present-download-pdf"
            >
              {t('present.download.pdf')}
            </InlineDropdownMenuItem>
            <InlineDropdownMenuItem
              icon={<Download aria-hidden="true" />}
              onSelect={() => onDownload('pptx')}
              data-testid="present-download-pptx"
            >
              {t('present.download.pptx')}
            </InlineDropdownMenuItem>
          </>
        )}
        {remote && (
          <>
            <InlineDropdownMenuSeparator />
            <InlineDropdownMenuSub>
              <InlineDropdownMenuSubTrigger data-testid="present-remote">
                {t('present.remote')}
              </InlineDropdownMenuSubTrigger>
              <InlineDropdownMenuSubContent
                container={container}
                collisionPadding={8}
                className="w-60 max-w-none min-w-0 items-stretch gap-0 p-3"
                data-testid="present-remote-panel"
              >
                <div className="grid place-items-center" data-remote-link={remote.link}>
                  <QRCode value={remote.link} size={176} />
                </div>
                <p className="pt-2.5 text-[11px] leading-snug text-neutral-500 dark:text-neutral-400">
                  {t('present.remote.hint')}
                </p>
                <p
                  className="flex items-center gap-1.5 pt-2 text-xs font-medium"
                  data-testid="present-remote-status"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'size-2 rounded-full',
                      remote.connected ? 'bg-green-500' : 'bg-neutral-400/60',
                    )}
                  />
                  {remote.connected ? t('present.remote.connected') : t('present.remote.none')}
                </p>
              </InlineDropdownMenuSubContent>
            </InlineDropdownMenuSub>
          </>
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
