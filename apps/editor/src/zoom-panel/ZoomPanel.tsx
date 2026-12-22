import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Redo2, Scan, Undo2, Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
  ToolbarSeparator,
} from '@/components/ui/cnippet-toolbar';
import {
  MenuShortcut,
  menuButtonRowClasses,
  menuSeparatorClasses,
  menuSurfaceClasses,
} from '@/components/ui/menu-look';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { formatShortcut } from '../help/platform';
import { t as translate, useT } from '../i18n';
import { MAX_ZOOM, MIN_ZOOM } from '../machine/tool-machine.types';
import type { SyncStatus } from '../sync/sync-status';
import type { ZoomPanelLayout } from './zoom-layout';

interface ZoomPanelProps {
  zoom: number;
  /**
   * Still on the panel's contract while `SyncStatusDot` sits commented out
   * below — Editor keeps passing it, so bringing the dot back is a matter of
   * uncommenting it and the `syncStatus` prop in the destructure.
   */
  syncStatus: SyncStatus;
  /** Undo and redo, at the end of the panel. Viewers have none. */
  history?: {
    canUndo: boolean;
    canRedo: boolean;
    onUndo: () => void;
    onRedo: () => void;
  };
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  /** Frames everything drawn; beside zoom in, and in a folded panel's list. */
  onZoomToFit: () => void;
  /** How much of the panel fits beside the toolbar; see `zoomPanelLayout`. */
  layout?: ZoomPanelLayout;
}

/** Zoom multiplies by 1.2 a step, so it lands near a limit rather than on it. */
const ZOOM_EPSILON = 0.001;

/**
 * Every control in this panel is the same square as the dock's buttons, off the
 * same token `.cf-icon-button` and `.cf-tool-button__icon` measure themselves
 * with — so the two bars keep matching heights if that row size ever changes.
 */
const BUTTON_CLASS = 'size-(--default-button-size)';

/**
 * Surface, radius, padding, gap and row alignment are the dock's, class for
 * class (see GlassDock) — including the shadow it does not have — so the bars
 * along this edge read as one bar broken in two rather than as two panels of
 * slightly different build. `px-1.5 py-1` replace the p-1 the toolbar ships
 * with; they merge, so neither is left to stylesheet order to settle.
 */
const SURFACE =
  'items-center gap-1 rounded-card border-(--dock-border-color) bg-(--dock-bg-color) px-1.5 py-1 backdrop-blur-xl backdrop-saturate-150';

/** The panel's corner of the board. */
const CORNER = 'absolute bottom-2 left-4 z-(--zIndex-layerUI)';

/** `my-0` and `self-center` correct the divider's own margin and stretch. */
const DIVIDER = 'mx-1 h-4 self-center bg-(--dock-separator-color) data-[orientation=vertical]:my-0';

/** Long enough to cross from the zoom level to what it opened without it closing. */
const FOLD_CLOSE_DELAY_MS = 180;

/**
 * View controls, bottom-left: the zoom readout with the actions that move it
 * and zoom to fit, then undo and redo.
 *
 * It shares this edge with the toolbar centred on it. Where all of it fits
 * beside the toolbar it is one bar; where it would reach the toolbar it folds
 * to the zoom level alone, which opens upwards on hover or a press — as a bar
 * over it on a wide board, as a list on a narrow one.
 */
