import * as Y from 'yjs';
import { describe, expect, it } from 'vitest';
import { BoardDocument } from '../src/document/document.js';
import { shapeToYMap, yMapToShape } from '../src/document/yjs-shape.js';
import { hitTest } from '../src/hit-testing/hit-test.js';
import { renderSceneToSvgString } from '../src/renderers/svg-scene.js';
import { renderStaticScene } from '../src/renderers/static.js';
import { sanitizeShape } from '../src/sanitize/sanitize-shape.js';
import { findTextMatches, matchRects, searchableText } from '../src/search/find-text.js';
import { canBindTo } from '../src/shapes/arrow-binding.js';
import { shapeBounds } from '../src/shapes/bounds.js';
import { isTable, type Shape, type TableShape } from '../src/shapes/shape.js';
import { SpatialIndex } from '../src/spatial/index.js';
import {
  createTable,
  MAX_TABLE_COLUMNS,
  MAX_TABLE_ROWS,
  MIN_TABLE_COLUMN_WIDTH,
  tableCellAt,
  tableCellColor,
  tableCellKey,
  tableCellRect,
  tableCellText,
  tableLayout,
  tablePatch,
  tableTracks,
  withTableCellColor,
  withTableCellText,
  withTableSize,
  withTableTrackAdded,
  withTableTrackCleared,
  withTableTrackMoved,
  withTableTrackRemoved,
  withTableTrackSize,
} from '../src/shapes/table.js';

let next = 0;
const id = () => `i${next++}`;

function table(
  words: readonly (readonly string[])[] = [
    ['Task', 'Owner'],
    ['Copy', 'Sam'],
  ],
  overrides: Partial<Parameters<typeof createTable>[0]> = {},
): TableShape {
  const columns = tableTracks(words[0]!.length, 150, id);
  const rows = tableTracks(words.length, 0, id);
  const cells: Record<string, string> = {};
  words.forEach((line, r) =>
    line.forEach((text, c) => {
      if (text !== '') cells[tableCellKey(rows[r]!.id, columns[c]!.id)] = text;
    }),
  );
  return createTable({ id: 't1', x: 100, y: 50, seed: 1, columns, rows, cells, ...overrides });
}

function words(shape: TableShape): string[][] {
  return shape.rows.map((_, r) => shape.columns.map((__, c) => tableCellText(shape, r, c)));
}

function stored(doc: BoardDocument): TableShape {
  const shape = doc.getShapes().find((it) => it.id === 't1');
  if (!shape || !isTable(shape)) throw new Error('no table on the board');
  return shape;
}

/** Two people on one board, each with a copy of it, and a way to bring them together. */
function together(shape: Shape) {
  const one = new BoardDocument();
  one.addShape(shape);
  const two = new BoardDocument();
  two.applyUpdate(one.encodeState());
  const meet = () => {
    const [a, b] = [one.encodeState(), two.encodeState()];
    one.applyUpdate(b);
    two.applyUpdate(a);
  };
  return { one, two, meet };
}

describe('tableLayout', () => {
  it('is as wide as its columns and as tall as its words', () => {
    const layout = tableLayout(table());
    expect(layout.columnEdges).toEqual([0, 150, 300]);
    expect(layout.width).toBe(300);
    expect(layout.rowEdges[1]).toBeCloseTo(20 * 1.35 + 14);
    expect(layout.height).toBeCloseTo(2 * (20 * 1.35 + 14));
  });

  it('grows a row to hold the tallest of its cells, and only that row', () => {
    const plain = tableLayout(table());
    const grown = tableLayout(
      table([
        ['Task', 'Owner'],
        ['a good many words that cannot sit on one line', 'Sam'],
      ]),
    );
    expect(grown.rowEdges[1]).toBe(plain.rowEdges[1]);
    expect(grown.height).toBeGreaterThan(plain.height + 20);
  });

  it('breaks a word too long for its column rather than running over the next', () => {
    const long = table([['x'.repeat(200)]]);
    expect(tableLayout(long).width).toBe(150);
    expect(tableLayout(long).height).toBeGreaterThan(100);
  });

  it('keeps a height a row was dragged to, but never less than its words', () => {
    const tall = withTableTrackSize(table(), 'row', 1, 120);
    expect(tableCellRect(tall, 1, 0).height).toBe(120);
    const squashed = withTableTrackSize(table(), 'row', 1, 3);
    expect(tableCellRect(squashed, 1, 0).height).toBeCloseTo(41);
  });
});

