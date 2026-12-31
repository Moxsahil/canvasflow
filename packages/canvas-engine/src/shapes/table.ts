import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing';
import type { Point, Rect } from '../math.js';
import { registerTextLayoutCache } from '../utils/text-measure.js';
import { wrapWords, type WrappedLine } from '../utils/wrap-words.js';
import {
  fontSizeOf,
  shapeScale,
  type Shape,
  type TableAxis,
  type TableHeader,
  type TableShape,
  type TableTrack,
} from './shape.js';
import { resolveBaseStyle, type BaseStyleInput } from './style.js';
import { DEFAULT_FONT_FAMILY } from './text.js';

/** The most a table can hold, so one paste or file cannot stall the board. */
export const MAX_TABLE_COLUMNS = 30;
export const MAX_TABLE_ROWS = 100;
/** The longest a cell's words can be. */
export const MAX_TABLE_CELL_LENGTH = 5_000;

export const DEFAULT_TABLE_FONT_SIZE = 20;
/** A new column's width, at 1:1. */
export const DEFAULT_TABLE_COLUMN_WIDTH = 150;
/** The narrowest a column can be dragged to, at 1:1. */
export const MIN_TABLE_COLUMN_WIDTH = 48;

/** Space between a cell's lines and its words, at 1:1. */
const PADDING_X = 10;
const PADDING_Y = 7;
const LINE_HEIGHT = 1.35;
/** How thick a table's lines are and how round its corners, at 1:1. */
const LINE_WIDTH = 1.5;
const CORNER_RADIUS = 10;

/** What is kept under keys of its own: the rows, the columns, and what is in the cells. */
export type TableContent = Pick<TableShape, 'columns' | 'rows' | 'cells' | 'colors'>;

/** A cell's colour, as the colour picker writes one. */
const CELL_COLOR = /^#[0-9a-f]{6}$/i;

const HEADERS = ['none', 'row', 'both'] as const;
const ALIGNS = ['left', 'center', 'right'] as const;

/** Where one cell's words are kept: its row and its column, by id. */
export function tableCellKey(rowId: string, columnId: string): string {
  return `${rowId}:${columnId}`;
}

export function readTableHeader(value: unknown): TableHeader {
  return HEADERS.includes(value as TableHeader) ? (value as TableHeader) : 'row';
}

