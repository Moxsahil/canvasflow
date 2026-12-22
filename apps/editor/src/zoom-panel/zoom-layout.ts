/**
 * How the zoom panel fits beside the toolbar that shares its edge.
 *
 * The panel's parts are all fixed in size, so its width is added up from them
 * rather than measured, which would need the whole panel drawn to find out it
 * does not fit. The figures are the panel as drawn: frame is its border and
 * padding, a segment the gaps and divider before a group.
 */
const FRAME = 14;
const ZOOM_GROUP = 140;
const SEGMENT = 17;
const HISTORY_GROUP = 60;

/** Narrower than this, the folded panel opens as a list; wider, as a bar. */
export const ZOOM_ROW_MIN_WIDTH = 768;

export type ZoomPanelLayout =
  /** Everything in one bar beside the toolbar. */
  | { kind: 'full' }
  /** The zoom level alone, opening upwards on hover or a press. */
  | { kind: 'folded'; opens: 'row' | 'list' };

export interface ZoomPanelSpace {
  /** Width free between the panel's corner and the toolbar, less the gap kept. */
  room: number;
  /** The board's width, which decides which way a folded panel opens. */
  boardWidth: number;
  /** Undo and redo are on it: not for viewers. */
  history: boolean;
}

/** The widest layout that fits, folding the panel rather than letting it reach the toolbar. */
export function zoomPanelLayout({ room, boardWidth, history }: ZoomPanelSpace): ZoomPanelLayout {
  const width = FRAME + ZOOM_GROUP + (history ? SEGMENT + HISTORY_GROUP : 0);
  if (width <= room) return { kind: 'full' };
  return { kind: 'folded', opens: boardWidth >= ZOOM_ROW_MIN_WIDTH ? 'row' : 'list' };
}