describe('tableCellAt', () => {
  it('finds the cell under a point, edges included, and none outside', () => {
    const shape = table();
    expect(tableCellAt(shape, { x: 110, y: 60 })).toEqual({ row: 0, column: 0 });
    expect(tableCellAt(shape, { x: 260, y: 100 })).toEqual({ row: 1, column: 1 });
    const b = shapeBounds(shape);
    expect(tableCellAt(shape, { x: b.x + b.width, y: b.y + b.height })).toEqual({
      row: 1,
      column: 1,
    });
    expect(tableCellAt(shape, { x: 99, y: 60 })).toBeNull();
  });
});

describe('editing a table', () => {
  it('adds rows and columns where asked, keeping every word in its place', () => {
    let shape = withTableTrackAdded(table(), 'column', 1, 'new-column');
    shape = withTableTrackAdded(shape, 'row', 0, 'new-row');
    expect(words(shape)).toEqual([
      ['', '', ''],
      ['Task', '', 'Owner'],
      ['Copy', '', 'Sam'],
    ]);
  });

  it('still adds between two that share a sort key', () => {
    const shape = table();
    const same = { ...shape, rows: shape.rows.map((row) => ({ ...row, order: 'a0' })) };
    const added = withTableTrackAdded(same, 'row', 1, 'middle');
    expect(added.rows.map((row) => row.id)).toEqual([
      shape.rows[0]!.id,
      'middle',
      shape.rows[1]!.id,
    ]);
    expect(new Set(added.rows.map((row) => row.order)).size).toBe(3);
  });

  it('stops adding at the most a table holds', () => {
    const wide = table([Array.from({ length: MAX_TABLE_COLUMNS }, () => '')]);
    expect(withTableTrackAdded(wide, 'column', 0, 'x')).toBe(wide);
  });

  it('removes a row with its words, and says so when none would be left', () => {
    const shape = withTableTrackRemoved(table(), 'row', 0)!;
    expect(words(shape)).toEqual([['Copy', 'Sam']]);
    expect(Object.keys(shape.cells)).toHaveLength(2);
    expect(withTableTrackRemoved(shape, 'row', 0)).toBeNull();
  });

  it('clears one column and leaves the rest', () => {
    expect(words(withTableTrackCleared(table(), 'column', 1))).toEqual([
      ['Task', ''],
      ['Copy', ''],
    ]);
  });

  it('never makes a column narrower than it can be', () => {
    const shape = withTableTrackSize(table(), 'column', 0, 2);
    expect(shape.columns[0]!.size).toBe(MIN_TABLE_COLUMN_WIDTH);
    expect(withTableSize(shape, 1, 1).columns.map((it) => it.size)).toEqual([48, 48]);
  });

  it('stretches every column and row by the same share', () => {
    const shape = withTableSize(table(), 600, tableLayout(table()).height * 2);
    expect(shape.columns.map((it) => it.size)).toEqual([300, 300]);
    expect(tableLayout(shape).height).toBeCloseTo(164);
  });
});

