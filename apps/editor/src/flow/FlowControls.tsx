import type { ReactNode } from 'react';
import { Pause, Play, Square, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
  ToolbarSeparator,
} from '@/components/ui/cnippet-toolbar';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { formatShortcut } from '../help/platform';
import { formatLocale, useT } from '../i18n';
import { FLOW_SPEEDS, type FlowSpeed } from './flow-arrows';

interface FlowControlsProps {
  playing: boolean;
  speed: FlowSpeed;
  /** Arrows broken on this screen. */
  brokenArrows: number;
  /** Hops no packet reaches because of them. */
  quietHops: number;
  onTogglePlaying: () => void;
  onSpeed: (speed: FlowSpeed) => void;
  onRepairAll: () => void;
  /** The top row of buttons runs across the middle: a phone, or a narrow window. */
  belowTopRow: boolean;
  /**
   * Stops the flow, from here: only given while the chrome is away, and the
   * button at the top right that plays and stops it with it.
   */
  onStop?: () => void;
}

/**
 * The surface, radius, padding and gap of the bars along the bottom edge (see
 * ZoomPanel), so this one reads as the same kind of thing as they do.
 */
const SURFACE =
  'items-center gap-1 rounded-card border-(--dock-border-color) bg-(--dock-bg-color) px-1.5 py-1 backdrop-blur-xl backdrop-saturate-150';

const DIVIDER = 'mx-1 h-4 self-center bg-(--dock-separator-color) data-[orientation=vertical]:my-0';

/** The dock's ink, which its tokens leave out. */
const INK = 'text-neutral-950 dark:text-neutral-50';

/**
 * What a flow is played with, at the top of the board, centred: play and
 * pause, how fast, and the way to mend every arrow broken so far — with a line
 * under it saying what a click does, or what the breaks have stopped.
 */
export function FlowControls({
  playing,
  speed,
  brokenArrows,
  quietHops,
  onTogglePlaying,
  onSpeed,
  onRepairAll,
  belowTopRow,
  onStop,
}: FlowControlsProps) {
  const t = useT();
  const number = new Intl.NumberFormat(formatLocale());

  // A finger or a pen taps where a mouse clicks.
  const touch =
    typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true;
  const status =
    brokenArrows === 0
      ? t(touch ? 'flow.hintTouch' : 'flow.hint')
      : quietHops === 0
        ? t('flow.broken', { count: brokenArrows })
        : `${t('flow.broken', { count: brokenArrows })} · ${t('flow.stopped', { count: quietHops })}`;

  const withTip = (tip: string, button: ReactNode) => (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  );

  const playLabel = playing ? t('flow.pause') : t('flow.play');

  return (
    <div
      className={cn(
        'absolute left-1/2 z-(--zIndex-layerUI) flex max-w-[calc(100%-1rem)] -translate-x-1/2 flex-col items-center gap-1.5',
        belowTopRow ? 'top-16' : 'top-4',
      )}
      data-testid="flow-controls"
    >
      <Toolbar aria-label={t('flow.controls')} className={cn(SURFACE, INK)}>
        <ToolbarGroup>
          {withTip(
            `${playLabel} · ${formatShortcut('space')}`,
            <ToolbarButton
              aria-label={playLabel}
              data-testid="flow-play"
              onClick={onTogglePlaying}
              render={
                <Button className="size-(--default-button-size)" size="icon" variant="ghost" />
              }
            >
              {playing ? <Pause /> : <Play />}
            </ToolbarButton>,
          )}
        </ToolbarGroup>
        <ToolbarSeparator className={DIVIDER} />
        <ToolbarGroup aria-label={t('flow.speed')}>
          {FLOW_SPEEDS.map((each) => {
            const shown = `${number.format(each)}×`;
            return (
              <ToolbarButton
                key={each}
                aria-pressed={each === speed}
                aria-label={t('flow.speedValue', { speed: shown })}
                data-testid={`flow-speed-${each}`}
                onClick={() => onSpeed(each)}
                render={
                  <Button
                    className="h-(--default-button-size) min-w-9 px-1.5 text-xs tabular-nums aria-pressed:bg-(--button-hover-bg) aria-pressed:font-semibold"
                    variant="ghost"
                  />
                }
              >
                {shown}
              </ToolbarButton>
            );
          })}
        </ToolbarGroup>
        {brokenArrows > 0 && (
          <>
            <ToolbarSeparator className={DIVIDER} />
            <ToolbarGroup>
              <ToolbarButton
                data-testid="flow-repair-all"
                onClick={onRepairAll}
                render={
                  <Button
                    className="h-(--default-button-size) gap-1.5 px-2 text-xs"
                    variant="ghost"
                  />
                }
              >
                <Wrench aria-hidden="true" />
                {t('flow.repairAll')}
              </ToolbarButton>
            </ToolbarGroup>
          </>
        )}
        {onStop && (
          <>
            <ToolbarSeparator className={DIVIDER} />
            <ToolbarGroup>
              {withTip(
                `${t('flow.stopFlow')} · ${formatShortcut('escape')}`,
                <ToolbarButton
                  aria-label={t('flow.stopFlow')}
                  data-testid="flow-stop"
                  onClick={onStop}
                  render={
                    <Button className="size-(--default-button-size)" size="icon" variant="ghost" />
                  }
                >
                  <Square />
                </ToolbarButton>,
              )}
            </ToolbarGroup>
          </>
        )}
      </Toolbar>
      <p
        role="status"
        data-testid="flow-status"
        className={cn(
          'rounded-full border border-(--dock-border-color) bg-(--dock-bg-color) px-3 py-1 text-center text-xs backdrop-blur-xl backdrop-saturate-150',
          brokenArrows > 0 ? 'text-(--color-danger)' : INK,
        )}
      >
        {status}
      </p>
    </div>
  );
}
