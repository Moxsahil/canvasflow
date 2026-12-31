import {
  createTable,
  DEFAULT_TABLE_COLUMN_WIDTH,
  rectsIntersect,
  tableTracks,
  withTableTrackAdded,
  withTableTrackRemoved,
  type Rect,
  type TableAxis,
  type TableShape,
  type TableTrack,
} from '@canvasflow/canvas-engine';
import type { ItemStyle } from '../machine/tool-machine.types';

/** The biggest table the size grid offers. More are added on the table itself. */
export const GRID_COLUMNS = 8;
export const GRID_ROWS = 6;

/** The narrowest a new column is made to fit the screen, at 1:1. */
const NARROWEST_NEW_COLUMN = 80;
/** The widest a new table is made, at 1:1. */
const WIDEST_NEW_TABLE = 620;
/** Room left between a new table and what is already on the board, at 1:1. */
const CLEAR_OF_OTHERS = 40;

/**
 * An empty table, at the origin. Its columns share the width there is on
 * screen, so a table of eight still opens in view.
 */
export function newTable(
  size: { readonly columns: number; readonly rows: number },
  style: Pick<ItemStyle, 'strokeColor' | 'opacity' | 'fontFamily' | 'fontSize'>,
  { scale, screenWidth, genId }: { scale: number; screenWidth: number; genId: () => string },
): TableShape {
  const room = Math.min(WIDEST_NEW_TABLE, screenWidth - 60);
  const width = Math.max(
    NARROWEST_NEW_COLUMN,
    Math.min(DEFAULT_TABLE_COLUMN_WIDTH, Math.floor(room / size.columns)),
  );
  return createTable({
    id: genId(),
    x: 0,
    y: 0,
    columns: tableTracks(size.columns, width * scale, genId),
    rows: tableTracks(size.rows, 0, genId),
    strokeColor: style.strokeColor,
    opacity: style.opacity,
    fontFamily: style.fontFamily,
    fontSize: style.fontSize,
    scale,
  });
}

/**
 * `rect` moved down past everything it would land on, or as it is when it
 * lands on nothing.
 */
export function clearOf(rect: Rect, others: readonly Rect[], scale: number): Rect {
  const gap = CLEAR_OF_OTHERS * scale;
  let at = rect;
  // Each step passes at least one of them for good, so this ends.
  for (let i = 0; i <= others.length; i++) {
    const hit = others.find((other) => rectsIntersect(at, other));
    if (!hit) break;
    at = { ...at, y: hit.y + hit.height + gap };
  }
  return at;
}

/**
 * The cell `step` along in reading order, or null past either end — where Tab
 * goes, and Shift+Tab with a step of -1.
 */
export function cellAlong(
  table: Pick<TableShape, 'rows' | 'columns'>,
  row: number,
  column: number,
  step: 1 | -1,
): { readonly row: number; readonly column: number } | null {
  const across = table.columns.length;
  const index = row * across + column + step;
  if (index < 0 || index >= across * table.rows.length) return null;
  return { row: Math.floor(index / across), column: index % across };
}

/** The table with `count` rows or columns: more added at its end, or its last ones taken off. */
export function withTrackCount(
  table: TableShape,
  axis: TableAxis,
  count: number,
  genId: () => string,
): TableShape {
  const lengthOf = (it: TableShape) => (axis === 'column' ? it.columns : it.rows).length;
  let next = table;
  while (lengthOf(next) < count) {
    const grown = withTableTrackAdded(next, axis, lengthOf(next), genId());
    // As many as a table holds.
    if (lengthOf(grown) === lengthOf(next)) break;
    next = grown;
  }
  while (lengthOf(next) > Math.max(1, count)) {
    const cut = withTableTrackRemoved(next, axis, lengthOf(next) - 1);
    if (!cut) break;
    next = cut;
  }
  return next;
}

/**
 * `table` where `resized` stands and with its row and column sizes, for the
 * ones both have — everything else about `table` left as it is.
 */
export function withSizesOf(table: TableShape, resized: TableShape): TableShape {
  const sized = (tracks: readonly TableTrack[], from: readonly TableTrack[]) => {
    const sizes = new Map(from.map((it) => [it.id, it.size]));
    return tracks.map((it) => ({ ...it, size: sizes.get(it.id) ?? it.size }));
  };
  return {
    ...table,
    x: resized.x,
    y: resized.y,
    columns: sized(table.columns, resized.columns),
    rows: sized(table.rows, resized.rows),
  };
}