export function ZoomPanel({
  zoom,
  // syncStatus,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onZoomToFit,
  history,
  layout = { kind: 'full' },
}: ZoomPanelProps) {
  const t = useT();
  const zoomPercent = Math.round(zoom * 100);
  const atMin = zoom <= MIN_ZOOM + ZOOM_EPSILON;
  const atMax = zoom >= MAX_ZOOM - ZOOM_EPSILON;

  const controlButton = (
    label: string,
    shortcut: string,
    icon: ReactNode,
    onClick: () => void,
    disabled = false,
  ) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <ToolbarButton
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
          render={<Button className={BUTTON_CLASS} size="icon" variant="ghost" />}
        >
          {icon}
        </ToolbarButton>
      </TooltipTrigger>
      <TooltipContent>
        {label} · {formatShortcut(shortcut)}
      </TooltipContent>
    </Tooltip>
  );

  // The readout is both the reading and the way back to 100%. It reads as a
  // label, so the button keeps the ghost surface and only lights up on hover.
  const zoomGroup = (
    <ToolbarGroup>
      {controlButton(t('commands.zoomOut'), 'mod+-', <Minus />, onZoomOut, atMin)}
      <Tooltip>
        <TooltipTrigger asChild>
          <ToolbarButton
            aria-label={t('zoom.resetCurrently', { percent: zoomPercent })}
            onClick={onResetZoom}
            render={
              <Button
                className="h-(--default-button-size) w-11 px-0 text-muted-foreground text-xs tabular-nums"
                variant="ghost"
              />
            }
          >
            {`${zoomPercent}%`}
          </ToolbarButton>
        </TooltipTrigger>
        <TooltipContent>
          {t('zoom.reset')} · {formatShortcut('mod+0')}
        </TooltipContent>
      </Tooltip>
      {controlButton(t('commands.zoomIn'), 'mod+=', <Plus />, onZoomIn, atMax)}
      {controlButton(t('commands.zoomToFit'), 'mod+2', <Scan />, onZoomToFit)}
    </ToolbarGroup>
  );

  const historyGroup = history && (
    <>
      <ToolbarSeparator className={DIVIDER} />
      <ToolbarGroup>
        {controlButton(t('commands.undo'), 'mod+z', <Undo2 />, history.onUndo, !history.canUndo)}
        {controlButton(
          t('commands.redo'),
          'mod+shift+z',
          <Redo2 />,
          history.onRedo,
          !history.canRedo,
        )}
      </ToolbarGroup>
    </>
  );

  if (layout.kind === 'full') {
    return (
      <Toolbar
        aria-label={t('zoom.viewControls')}
        // What a toast stands on: it measures where this panel is.
        data-zoom-panel=""
        className={cn(CORNER, SURFACE)}
      >
        {/* <SyncStatusDot status={syncStatus} /> */}
        {zoomGroup}
        {historyGroup}
      </Toolbar>
    );
  }

  return (
    // What a toast stands on, folded as unfolded.
    <div className={CORNER} data-zoom-panel="">
      <FoldedZoom
        label={t('zoom.viewControlsAt', { percent: zoomPercent })}
        percent={zoomPercent}
        opens={layout.opens}
        bar={
          <Toolbar aria-label={t('zoom.viewControls')} className={SURFACE}>
            {zoomGroup}
            {historyGroup}
          </Toolbar>
        }
        list={(close) => (
          <ZoomList
            atMin={atMin}
            atMax={atMax}
            onZoomIn={onZoomIn}
            onZoomOut={onZoomOut}
            onResetZoom={onResetZoom}
            onZoomToFit={() => {
              onZoomToFit();
              close();
            }}
            history={history}
          />
        )}
      />
    </div>
  );
}

/**
 * The zoom level alone, which opens the rest over it: on hover for a mouse,
 * on a press for a finger or pen, on focus for a keyboard. What it opens
 * stays while the pointer is on either, and goes a moment after it leaves
 * both, on Escape, or on a press anywhere else.
 */
function FoldedZoom({
  label,
  percent,
  opens,
  bar,
  list,
}: {
  label: string;
  percent: number;
  opens: 'row' | 'list';
  bar: ReactNode;
  list: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);

  const show = useCallback(() => {
    window.clearTimeout(closeTimer.current);
    setOpen(true);
  }, []);
  const close = useCallback(() => {
    window.clearTimeout(closeTimer.current);
    setOpen(false);
  }, []);
  const closeSoon = useCallback(() => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setOpen(false), FOLD_CLOSE_DELAY_MS);
  }, []);
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close();
    };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [open, close]);

  return (
    <div
      ref={rootRef}
      className="relative"
      data-testid="zoom-folded"
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') show();
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') closeSoon();
      }}
      onFocus={show}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) closeSoon();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          close();
        }
      }}
    >
      {open && (
        // Over the zoom level, from its left edge, clear of the toolbar beside it.
        <div className="absolute bottom-full left-0 pb-1.5" data-testid="zoom-unfolded">
          {opens === 'row' ? bar : list(close)}
        </div>
      )}
      <Button
        aria-label={label}
        aria-expanded={open}
        onClick={() => (open ? close() : show())}
        className={cn(
          SURFACE,
          'flex h-auto border px-2.5 text-muted-foreground text-xs tabular-nums',
        )}
        variant="ghost"
      >
        <span className="flex h-(--default-button-size) items-center">{`${percent}%`}</span>
      </Button>
    </div>
  );
}

