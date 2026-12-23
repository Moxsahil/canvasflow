import type { CSSProperties } from 'react';

/**
 * Where the flow's bar stands on the board — its buttons, the line under
 * them and, in a load test, its numbers — so what sits beside it or under it
 * can keep clear of it, however wide it has grown.
 */
export interface FlowBarPlace {
  /** Its edges, in pixels from the board's left and top. */
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
}

/** The gap kept between the flow's bar and whatever is beside or under it. */
export const FLOW_GAP = 8;

/** A side panel's top under the top row, and under the phone's taller one. */
const PANEL_TOP = 64;
const PANEL_TOP_LOWER = 160;

/** A side panel's inset from the board's right edge, and on a phone from either edge. */
const PANEL_INSET = 16;
const PANEL_INSET_PHONE = 8;

interface PanelPlace {
  readonly place: FlowBarPlace | null;
  readonly boardWidth: number;
  /** The panel's width; a phone's panels run the board's width instead. */
  readonly panelWidth: number;
  readonly phone: boolean;
  /** The top row runs across the middle, so the flow's bar sits under it. */
  readonly belowTopRow: boolean;
}

/**
 * Where a panel at the board's right edge stands: just under the top row,
 * and under the flow's bar as well wherever the two would meet — lower by as
 * much as it has to be, and that much shorter.
 */
export function flowPanelStyle({
  place,
  boardWidth,
  panelWidth,
  phone,
  belowTopRow,
}: PanelPlace): CSSProperties {
  const base = phone || belowTopRow ? PANEL_TOP_LOWER : PANEL_TOP;
  let top = base;
  if (place) {
    const left = phone ? PANEL_INSET_PHONE : boardWidth - PANEL_INSET - panelWidth;
    if (place.right + FLOW_GAP > left) top = Math.max(base, place.bottom + FLOW_GAP);
  }
  return { top, maxHeight: `calc(100% - ${top - base}px - 12rem)` };
}