function positive(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

// --- making one ---

export function createTable(
  input: BaseStyleInput & {
    id: string;
    x: number;
    y: number;
    columns: readonly TableTrack[];
    rows: readonly TableTrack[];
    cells?: Readonly<Record<string, string>>;
    colors?: Readonly<Record<string, string>>;
    header?: TableHeader;
    fontSize?: number;
    fontFamily?: string;
    textAlign?: 'left' | 'center' | 'right';
  },
): TableShape {
  return {
    kind: 'table',
    id: input.id,
    x: input.x,
    y: input.y,
    columns: input.columns,
    rows: input.rows,
    cells: input.cells ?? {},
    ...withColors(input.colors ?? {}),
    header: input.header ?? 'row',
    fontSize: positive(input.fontSize, DEFAULT_TABLE_FONT_SIZE),
    fontFamily: input.fontFamily ?? DEFAULT_FONT_FAMILY,
    textAlign: input.textAlign ?? 'left',
    ...resolveBaseStyle(input),
    // Ruled, never sketched: a grid of jittered lines would fight its words.
    fillColor: null,
    fillStyle: 'solid',
    roughness: 0,
    strokeStyle: 'solid',
  };
}

/** `colors` as a table holds them: left out altogether when no cell has one. */
function withColors(colors: Readonly<Record<string, string>>): Pick<TableShape, 'colors'> {
  return Object.keys(colors).length > 0 ? { colors } : {};
}

/** `count` rows or columns in order, each `size` across. */
export function tableTracks(count: number, size: number, genId: () => string): TableTrack[] {
  return generateNKeysBetween(null, null, count).map((order) => ({ id: genId(), order, size }));
}

/**
 * Rows or columns as they are read off the board: in order, and two people's
 * that landed on the same key in one order for everyone.
 */
function inOrder(tracks: readonly TableTrack[]): TableTrack[] {
  return [...tracks].sort((a, b) =>
    a.order === b.order ? (a.id < b.id ? -1 : 1) : a.order < b.order ? -1 : 1,
  );
}

// --- how it is kept on the board ---

/**
 * Every row, column and cell under a key of its own, with a plain value.
 *
 * One key each is what lets two people work on a table at once: words typed
 * into different cells, or a row added by each, are different keys and both
 * stay. Held as one list, the later write would throw the other away.
 *
 * Null stands for one that was taken out, and reads as not there.
 */
const COLUMN_KEY = 'column:';
const ROW_KEY = 'row:';
const CELL_KEY = 'cell:';
const COLOR_KEY = 'fill:';

type StoredTrack = { readonly order: string; readonly size: number };

function storedTrack(track: TableTrack): StoredTrack {
  return { order: track.order, size: track.size };
}

function readTrack(id: string, value: unknown): TableTrack | null {
  if (id === '' || typeof value !== 'object' || value === null) return null;
  const { order, size } = value as Partial<StoredTrack>;
  if (typeof order !== 'string' || order === '') return null;
  return {
    id,
    order,
    size: typeof size === 'number' && Number.isFinite(size) && size >= 0 ? size : 0,
  };
}

/** A table's rows, columns, words and cell colours, as the keys they are stored under. */
export function tableEntries(table: TableContent): Array<[string, StoredTrack | string]> {
  return [
    ...table.columns.map((it): [string, StoredTrack] => [COLUMN_KEY + it.id, storedTrack(it)]),
    ...table.rows.map((it): [string, StoredTrack] => [ROW_KEY + it.id, storedTrack(it)]),
    ...Object.entries(table.cells)
      .filter(([, text]) => text !== '')
      .map(([key, text]): [string, string] => [CELL_KEY + key, text]),
    ...Object.entries(table.colors ?? {}).map(([key, color]): [string, string] => [
      COLOR_KEY + key,
      color,
    ]),
  ];
}

/**
 * The rows, columns, words and colours read back from stored keys, each one checked.
 * Null when no row or no column is left: there is no table to draw.
 */
export function readTableEntries(
  entries: Iterable<readonly [string, unknown]>,
): TableContent | null {
  const columns: TableTrack[] = [];
  const rows: TableTrack[] = [];
  const cells: Record<string, string> = {};
  const colors: Record<string, string> = {};
  for (const [key, value] of entries) {
    if (key.startsWith(COLUMN_KEY)) {
      const track = readTrack(key.slice(COLUMN_KEY.length), value);
      if (track) columns.push({ ...track, size: track.size || DEFAULT_TABLE_COLUMN_WIDTH });
    } else if (key.startsWith(ROW_KEY)) {
      const track = readTrack(key.slice(ROW_KEY.length), value);
      if (track) rows.push(track);
    } else if (key.startsWith(CELL_KEY) && typeof value === 'string' && value !== '') {
      cells[key.slice(CELL_KEY.length)] = value;
    } else if (key.startsWith(COLOR_KEY) && typeof value === 'string' && CELL_COLOR.test(value)) {
      colors[key.slice(COLOR_KEY.length)] = value;
    }
  }
  if (columns.length === 0 || rows.length === 0) return null;
  return { columns: inOrder(columns), rows: inOrder(rows), cells, ...withColors(colors) };
}

/**
 * What changed between a table and an edited copy of it, as the keys to
 * write — and only those, so nothing anyone else did to the rest of the table
 * is written over.
 */
export function tablePatch(before: TableShape, after: TableShape): Partial<Shape> {
  const patch: Record<string, unknown> = {};
  for (const key of ['x', 'y', 'header', 'fontSize', 'fontFamily', 'textAlign'] as const) {
    if (before[key] !== after[key]) patch[key] = after[key];
  }
  const was = new Map(tableEntries(before));
  const now = new Map(tableEntries(after));
  for (const [key, value] of now) {
    const old = was.get(key);
    const same =
      typeof value === 'string' || typeof old !== 'object'
        ? value === old
        : value.order === old.order && value.size === old.size;
    if (!same) patch[key] = value;
  }
  for (const key of was.keys()) if (!now.has(key)) patch[key] = null;
  return patch as Partial<Shape>;
}

// --- where everything goes ---

export interface TableLayout {
  readonly width: number;
  readonly height: number;
  /** Each column's left edge, and the table's right edge last; from its left. */
  readonly columnEdges: readonly number[];
  /** Each row's top edge, and the table's bottom edge last; from its top. */
  readonly rowEdges: readonly number[];
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly paddingX: number;
  readonly paddingY: number;
  readonly lineWidth: number;
  readonly cornerRadius: number;
}

const wrapCache = new Map<string, readonly WrappedLine[]>();
const WRAP_CACHE_LIMIT = 4096;
let layouts = new WeakMap<TableShape, TableLayout>();
registerTextLayoutCache(() => {
  wrapCache.clear();
  layouts = new WeakMap();
});

export function isTableHeaderCell(table: TableShape, row: number, column: number): boolean {
  return (table.header !== 'none' && row === 0) || (table.header === 'both' && column === 0);
}

/** The font a cell's words are set in, heavier in the header. */
export function tableCellFont(table: TableShape, row: number, column: number): string {
  const weight = isTableHeaderCell(table, row, column) ? '600 ' : '';
  return `${weight}${fontSizeOf(table)}px ${table.fontFamily}`;
}

export function tableCellText(table: TableShape, row: number, column: number): string {
  const rowId = table.rows[row]?.id;
  const columnId = table.columns[column]?.id;
  if (rowId === undefined || columnId === undefined) return '';
  return table.cells[tableCellKey(rowId, columnId)] ?? '';
}

/** A cell's words, broken into the lines its column has room for. */
export function tableCellLines(
  table: TableShape,
  row: number,
  column: number,
): readonly WrappedLine[] {
  const text = tableCellText(table, row, column);
  if (text === '') return [];
  const room = Math.max(1, table.columns[column]!.size - PADDING_X * 2 * shapeScale(table));
  const font = tableCellFont(table, row, column);
  const key = `${font}\u0000${room}\u0000${text}`;
  const cached = wrapCache.get(key);
  if (cached) return cached;
  const { lines } = wrapWords(text, font, fontSizeOf(table), room, true);
  if (wrapCache.size >= WRAP_CACHE_LIMIT) wrapCache.clear();
  wrapCache.set(key, lines);
  return lines;
}

/**
 * How wide each column and how tall each row is drawn.
 *
 * A column is as wide as it was made. A row is as tall as it was asked to be
 * and never less than its words need — worked out rather than stored, so two
 * people typing in one row never write heights over each other.
 */
export function tableLayout(table: TableShape): TableLayout {
  const cached = layouts.get(table);
  if (cached) return cached;
  const scale = shapeScale(table);
  const fontSize = fontSizeOf(table);
  const lineHeight = fontSize * LINE_HEIGHT;
  const paddingY = PADDING_Y * scale;

  const columnEdges = [0];
  for (const column of table.columns) columnEdges.push(columnEdges.at(-1)! + column.size);
  const rowEdges = [0];
  table.rows.forEach((row, index) => {
    let lines = 1;
    for (let column = 0; column < table.columns.length; column++) {
      lines = Math.max(lines, tableCellLines(table, index, column).length);
    }
    rowEdges.push(rowEdges.at(-1)! + Math.max(row.size, lines * lineHeight + paddingY * 2));
  });

  const layout: TableLayout = {
    width: columnEdges.at(-1)!,
    height: rowEdges.at(-1)!,
    columnEdges,
    rowEdges,
    fontSize,
    lineHeight,
    paddingX: PADDING_X * scale,
    paddingY,
    lineWidth: LINE_WIDTH * scale,
    cornerRadius: CORNER_RADIUS * scale,
  };
  layouts.set(table, layout);
  return layout;
}

export function tableBounds(table: TableShape): Rect {
  const { width, height } = tableLayout(table);
  return { x: table.x, y: table.y, width, height };
}

/** One cell's box, on the board. */
export function tableCellRect(table: TableShape, row: number, column: number): Rect {
  const { columnEdges, rowEdges } = tableLayout(table);
  const x = columnEdges[column] ?? 0;
  const y = rowEdges[row] ?? 0;
  return {
    x: table.x + x,
    y: table.y + y,
    width: (columnEdges[column + 1] ?? x) - x,
    height: (rowEdges[row + 1] ?? y) - y,
  };
}

/** The cell at a point on the board, or null outside the table. */
export function tableCellAt(
  table: TableShape,
  point: Point,
): { readonly row: number; readonly column: number } | null {
  const { columnEdges, rowEdges, width, height } = tableLayout(table);
  const x = point.x - table.x;
  const y = point.y - table.y;
  if (x < 0 || y < 0 || x > width || y > height) return null;
  const at = (edges: readonly number[], value: number) => {
    const next = edges.findIndex((edge, index) => index > 0 && value < edge);
    return (next === -1 ? edges.length - 1 : next) - 1;
  };
  return { row: at(rowEdges, y), column: at(columnEdges, x) };
}

// --- changing it ---

function tracksOf(table: TableShape, axis: TableAxis): readonly TableTrack[] {
  return axis === 'column' ? table.columns : table.rows;
}

function withTracks(table: TableShape, axis: TableAxis, tracks: readonly TableTrack[]): TableShape {
  return axis === 'column' ? { ...table, columns: tracks } : { ...table, rows: tracks };
}

/** The same rows or columns, all given new keys in the order they stand in. */
function inNewOrder(tracks: readonly TableTrack[]): TableTrack[] {
  const keys = generateNKeysBetween(null, null, tracks.length);
  return tracks.map((track, i) => ({ ...track, order: keys[i]! }));
}

export function canAddTableTrack(table: TableShape, axis: TableAxis): boolean {
  const limit = axis === 'column' ? MAX_TABLE_COLUMNS : MAX_TABLE_ROWS;
  return tracksOf(table, axis).length < limit;
}

/**
 * A row or a column added before the one at `index`, or at the end. A new
 * column is as wide as the one beside it; a new row as tall as its words.
 */
export function withTableTrackAdded(
  table: TableShape,
  axis: TableAxis,
  index: number,
  id: string,
): TableShape {
  if (!canAddTableTrack(table, axis)) return table;
  const tracks = tracksOf(table, axis);
  const at = Math.max(0, Math.min(tracks.length, index));
  const size = axis === 'column' ? (tracks[Math.max(0, at - 1)] ?? tracks[0])!.size : 0;
  const placed = (order: string) => [
    ...tracks.slice(0, at),
    { id, order, size },
    ...tracks.slice(at),
  ];
  try {
    const order = generateKeyBetween(tracks[at - 1]?.order ?? null, tracks[at]?.order ?? null);
    return withTracks(table, axis, placed(order));
  } catch {
    // Two people added one at the same place, and nothing fits between their
    // keys.
    return withTracks(table, axis, inNewOrder(placed('')));
  }
}

/**
 * With one row or column moved to stand before another, or last when `beforeId`
 * is null. Only its own place is written, so moving one while somebody else
 * works in it, or moves another, keeps both.
 */
export function withTableTrackMoved(
  table: TableShape,
  axis: TableAxis,
  id: string,
  beforeId: string | null,
): TableShape {
  const tracks = tracksOf(table, axis);
  const from = tracks.findIndex((it) => it.id === id);
  const moved = tracks[from];
  if (!moved || id === beforeId) return table;
  const others = tracks.filter((it) => it !== moved);
  const at = beforeId === null ? others.length : others.findIndex((it) => it.id === beforeId);
  if (at === -1 || at === from) return table;
  const placed = [...others.slice(0, at), moved, ...others.slice(at)];
  try {
    const order = generateKeyBetween(others[at - 1]?.order ?? null, others[at]?.order ?? null);
    return withTracks(
      table,
      axis,
      placed.map((it) => (it === moved ? { ...it, order } : it)),
    );
  } catch {
    return withTracks(table, axis, inNewOrder(placed));
  }
}

/** Without one row or column and its words; null when it was the last. */
export function withTableTrackRemoved(
  table: TableShape,
  axis: TableAxis,
  index: number,
): TableShape | null {
  const tracks = tracksOf(table, axis);
  if (!tracks[index]) return table;
  if (tracks.length === 1) return null;
  const { colors: _, ...rest } = table;
  return withTracks(
    {
      ...rest,
      cells: withoutTrack(table, axis, index, table.cells),
      ...withColors(withoutTrack(table, axis, index, table.colors ?? {})),
    },
    axis,
    tracks.filter((_, i) => i !== index),
  );
}

/** What `values` holds by cell, without the cells of one row or column. */
function withoutTrack(
  table: TableShape,
  axis: TableAxis,
  index: number,
  values: Readonly<Record<string, string>>,
): Record<string, string> {
  const id = tracksOf(table, axis)[index]!.id;
  const left = { ...values };
  for (const other of tracksOf(table, axis === 'column' ? 'row' : 'column')) {
    delete left[axis === 'column' ? tableCellKey(other.id, id) : tableCellKey(id, other.id)];
  }
  return left;
}

/** With one row's or column's words taken out. */
export function withTableTrackCleared(
  table: TableShape,
  axis: TableAxis,
  index: number,
): TableShape {
  if (!tracksOf(table, axis)[index]) return table;
  return { ...table, cells: withoutTrack(table, axis, index, table.cells) };
}

/** With one column's width or one row's height set, as far as it can go. */
export function withTableTrackSize(
  table: TableShape,
  axis: TableAxis,
  index: number,
  size: number,
): TableShape {
  const least = axis === 'column' ? MIN_TABLE_COLUMN_WIDTH * shapeScale(table) : 0;
  return withTracks(
    table,
    axis,
    tracksOf(table, axis).map((track, i) =>
      i === index ? { ...track, size: Math.max(least, size) } : track,
    ),
  );
}

export function withTableCellText(
  table: TableShape,
  rowId: string,
  columnId: string,
  text: string,
): TableShape {
  const cells = { ...table.cells };
  const key = tableCellKey(rowId, columnId);
  if (text === '') delete cells[key];
  else cells[key] = text.slice(0, MAX_TABLE_CELL_LENGTH);
  return { ...table, cells };
}

/** With one cell washed in a colour, or in none. */
export function withTableCellColor(
  table: TableShape,
  rowId: string,
  columnId: string,
  color: string | null,
): TableShape {
  const { colors: before, ...rest } = table;
  const colors = { ...before };
  const key = tableCellKey(rowId, columnId);
  if (color === null) delete colors[key];
  else if (CELL_COLOR.test(color)) colors[key] = color;
  return { ...rest, ...withColors(colors) };
}

export function tableCellColor(table: TableShape, row: number, column: number): string | null {
  const rowId = table.rows[row]?.id;
  const columnId = table.columns[column]?.id;
  if (rowId === undefined || columnId === undefined) return null;
  return table.colors?.[tableCellKey(rowId, columnId)] ?? null;
}

/**
 * The whole table stretched to a new size, every column and row keeping its
 * share. No column goes under its narrowest and no row under its words, so
 * the result can come out larger than asked.
 */
export function withTableSize(table: TableShape, width: number, height: number): TableShape {
  const layout = tableLayout(table);
  const least = MIN_TABLE_COLUMN_WIDTH * shapeScale(table);
  const across = Math.max(0, width) / layout.width;
  const down = Math.max(0, height) / layout.height;
  return {
    ...table,
    columns: table.columns.map((it) => ({ ...it, size: Math.max(least, it.size * across) })),
    rows:
      down === 1
        ? table.rows
        : table.rows.map((it, i) => ({
            ...it,
            size: (layout.rowEdges[i + 1]! - layout.rowEdges[i]!) * down,
          })),
  };
}

// --- reading one from outside ---

/**
 * A table's rows, columns, words and cell colours from a file or another
 * client. Rows and columns past the most a table holds are left out, and so
 * are words and colours that belong to none.
 */
export function readTableContent(raw: Readonly<Record<string, unknown>>): TableContent | null {
  const read = (value: unknown, limit: number): TableTrack[] => {
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>();
    const out: TableTrack[] = [];
    for (const entry of value.slice(0, limit) as unknown[]) {
      const id = (entry as { id?: unknown } | null)?.id;
      if (typeof id !== 'string' || id.length > 64 || id.includes(':') || seen.has(id)) continue;
      const track = readTrack(id, entry);
      if (!track) continue;
      seen.add(id);
      out.push(track);
    }
    return out;
  };
  const columns = read(raw.columns, MAX_TABLE_COLUMNS);
  const rows = read(raw.rows, MAX_TABLE_ROWS);
  const recordOf = (value: unknown) =>
    typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const words = recordOf(raw.cells);
  const washes = recordOf(raw.colors);
  const cells: Array<[string, string]> = [];
  const colors: Array<[string, string]> = [];
  for (const row of rows) {
    for (const column of columns) {
      const key = tableCellKey(row.id, column.id);
      const text = Object.hasOwn(words, key) ? words[key] : undefined;
      if (typeof text === 'string') cells.push([key, text.slice(0, MAX_TABLE_CELL_LENGTH)]);
      const color = Object.hasOwn(washes, key) ? washes[key] : undefined;
      if (typeof color === 'string') colors.push([key, color]);
    }
  }
  return readTableEntries(
    tableEntries({
      columns,
      rows,
      cells: Object.fromEntries(cells),
      colors: Object.fromEntries(colors),
    }),
  );
}

export function readTableAlign(value: unknown): 'left' | 'center' | 'right' {
  return ALIGNS.includes(value as 'left') ? (value as 'left') : 'left';
}

// --- its words, for search and for copying ---

export interface TableWordLine extends WrappedLine {
  /** Where the line is drawn: the x it is aligned on, and its top. */
  readonly x: number;
  readonly y: number;
  readonly font: string;
}

/** The x a cell's words are aligned on, as a text shape's is, on the board. */
export function tableCellTextX(table: TableShape, column: number): number {
  const { columnEdges, paddingX } = tableLayout(table);
  const left = columnEdges[column]!;
  const right = columnEdges[column + 1]!;
  const x =
    table.textAlign === 'left'
      ? left + paddingX
      : table.textAlign === 'right'
        ? right - paddingX
        : (left + right) / 2;
  return table.x + x;
}

/**
 * Every cell's words as one text, a cell to a line, and where each line of it
 * is drawn — so a search finds words in a cell and outlines them there.
 */
export function tableWords(table: TableShape): { text: string; lines: TableWordLine[] } {
  const { rowEdges, lineHeight, paddingY } = tableLayout(table);
  const lines: TableWordLine[] = [];
  let text = '';
  for (let row = 0; row < table.rows.length; row++) {
    for (let column = 0; column < table.columns.length; column++) {
      const words = tableCellText(table, row, column);
      if (words === '') continue;
      const offset = text.length;
      const font = tableCellFont(table, row, column);
      const x = tableCellTextX(table, column);
      tableCellLines(table, row, column).forEach((line, i) => {
        lines.push({
          text: line.text,
          start: offset + line.start,
          x,
          y: table.y + rowEdges[row]! + paddingY + i * lineHeight,
          font,
        });
      });
      text += `${words}\n`;
    }
  }
  return { text: text.trimEnd(), lines };
}