describe('moving a row or column', () => {
  const names = (shape: TableShape) => shape.columns.map((it) => it.id);

  it('puts it before another with its words, or last', () => {
    const before = table([
      ['a', 'b', 'c'],
      ['1', '2', '3'],
    ]);
    const [a, , c] = names(before) as [string, string, string];
    expect(words(withTableTrackMoved(before, 'column', c, a))).toEqual([
      ['c', 'a', 'b'],
      ['3', '1', '2'],
    ]);
    expect(words(withTableTrackMoved(before, 'column', a, null))).toEqual([
      ['b', 'c', 'a'],
      ['2', '3', '1'],
    ]);
    const row = withTableTrackMoved(before, 'row', before.rows[1]!.id, before.rows[0]!.id);
    expect(words(row)[0]).toEqual(['1', '2', '3']);
  });

  it('changes nothing when dropped where it stands', () => {
    const before = table([['a', 'b', 'c']]);
    const [a, b] = names(before) as [string, string];
    expect(withTableTrackMoved(before, 'column', a, a)).toBe(before);
    expect(withTableTrackMoved(before, 'column', a, b)).toBe(before);
    expect(withTableTrackMoved(before, 'column', a, 'gone')).toBe(before);
  });

  it('writes the place of the one that moved and no other', () => {
    const before = table([['a', 'b', 'c']]);
    const [a] = names(before) as [string];
    const patch = tablePatch(before, withTableTrackMoved(before, 'column', a, null));
    expect(Object.keys(patch)).toEqual([`column:${a}`]);
  });

  it('still lands between two that share a sort key', () => {
    const before = table([['a', 'b', 'c']]);
    const [a, b, c] = before.columns;
    const same = { ...before, columns: [{ ...a!, order: b!.order }, b!, c!] };
    const moved = withTableTrackMoved(same, 'column', c!.id, b!.id);
    expect(words(moved)).toEqual([['a', 'c', 'b']]);
    const keys = moved.columns.map((it) => it.order);
    expect(new Set(keys).size).toBe(3);
    expect([...keys].sort()).toEqual(keys);
  });
});

describe('a cell’s colour', () => {
  const washed = () => {
    const plain = table();
    return withTableCellColor(plain, plain.rows[1]!.id, plain.columns[0]!.id, '#fa5252');
  };

  it('is read back from the board and from a file', () => {
    const doc = new BoardDocument();
    doc.addShape(washed());
    expect(tableCellColor(stored(doc), 1, 0)).toBe('#fa5252');
    expect(tableCellColor(stored(doc), 0, 0)).toBeNull();
    const read = sanitizeShape(JSON.parse(JSON.stringify(washed())), id) as TableShape;
    expect(tableCellColor(read, 1, 0)).toBe('#fa5252');
  });

  it('is not written for a table with none, and can be taken off again', () => {
    expect(table()).not.toHaveProperty('colors');
    const shape = washed();
    const off = withTableCellColor(shape, shape.rows[1]!.id, shape.columns[0]!.id, null);
    expect(off).not.toHaveProperty('colors');
    expect(Object.values(tablePatch(shape, off))).toEqual([null]);
  });

  it('goes with its row, and stays when only the words are cleared', () => {
    const shape = washed();
    expect(withTableTrackRemoved(shape, 'row', 1)).not.toHaveProperty('colors');
    expect(tableCellColor(withTableTrackCleared(shape, 'row', 1), 1, 0)).toBe('#fa5252');
  });

  it('is only ever a colour', () => {
    const shape = washed();
    const key = Object.keys(shape.colors!)[0]!;
    const read = sanitizeShape({ ...shape, colors: { [key]: 'url(#x)', other: '#ffffff' } }, id);
    expect(read).not.toHaveProperty('colors');
  });

  it('is drawn behind the words in an SVG', () => {
    const svg = renderSceneToSvgString([washed()], {});
    expect(svg).toContain('fill="#fa5252" fill-opacity="0.3"');
    expect(svg.indexOf('#fa5252')).toBeLessThan(svg.indexOf('<text'));
  });
});

