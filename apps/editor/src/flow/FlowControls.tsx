import { useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Gauge,
  ListOrdered,
  Pause,
  Play,
  Square,
  Wrench,
} from 'lucide-react';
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
import type { FlowWave } from '@canvasflow/canvas-engine';
import { FLOW_SPEEDS, type FlowSpeed } from './flow-arrows';
import { flowBarOffset, type FlowBarPlace } from './flow-place';
import type { FlowPlayheadStore } from './useFlowMode';

interface FlowControlsProps {
  playing: boolean;
  speed: FlowSpeed;
  /** Each round's wave, for what the breaks stop on the round the flow is on. */
  waveFor: (round: number) => FlowWave;
  playhead: FlowPlayheadStore;
  onTogglePlaying: () => void;
  onSpeed: (speed: FlowSpeed) => void;
  onRepairAll: () => void;
  /** How many boxes the load test is making fail on purpose, which Repair all mends too. */
  faultedBoxes: number;
  /** The board has a diamond with more than one way out, which a click switches. */
  hasDecisions: boolean;
  onStepBy: (delta: -1 | 1) => void;
  stepsOpen: boolean;
  onToggleSteps: () => void;
  /** Whether the flow is run as a load test. */
  loadTest: boolean;
  onToggleLoadTest: () => void;
  /** Shown under the line of words while a load test runs: its totals. */
  children?: ReactNode;
  /**
   * A phone's width, too narrow for the whole bar: the speeds fold into one
   * button that moves through them, and Steps and Repair all keep only their
   * marks.
   */
  compact: boolean;
  /**
   * The top row of buttons runs across the board: a phone. Elsewhere the bar
   * stays up in the top row, left of the middle as far as it has to be to
   * clear the buttons at the top right, and steps down under the row only
   * where even that leaves it no room.
   */
  belowTopRow: boolean;
  /** Told where the bar stands on the board whenever that changes, and null once it is gone. */
  onPlace?: (place: FlowBarPlace | null) => void;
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
 * What a flow is played with, at the top of the board, centred where there is
 * room (see flowBarOffset): play and pause with a step either side, how fast,
 * the list of steps, and the way to mend every arrow broken so far and every
 * box made to fail — with a line under it saying what a click does, or what
 * has been broken and stopped.
 */
export function FlowControls({
  playing,
  speed,
  waveFor,
  playhead,
  onTogglePlaying,
  onSpeed,
  onRepairAll,
  faultedBoxes,
  hasDecisions,
  onStepBy,
  stepsOpen,
  onToggleSteps,
  loadTest,
  onToggleLoadTest,
  children,
  compact,
  belowTopRow,
  onPlace,
  onStop,
}: FlowControlsProps) {
  const t = useT();
  const rootRef = useRef<HTMLDivElement>(null);
  // How far left of the middle the bar's buttons stand to clear the ones at
  // the top right, or null where they can't stay up beside them: the bar
  // grows with what is open, and that row with who is here.
  const [offset, setOffset] = useState<number | null>(0);
  const lower = belowTopRow || offset === null;
  const shift = lower ? 0 : (offset ?? 0);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const board = root?.offsetParent;
    if (!root || !board) return;
    const topRight = root.closest('.cf-editor')?.querySelector('.cf-top-right-dock') ?? null;
    const measure = () => {
      const buttons = root.querySelector('[role="toolbar"]')?.getBoundingClientRect();
      const row = topRight?.getBoundingClientRect();
      const ours = root.getBoundingClientRect();
      const within = board.getBoundingClientRect();
      // Worked out from widths alone, so it is the same wherever the bar stands now.
      setOffset(
        buttons
          ? flowBarOffset({
              boardWidth: within.width,
              barWidth: ours.width,
              buttonsWidth: buttons.width,
              row: row ? { left: row.left - within.left, right: row.right - within.left } : null,
            })
          : 0,
      );
      onPlace?.({
        left: ours.left - within.left,
        right: ours.right - within.left,
        bottom: ours.bottom - within.top,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    observer.observe(board);
    if (topRight) observer.observe(topRight);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
    // Measured again once it has moved, for where it now stands.
  }, [onPlace, lower, shift]);

  useLayoutEffect(() => () => onPlace?.(null), [onPlace]);
  const number = new Intl.NumberFormat(formatLocale());
  // What is stopped depends on the round's route, so this follows the rounds.
  const { round } = useSyncExternalStore(playhead.subscribe, playhead.get, playhead.get);
  const { brokenArrows, quietHops } = waveFor(round);

  // A finger or a pen taps where a mouse clicks.
  const touch =
    typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true;
  const damaged = brokenArrows > 0 || faultedBoxes > 0;
  const status = damaged
    ? [
        ...(brokenArrows > 0 ? [t('flow.broken', { count: brokenArrows })] : []),
        ...(faultedBoxes > 0 ? [t('flow.faulted', { count: faultedBoxes })] : []),
        ...(quietHops > 0 ? [t('flow.stopped', { count: quietHops })] : []),
      ].join(' · ')
    : hasDecisions
      ? t(touch ? 'flow.hintDecisionsTouch' : 'flow.hintDecisions')
      : t(touch ? 'flow.hintTouch' : 'flow.hint');

  const withTip = (tip: string, button: ReactNode) => (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  );

  const playLabel = playing ? t('flow.pause') : t('flow.play');
  const speedLabel = (each: number) => `${number.format(each)}×`;

  return (
    <div
      ref={rootRef}
      className={cn(
        'absolute left-1/2 z-(--zIndex-layerUI) flex w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-col items-center gap-1.5',
        lower ? 'top-16' : 'top-4',
      )}
      style={shift > 0 ? { left: `calc(50% - ${shift}px)` } : undefined}
      data-lower={lower ? '' : undefined}
      data-testid="flow-controls"
      data-flow-controls=""
    >
      <Toolbar aria-label={t('flow.controls')} className={cn(SURFACE, INK)}>
        <ToolbarGroup>
          {withTip(
            `${t('flow.previousStep')} · ${formatShortcut('arrow-left')}`,
            <ToolbarButton
              aria-label={t('flow.previousStep')}
              data-testid="flow-previous"
              onClick={() => onStepBy(-1)}
              render={
                <Button className="size-(--default-button-size)" size="icon" variant="ghost" />
              }
            >
              <ChevronLeft />
            </ToolbarButton>,
          )}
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
          {withTip(
            `${t('flow.nextStep')} · ${formatShortcut('arrow-right')}`,
            <ToolbarButton
              aria-label={t('flow.nextStep')}
              data-testid="flow-next"
              onClick={() => onStepBy(1)}
              render={
                <Button className="size-(--default-button-size)" size="icon" variant="ghost" />
              }
            >
              <ChevronRight />
            </ToolbarButton>,
          )}
        </ToolbarGroup>
        <ToolbarSeparator className={DIVIDER} />
        <ToolbarGroup aria-label={t('flow.speed')}>
          {compact ? (
            <ToolbarButton
              aria-label={t('flow.speedValue', { speed: speedLabel(speed) })}
              data-testid="flow-speed"
              onClick={() =>
                onSpeed(FLOW_SPEEDS[(FLOW_SPEEDS.indexOf(speed) + 1) % FLOW_SPEEDS.length]!)
              }
              render={
                <Button
                  className="h-(--default-button-size) min-w-10 px-1.5 text-xs font-semibold tabular-nums"
                  variant="ghost"
                />
              }
            >
              {speedLabel(speed)}
            </ToolbarButton>
          ) : (
            FLOW_SPEEDS.map((each) => (
              <ToolbarButton
                key={each}
                aria-pressed={each === speed}
                aria-label={t('flow.speedValue', { speed: speedLabel(each) })}
                data-testid={`flow-speed-${each}`}
                onClick={() => onSpeed(each)}
                render={
                  <Button
                    className="h-(--default-button-size) min-w-9 px-1.5 text-xs tabular-nums aria-pressed:bg-(--button-hover-bg) aria-pressed:font-semibold"
                    variant="ghost"
                  />
                }
              >
                {speedLabel(each)}
              </ToolbarButton>
            ))
          )}
        </ToolbarGroup>
        <ToolbarSeparator className={DIVIDER} />
        <ToolbarGroup>
          <ToolbarButton
            aria-pressed={stepsOpen}
            aria-label={compact ? t('flow.steps') : undefined}
            data-testid="flow-steps-toggle"
            onClick={onToggleSteps}
            render={
              <Button
                className="h-(--default-button-size) gap-1.5 px-2 text-xs aria-pressed:bg-(--button-hover-bg)"
                variant="ghost"
              />
            }
          >
            <ListOrdered aria-hidden="true" />
            {!compact && t('flow.steps')}
          </ToolbarButton>
          <ToolbarButton
            aria-pressed={loadTest}
            aria-label={compact ? t('flow.loadTest') : undefined}
            data-testid="flow-load-toggle"
            onClick={onToggleLoadTest}
            render={
              <Button
                className="h-(--default-button-size) gap-1.5 px-2 text-xs aria-pressed:bg-(--button-hover-bg)"
                variant="ghost"
              />
            }
          >
            <Gauge aria-hidden="true" />
            {!compact && t('flow.loadTest')}
          </ToolbarButton>
        </ToolbarGroup>
        {damaged && (
          <>
            <ToolbarSeparator className={DIVIDER} />
            <ToolbarGroup>
              <ToolbarButton
                aria-label={compact ? t('flow.repairAll') : undefined}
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
                {!compact && t('flow.repairAll')}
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
          damaged ? 'text-(--color-danger)' : INK,
        )}
      >
        {status}
      </p>
      {children}
    </div>
  );
}
