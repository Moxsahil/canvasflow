import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { ArrowLeft, ArrowRight, Maximize, Minimize, NotebookText } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassDock, GlassDockItem, GlassDockSeparator } from '@/components/ui/glass-dock';
import { MenuGlide } from '@/components/ui/menu-look';
import { useT } from '../i18n';
import { TOP_ACTION_BUTTON } from '../toolbar/top-actions';
import type { PresentSetting, PresentSettings } from './present-settings';
import { PresentInvite } from './PresentInvite';
import { PresentSettingsMenu, type SlidesDownload } from './PresentSettingsMenu';
import type { Presentation } from './usePresentation';

/** How long the bar stays once the pointer has stopped moving. */
const IDLE_MS = 2600;

/**
 * The bar along the bottom while the slides are presented: back, where you
 * are in the deck, forward, inviting people, the speaker notes, full screen,
 * the settings (with the presenter view and the downloads), and the way out. It gets out of the slide's way
 * when the pointer rests, and comes back as soon as it moves or a key is
 * pressed.
 */
export function PresentBar({
  presentation,
  watching = null,
  onPresenterView,
  viewOpen = false,
  inset = 0,
  settings,
  canChangeSettings = false,
  onSetting,
  onDownload,
  invite,
  remote,
  container = null,
}: {
  presentation: Presentation;
  /** Watching someone else's presentation: their name. The pages are theirs to turn. */
  watching?: string | null;
  /** Puts the presenter view up beside the slide, or away; absent where there is no room for it. */
  onPresenterView?: () => void;
  /** The presenter view is up, with the notes in it. */
  viewOpen?: boolean;
  /** How much of the screen's right-hand side the presenter view takes: the bar keeps to the slide. */
  inset?: number;
  /** The board's presentation settings, for the presenter's settings menu. */
  settings?: PresentSettings;
  canChangeSettings?: boolean;
  onSetting?: (key: PresentSetting, value: boolean) => void;
  /** Downloads the slides as a PDF or a PowerPoint file, from the settings menu. */
  onDownload?: (format: SlidesDownload) => void;
  /** A phone as the remote, from the settings menu: its code, and whether one is on now. */
  remote?: { readonly link: string; readonly connected: boolean };
  /** Bringing people in: absent on a board with no one else to bring, kept on this device. */
  invite?: Omit<ComponentProps<typeof PresentInvite>, 'open' | 'onOpenChange' | 'container'>;
  /** The editor root, which the settings menu portals into. */
  container?: HTMLElement | null;
}) {
  const t = useT();
  const bar = useRef<HTMLDivElement>(null);
  const [idle, setIdle] = useState(false);
  // The bar stays while its menu is open, which hangs outside it.
  const [menuOpen, setMenuOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const menuOpenRef = useRef(menuOpen);
  menuOpenRef.current = menuOpen || inviteOpen;

  useEffect(() => {
    let timer = 0;
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const el = bar.current;
        // Not while the pointer is on it, a key has moved into it, or its menu is open.
        if (
          menuOpenRef.current ||
          (el && (el.matches(':hover') || el.contains(document.activeElement)))
        )
          wake();
        else setIdle(true);
      }, IDLE_MS);
    };
    wake();
    window.addEventListener('pointermove', wake);
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
  }, []);

  const { index, count, fullscreen, steps, revealed } = presentation;
  const canFullscreen = typeof document !== 'undefined' && document.fullscreenEnabled;
  const first = index <= 0;
  const last = index >= count - 1;

  return (
    <div
      ref={bar}
      data-testid="present-bar"
      data-idle={idle ? '' : undefined}
      style={inset > 0 ? { left: `calc((100% - ${inset}px) / 2)` } : undefined}
      className={cn(
        'absolute bottom-2 left-1/2 z-(--zIndex-layerUI) -translate-x-1/2 transition-opacity duration-200 motion-reduce:transition-none',
        idle && 'pointer-events-none opacity-0',
      )}
    >
      <GlassDock
        aria-label={t('present.controls')}
        // Grown in place on hover, without rising, as in the bar at the top right.
        lift={false}
        className="text-neutral-950 dark:text-neutral-50"
      >
        <MenuGlide follow="pointer" />
        {watching !== null ? (
          <span className="pl-2 text-xs whitespace-nowrap" data-testid="present-watching">
            {t('present.following', { name: watching })}
          </span>
        ) : (
          <GlassDockItem id="previous" label={t('present.previous')}>
            <button
              type="button"
              className={cn(TOP_ACTION_BUTTON, 'disabled:opacity-35')}
              onClick={presentation.previous}
              disabled={first}
              aria-label={t('present.previous')}
              data-testid="present-previous"
            >
              <ArrowLeft aria-hidden="true" />
            </button>
          </GlassDockItem>
        )}
        <span
          className="min-w-20 px-1.5 text-center text-xs font-medium whitespace-nowrap tabular-nums"
          aria-live="polite"
          data-testid="present-counter"
        >
          {t('present.counter', { number: index + 1, count })}
        </span>
        {steps > 0 && (
          <span
            className="flex items-center gap-1 pr-1.5"
            aria-label={t('present.steps', { number: revealed, count: steps })}
            data-testid="present-steps"
          >
            {Array.from({ length: steps }, (_, step) => (
              <span
                key={step}
                aria-hidden="true"
                className={cn(
                  'size-1.5 rounded-full',
                  step < revealed ? 'bg-(--color-primary)' : 'bg-neutral-400/50',
                )}
              />
            ))}
          </span>
        )}
        {watching === null && (
          <GlassDockItem id="next" label={t('present.next')}>
            <button
              type="button"
              className={cn(TOP_ACTION_BUTTON, 'disabled:opacity-35')}
              onClick={presentation.next}
              disabled={last}
              aria-label={t('present.next')}
              data-testid="present-next"
            >
              <ArrowRight aria-hidden="true" />
            </button>
          </GlassDockItem>
        )}
        <GlassDockSeparator />
        {watching === null && invite && (
          <PresentInvite
            {...invite}
            open={inviteOpen}
            onOpenChange={setInviteOpen}
            container={container}
          />
        )}
        {/* The presenter's own: someone following along has neither. */}
        {watching === null && !viewOpen && (
          <GlassDockItem id="notes" label={`${t('present.notes')} · N`}>
            <button
              type="button"
              className={TOP_ACTION_BUTTON}
              onClick={presentation.toggleNotes}
              aria-label={t('present.notes')}
              aria-pressed={presentation.notesShown}
              data-testid="present-notes-button"
            >
              <NotebookText aria-hidden="true" />
            </button>
          </GlassDockItem>
        )}
        {/* Only where the page can take the whole screen: not on an iPhone. */}
        {canFullscreen && (
          <GlassDockItem
            id="fullscreen"
            label={fullscreen ? t('present.exitFullscreen') : t('present.fullscreen')}
          >
            <button
              type="button"
              className={TOP_ACTION_BUTTON}
              onClick={presentation.toggleFullscreen}
              aria-label={fullscreen ? t('present.exitFullscreen') : t('present.fullscreen')}
            >
              {fullscreen ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
            </button>
          </GlassDockItem>
        )}
        {watching === null && settings && onSetting && (
          <PresentSettingsMenu
            settings={settings}
            canChange={canChangeSettings}
            onChange={onSetting}
            onPresenterView={onPresenterView}
            viewOpen={viewOpen}
            onDownload={onDownload}
            remote={remote}
            open={menuOpen}
            onOpenChange={setMenuOpen}
            container={container}
          />
        )}
        <GlassDockItem
          id="end"
          label={`${watching !== null ? t('present.leave') : t('present.end')} · Esc`}
        >
          <button
            type="button"
            className="relative flex h-(--default-button-size) items-center rounded-(--border-radius-md) px-2.5 text-xs font-medium whitespace-nowrap text-red-600 outline-none focus-visible:shadow-[0_0_0_2px_var(--focus-highlight-color)] dark:text-red-400"
            onClick={presentation.end}
            data-testid="present-end"
          >
            {watching !== null ? t('present.leave') : t('present.end')}
          </button>
        </GlassDockItem>
      </GlassDock>
    </div>
  );
}