describe('a table on the board', () => {
  it('is read back as it was written', () => {
    const doc = new BoardDocument();
    const shape = table();
    doc.addShape(shape);
    expect(stored(doc)).toMatchObject({ ...shape });
  });

  it('writes only what an edit changed', () => {
    const shape = table();
    const [row, column] = [shape.rows[1]!.id, shape.columns[1]!.id];
    expect(tablePatch(shape, withTableCellText(shape, row, column, 'Ana'))).toEqual({
      [`cell:${row}:${column}`]: 'Ana',
    });
    expect(tablePatch(shape, withTableCellText(shape, row, column, ''))).toEqual({
      [`cell:${row}:${column}`]: null,
    });
    expect(tablePatch(shape, shape)).toEqual({});
  });

  it('keeps both people’s words when they type into different cells', () => {
    const { one, two, meet } = together(table());
    const [a, b] = [stored(one), stored(two)];
    one.updateShape(
      't1',
      tablePatch(a, withTableCellText(a, a.rows[1]!.id, a.columns[0]!.id, 'Draft')),
    );
    two.updateShape(
      't1',
      tablePatch(b, withTableCellText(b, b.rows[1]!.id, b.columns[1]!.id, 'Ana')),
    );
    meet();
    expect(words(stored(one))[1]).toEqual(['Draft', 'Ana']);
    expect(stored(two)).toEqual(stored(one));
  });

  it('keeps a moved row, and what others type and colour in it meanwhile', () => {
    const { one, two, meet } = together(table());
    const [a, b] = [stored(one), stored(two)];
    const [head, body] = [a.rows[0]!, a.rows[1]!];
    one.updateShape('t1', tablePatch(a, withTableTrackMoved(a, 'row', body.id, head.id)));
    const typed = withTableCellText(b, body.id, b.columns[1]!.id, 'Ana');
    two.updateShape(
      't1',
      tablePatch(b, withTableCellColor(typed, body.id, b.columns[0]!.id, '#40c057')),
    );
    meet();
    expect(words(stored(one))).toEqual([
      ['Copy', 'Ana'],
      ['Task', 'Owner'],
    ]);
    expect(tableCellColor(stored(one), 0, 0)).toBe('#40c057');
    expect(stored(two)).toEqual(stored(one));
  });

  it('keeps both rows when two people add one at the same place', () => {
    const { one, two, meet } = together(table());
    for (const [doc, row] of [
      [one, 'from-one'],
      [two, 'from-two'],
    ] as const) {
      const shape = stored(doc);
      doc.updateShape('t1', tablePatch(shape, withTableTrackAdded(shape, 'row', 2, row)));
    }
    meet();
    expect(stored(one).rows).toHaveLength(4);
    expect(stored(two).rows).toEqual(stored(one).rows);
    // And one more still fits between the two that share a key.
    const shape = stored(one);
    one.updateShape('t1', tablePatch(shape, withTableTrackAdded(shape, 'row', 3, 'between')));
    expect(
      stored(one)
        .rows.map((it) => it.id)
        .indexOf('between'),
    ).toBe(3);
  });

  it('keeps words in the right cell when a row lands above them meanwhile', () => {
    const { one, two, meet } = together(table());
    const typed = stored(one);
    one.updateShape(
      't1',
      tablePatch(typed, withTableCellText(typed, typed.rows[1]!.id, typed.columns[0]!.id, 'Draft')),
    );
    const other = stored(two);
    two.updateShape('t1', tablePatch(other, withTableTrackAdded(other, 'row', 0, 'top')));
    meet();
    expect(words(stored(one))).toEqual([
      ['', ''],
      ['Task', 'Owner'],
      ['Draft', 'Sam'],
    ]);
  });

  it('takes one undo to bring a deleted column back with its words', () => {
    const doc = new BoardDocument();
    doc.addShape(table());
    doc.breakUndoGroup();
    const shape = stored(doc);
    doc.updateShape('t1', tablePatch(shape, withTableTrackRemoved(shape, 'column', 1)!));
    expect(words(stored(doc))).toEqual([['Task'], ['Copy']]);
    doc.undo();
    expect(words(stored(doc))).toEqual(words(shape));
  });

  it('copies with everything in it, apart from the original', () => {
    const doc = new BoardDocument();
    doc.addShape(table());
    const [copyId] = doc.duplicateShapes(['t1'], { dx: 10, dy: 10 }, () => 'copy');
    const copy = doc.getShapes().find((it) => it.id === copyId) as TableShape;
    expect(words(copy)).toEqual(words(stored(doc)));
    doc.updateShape(
      'copy',
      tablePatch(copy, withTableCellText(copy, copy.rows[0]!.id, copy.columns[0]!.id, 'Mine')),
    );
    expect(words(stored(doc))[0]).toEqual(['Task', 'Owner']);
  });

  it('is left out rather than drawn broken when nothing in it can be read', () => {
    const doc = new Y.Doc();
    const map = shapeToYMap(table());
    doc.getArray('shapes').push([map]);
    for (const key of [...map.keys()]) {
      if (key.startsWith('column:')) map.set(key, { order: 4, size: 'wide' });
    }
    expect(yMapToShape(map)).toBeNull();
  });

  it('reads a size that is not a number as the usual one', () => {
    const doc = new Y.Doc();
    const map = shapeToYMap(table());
    doc.getArray('shapes').push([map]);
    for (const key of [...map.keys()]) {
      if (key.startsWith('column:')) map.set(key, { order: 'a0', size: Number.NaN });
    }
    const bounds = shapeBounds(yMapToShape(map)!);
    expect(bounds.width).toBe(300);
    expect(Number.isFinite(bounds.height)).toBe(true);
  });
});