/** The folded panel's list on a narrow board: what the bar does, with names and keys. */
function ZoomList({
  atMin,
  atMax,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onZoomToFit,
  history,
}: {
  atMin: boolean;
  atMax: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onZoomToFit: () => void;
  history: ZoomPanelProps['history'];
}) {
  const t = useT();
  const row = (label: string, shortcut: string, onClick: () => void, disabled = false) => (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={cn(menuButtonRowClasses, 'cursor-pointer')}
    >
      <span className="truncate">{label}</span>
      <MenuShortcut>{formatShortcut(shortcut)}</MenuShortcut>
    </button>
  );
  return (
    <div
      role="menu"
      aria-label={t('zoom.viewControls')}
      className={cn(
        menuSurfaceClasses,
        'flex w-max min-w-52 flex-col gap-y-0.5 p-1.5 shadow-[0_1px_2px_rgb(0_0_0/0.12)]',
      )}
    >
      {row(t('commands.zoomIn'), 'mod+=', onZoomIn, atMax)}
      {row(t('commands.zoomOut'), 'mod+-', onZoomOut, atMin)}
      {row(t('zoom.reset'), 'mod+0', onResetZoom)}
      {row(t('commands.zoomToFit'), 'mod+2', onZoomToFit)}
      {history && (
        <>
          <div role="separator" className={menuSeparatorClasses} />
          {row(t('commands.undo'), 'mod+z', history.onUndo, !history.canUndo)}
          {row(t('commands.redo'), 'mod+shift+z', history.onRedo, !history.canRedo)}
        </>
      )}
    </div>
  );
}

interface SyncStatusDotProps {
  status: SyncStatus;
}

/**
 * Connection state as a coloured dot. `role="status"` rather than a button:
 * there is nothing to press, and it announces itself when the state changes.
 *
 * Exported while it sits commented out of the panel above — `tsc` runs with
 * `noUnusedLocals`, which would otherwise fail the build on a parked local.
 */
export function SyncStatusDot({ status }: SyncStatusDotProps) {
  const { color, label, pulse } = describeSyncStatus(status);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div
          role="status"
          aria-label={label}
          className="inline-flex size-8 shrink-0 items-center justify-center"
        >
          <span
            className="size-2 rounded-full"
            style={{
              background: color,
              animation: pulse ? 'sync-pulse 1.5s ease-in-out infinite' : 'none',
            }}
          />
        </div>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function describeSyncStatus(status: SyncStatus): {
  color: string;
  label: string;
  pulse: boolean;
} {
  switch (status) {
    case 'idle':
      return { color: '#a1a1aa', label: translate('sync.idle'), pulse: false };
    case 'loading':
      return { color: '#f59e0b', label: translate('sync.loading'), pulse: true };
    case 'connecting':
      return { color: '#f59e0b', label: translate('sync.connecting'), pulse: true };
    case 'connected':
      return { color: '#22c55e', label: translate('sync.connected'), pulse: false };
    case 'reconnecting':
      return { color: '#f59e0b', label: translate('sync.reconnecting'), pulse: true };
    case 'offline':
      return {
        color: '#ef4444',
        label: translate('sync.offline'),
        pulse: false,
      };
    case 'error':
      return { color: '#ef4444', label: translate('sync.error'), pulse: false };
    default:
      return { color: '#a1a1aa', label: translate('sync.unknown'), pulse: false };
  }
}
