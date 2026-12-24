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

/**
 * The top-left corner of the board, kept free of the bar: the inset and
 * width of a button standing there, and the gap.
 */
const TOP_LEFT_CLEAR = 60;

interface BarRow {
  readonly boardWidth: number;
  /** The whole bar's width: its buttons, the line under them, a load test's numbers. */
  readonly barWidth: number;
  /** Its buttons' width, the part of it up in the top row. */
  readonly buttonsWidth: number;
  /** The buttons at the top right, in pixels from the board's left; null where there are none. */
  readonly row: { readonly left: number; readonly right: number } | null;
}

/**
 * How far left of the board's middle the flow's bar stands, so its buttons
 * stay up in the top row beside the ones at the top right: none where they
 * clear them centred, as far as clears them otherwise, and null where even
 * that would take them into the top-left corner or the bar off the board,
 * when it steps down under the row instead.
 */
export function flowBarOffset({ boardWidth, barWidth, buttonsWidth, row }: BarRow): number | null {
  if (!row || row.right <= row.left) return 0;
  const middle = boardWidth / 2;
  const buttonsLeft = middle - buttonsWidth / 2;
  if (buttonsLeft >= row.right) return 0;
  const offset = Math.ceil(Math.max(0, middle + buttonsWidth / 2 + FLOW_GAP - row.left));
  if (offset === 0) return 0;
  const fits = buttonsLeft - offset >= TOP_LEFT_CLEAR && middle - barWidth / 2 - offset >= FLOW_GAP;
  return fits ? offset : null;
}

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
