import { describe, expect, it } from 'vitest';
import {
  tableBounds,
  tableCellText,
  tableLayout,
  withTableCellText,
} from '@canvasflow/canvas-engine';
import { resizeShape } from '../machine/tool-machine';
import { DEFAULT_ITEM_STYLE } from '../machine/tool-machine.types';
import {
  cellAlong,
  clearOf,
  newTable,
  withSizesOf,
  withCellsFilled,
  dropIndex,
  withTrackCount,
} from './table-ops';

let ids = 0;
const genId = () => `id-${++ids}`;
const tableOf = (columns: number, rows: number, screenWidth = 1400) =>
  newTable({ columns, rows }, DEFAULT_ITEM_STYLE, { scale: 1, screenWidth, genId });

describe('newTable', () => {
  it('has the rows and columns picked, all empty', () => {
    const table = tableOf(3, 4);
    expect([table.columns.length, table.rows.length]).toEqual([3, 4]);
    expect(tableCellText(table, 0, 0)).toBe('');
  });

  it('shares out the screen between many columns', () => {
    expect(tableBounds(tableOf(8, 2)).width).toBeLessThanOrEqual(8 * 80);
    expect(tableBounds(tableOf(3, 2, 390)).width).toBeLessThanOrEqual(330);
  });
});

describe('clearOf', () => {
  const rect = { x: 0, y: 0, width: 100, height: 50 };

  it('leaves alone what lands on nothing', () => {
    expect(clearOf(rect, [{ x: 300, y: 0, width: 10, height: 10 }], 1)).toEqual(rect);
  });

  it('goes down past everything in the way', () => {
    const others = [
      { x: 10, y: 80, width: 50, height: 60 },
      { x: 0, y: 0, width: 50, height: 40 },
    ];
    expect(clearOf(rect, others, 1).y).toBe(180);
  });
});

describe('cellAlong', () => {
  it('reads across, then down, and stops at either end', () => {
    const table = tableOf(2, 2);
    expect(cellAlong(table, 0, 1, 1)).toEqual({ row: 1, column: 0 });
    expect(cellAlong(table, 1, 0, -1)).toEqual({ row: 0, column: 1 });
    expect(cellAlong(table, 1, 1, 1)).toBeNull();
    expect(cellAlong(table, 0, 0, -1)).toBeNull();
  });
});

describe('withTrackCount', () => {
  it('adds at the end and takes from the end', () => {
    const table = tableOf(2, 2);
    const wider = withTrackCount(table, 'column', 4, genId);
    expect(wider.columns.slice(0, 2)).toEqual(table.columns);
    expect(wider.columns).toHaveLength(4);
    expect(withTrackCount(wider, 'column', 1, genId).columns).toEqual([table.columns[0]]);
  });

  it('never takes the last one, nor goes past the most a table holds', () => {
    expect(withTrackCount(tableOf(2, 2), 'row', 0, genId).rows).toHaveLength(1);
    expect(withTrackCount(tableOf(2, 2), 'column', 999, genId).columns).toHaveLength(30);
  });
});

describe('resizing a table', () => {
  it('shares the new width between its columns', () => {
    const table = tableOf(2, 2);
    const wider = resizeShape(table, 4, 100, 0) as typeof table;
    expect(tableBounds(wider).width).toBeCloseTo(tableBounds(table).width + 100);
    expect(wider.columns[0]!.size).toBeCloseTo(wider.columns[1]!.size);
  });

  it('holds the far corner still when it can get no smaller', () => {
    const table = tableOf(2, 2);
    const { width, height } = tableBounds(table);
    const small = tableBounds(resizeShape(table, 0, 5000, 5000) as typeof table);
    expect(small.x + small.width).toBeCloseTo(width);
    expect(small.y + small.height).toBeCloseTo(height);
    expect(small.height).toBeGreaterThan(20);
  });

  it('keeps what someone else did to the table meanwhile', () => {
    const table = tableOf(2, 2);
    const resized = resizeShape(table, 4, 100, 60) as typeof table;
    const typed = withTableCellText(table, table.rows[0]!.id, table.columns[0]!.id, 'Hello');
    const theirs = withTrackCount(typed, 'row', 3, genId);
    const now = withSizesOf(theirs, resized);
    expect(tableCellText(now, 0, 0)).toBe('Hello');
    expect(now.rows).toHaveLength(3);
    expect(tableLayout(now).width).toBeCloseTo(tableLayout(resized).width);
  });
});

describe('filling a table with cells', () => {
  const wordsOf = (table: ReturnType<typeof tableOf>) =>
    table.rows.map((_, r) => table.columns.map((__, c) => tableCellText(table, r, c)));

  it('writes over from one cell on, growing past the edges and no further', () => {
    const table = tableOf(2, 2);
    const filled = withCellsFilled(
      table,
      1,
      1,
      [
        ['a', 'b'],
        ['c', ''],
      ],
      genId,
    );
    expect(wordsOf(filled)).toEqual([
      ['', '', ''],
      ['', 'a', 'b'],
      ['', 'c', ''],
    ]);
    const emptied = withCellsFilled(filled, 1, 1, [['', 'z']], genId);
    expect(wordsOf(emptied)[1]).toEqual(['', '', 'z']);
    expect(emptied.rows).toHaveLength(3);
  });

  it('leaves out what is past the most a table holds', () => {
    // As many as a whole sheet has.
    const tall = Array.from({ length: 300_000 }, (_, i) => [`${i}`]);
    const filled = withCellsFilled(tableOf(2, 2), 0, 0, tall, genId);
    expect(filled.rows).toHaveLength(100);
    expect(tableCellText(filled, 99, 0)).toBe('99');
  });
});

describe('dropIndex', () => {
  it('is the gap nearest the pointer, and an end past either end', () => {
    const edges = [0, 100, 300];
    expect([-50, 40, 60, 190, 210, 900].map((at) => dropIndex(edges, at))).toEqual([
      0, 0, 1, 1, 2, 2,
    ]);
  });
});
