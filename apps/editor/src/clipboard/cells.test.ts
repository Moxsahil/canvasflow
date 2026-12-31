import { describe, expect, it } from 'vitest';
import {
  createTable,
  tableCellKey,
  tableTracks,
  withTableCellColor,
  type TableShape,
} from '@canvasflow/canvas-engine';
import { carriedCells, cellsOf, cellsText, parseCells, tableFromPage, tablePage } from './cells';
import { clipboardContentFrom } from './clipboard-ops';

let next = 0;
const genId = () => `i${next++}`;

function tableWith(words: readonly (readonly string[])[]): TableShape {
  const columns = tableTracks(words[0]!.length, 150, genId);
  const rows = tableTracks(words.length, 0, genId);
  const cells: Record<string, string> = {};
  words.forEach((row, r) =>
    row.forEach((text, c) => (cells[tableCellKey(rows[r]!.id, columns[c]!.id)] = text)),
  );
  return createTable({ id: 't', x: 0, y: 0, columns, rows, cells });
}

const EXCEL = '<html xmlns:x="urn:schemas-microsoft-com:office:excel"><table></table></html>';
const picture = {};

describe('parseCells', () => {
  it('splits rows and columns, whichever way the lines end', () => {
    expect(parseCells('a\tb\r\nc\t\r\n')).toEqual([
      ['a', 'b'],
      ['c', ''],
    ]);
  });

  it('takes the quotes off a cell with a break, a tab or a quote in it', () => {
    expect(parseCells('"one\ntwo"\t"say ""hi"""\n"a\tb"\tx')).toEqual([
      ['one\ntwo', 'say "hi"'],
      ['a\tb', 'x'],
    ]);
  });

  it('keeps quotes that are only part of the words', () => {
    expect(parseCells('"Hello" she said\t"Hi"\t"open')).toEqual([
      ['"Hello" she said', '"Hi"', '"open'],
    ]);
  });

  it('reads back whatever cells were written', () => {
    const cells = [
      ['plain', '"quoted"', 'two\nlines'],
      ['', 'a\tb', 'say "hi"\nagain'],
      ['"half', '"a ""b"""', '""'],
    ];
    expect(parseCells(cellsText(cells))).toEqual(cells);
  });
});

describe('carriedCells', () => {
  it('is an even grid of tabs, wherever it came from', () => {
    expect(carriedCells({ text: 'a\tb\nc\td\n', html: '', images: [] })).toHaveLength(2);
  });

  it('is not code, a set-in list or plain writing', () => {
    for (const text of ['\tfoo();\n\tbar();', 'a\n\tb\n\tc', 'a line\nand another', ' ']) {
      expect(carriedCells({ text, html: '', images: [] })).toBeNull();
    }
  });

  it('knows a single column by the spreadsheet it came from', () => {
    const text = 'one\ntwo';
    expect(carriedCells({ text, html: EXCEL, images: [picture] })).toEqual([['one'], ['two']]);
    expect(carriedCells({ text, html: '<table></table>', images: [picture] })).toHaveLength(2);
    // A page with a table somewhere in it, copied as writing.
    expect(carriedCells({ text, html: '<p></p><table></table>', images: [] })).toBeNull();
  });
});

describe('a spreadsheet’s copy', () => {
  const read = (text: string, html = EXCEL) =>
    clipboardContentFrom({ text, html, images: [] }, genId);

  it('is cells, and one cell alone is its words', () => {
    expect(read('a\tb')).toEqual({ kind: 'cells', cells: [['a', 'b']] });
    expect(read('"one\ntwo"')).toEqual({ kind: 'text', text: 'one\ntwo' });
  });
});

describe('a table’s copy', () => {
  it('comes back whole from its page, colours and all, as a table of its own', () => {
    const plain = tableWith([
      ['"Size" <b>', 'Owner'],
      ['50% & up', 'ज़ोया'],
    ]);
    const table = withTableCellColor(plain, plain.rows[1]!.id, plain.columns[0]!.id, '#40c057');
    const back = tableFromPage(`<meta charset="utf-8">${tablePage(table)}`, genId)!;
    expect(cellsOf(back)).toEqual(cellsOf(table));
    expect(back.colors).toEqual(table.colors);
    expect(back.id).not.toBe(table.id);
  });

  it('is written as cells a spreadsheet reads, with nothing let out of them', () => {
    expect(tablePage(tableWith([['<img src=x>', 'a\nb']]))).toContain(
      '<td>&lt;img src=x&gt;</td><td>a<br style="mso-data-placement:same-cell">b</td>',
    );
  });

  it('falls back to the cells when the page was cut short', () => {
    const table = tableWith([['a', 'b']]);
    const cut = tablePage(table).slice(0, 60);
    expect(tableFromPage(cut, genId)).toBeNull();
    const text = cellsText(cellsOf(table));
    expect(clipboardContentFrom({ text, html: cut, images: [] }, genId)?.kind).toBe('cells');
  });
});