describe('a table from a file', () => {
  it('comes through whole', () => {
    const shape = table();
    const read = sanitizeShape(JSON.parse(JSON.stringify(shape)), () => 'new');
    expect(read).not.toBeNull();
    expect(words(read as TableShape)).toEqual(words(shape));
  });

  it('is cut to the most a table holds, and drops what is not a cell', () => {
    const shape = table([Array.from({ length: 3 }, () => 'a')]);
    const raw = JSON.parse(JSON.stringify(shape)) as Record<string, unknown>;
    raw.rows = [...tableTracks(MAX_TABLE_ROWS + 50, 0, id), { id: 'a:b', order: 'z' }];
    raw.cells = { 'nowhere:at-all': 'lost', constructor: 'x' };
    const read = sanitizeShape(raw, () => 'new') as TableShape;
    expect(read.rows).toHaveLength(MAX_TABLE_ROWS);
    expect(read.cells).toEqual({});
  });

  it('is refused without rows or columns', () => {
    expect(sanitizeShape({ ...table(), columns: [] }, () => 'new')).toBeNull();
  });
});

describe('a table among other shapes', () => {
  it('is picked up anywhere inside it, and arrows attach to it', () => {
    const shape = table();
    const index = new SpatialIndex();
    index.rebuild([shape]);
    expect(hitTest([shape], index, 175, 75)?.id).toBe('t1');
    expect(canBindTo(shape)).toBe(true);
  });

  it('is searched cell by cell, each match outlined inside its own cell', () => {
    const shape = table();
    const { matches } = findTextMatches([shape], 'sam');
    expect(matches).toHaveLength(1);
    const [rect] = matchRects(searchableText(shape)!, matches[0]!.index, matches[0]!.length);
    const cell = tableCellRect(shape, 1, 1);
    expect(rect!.x).toBeGreaterThanOrEqual(cell.x);
    expect(rect!.y).toBeGreaterThanOrEqual(cell.y);
    expect(rect!.x + rect!.width).toBeLessThan(cell.x + cell.width);
    expect(rect!.y + rect!.height).toBeLessThanOrEqual(cell.y + cell.height);
    // Never across two cells.
    expect(findTextMatches([shape], 'copysam').matches).toHaveLength(0);
  });

  it('is exported with its words escaped and in the board’s ink', () => {
    const svg = renderSceneToSvgString([table([['<b>', 'Owner']])], { darkMode: true });
    expect(svg).toContain('&lt;b&gt;');
    expect(svg).toContain('#e3e3e8');
    expect(svg).not.toContain('NaN');
  });

  it('leaves the words being typed to the overlay', () => {
    const shape = table([['WWWW']], { header: 'none' });
    const paint = (editing: boolean) => {
      const canvas = new OffscreenCanvas(400, 200);
      const ctx = canvas.getContext('2d')!;
      renderStaticScene(ctx, canvas, {
        shapes: [shape],
        camera: { x: 0, y: 0, zoom: 1 },
        width: 400,
        height: 200,
        dpr: 1,
        ...(editing && {
          editingCell: {
            tableId: 't1',
            cell: tableCellKey(shape.rows[0]!.id, shape.columns[0]!.id),
          },
        }),
      } as never);
      const { data } = ctx.getImageData(106, 56, 100, 28);
      return data.some((value, i) => i % 4 === 3 && value > 0);
    };
    expect(paint(false)).toBe(true);
    expect(paint(true)).toBe(false);
  });
});
