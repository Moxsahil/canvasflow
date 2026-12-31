import {
  isTable,
  sanitizeShape,
  tableCellText,
  type Shape,
  type TableShape,
} from '@canvasflow/canvas-engine';

/**
 * Cells copied to and from a spreadsheet.
 *
 * A spreadsheet's copy is text with a tab between cells and a line for each
 * row, and beside it the same as a web page, and often a picture as well. A
 * table's copy here is made the same way, so it pastes into one as cells.
 */

/** Rows of cells, each one's words. */
export type Cells = readonly (readonly string[])[];

/**
 * Text split into its cells.
 *
 * A cell holding a tab, a line break or a doubled quote arrives in quotes,
 * which are taken off. Any other quotes are the cell's own words and are kept.
 */
export function parseCells(raw: string): string[][] {
  const text = raw.replace(/\r\n?/g, '\n');
  const rows: string[][] = [[]];
  let at = 0;
  for (;;) {
    const quoted = text[at] === '"' ? quotedCell(text, at) : null;
    let end = at;
    if (quoted) end = quoted.end;
    else while (end < text.length && text[end] !== '\t' && text[end] !== '\n') end++;
    rows.at(-1)!.push(quoted ? quoted.words : text.slice(at, end));
    if (end >= text.length) break;
    if (text[end] === '\n') {
      // The break after the last row ends it rather than starting another.
      if (end === text.length - 1) break;
      rows.push([]);
    }
    at = end + 1;
  }
  return rows;
}

/** The quoted cell opening at `start`, or null where the quote is only a word's. */
function quotedCell(text: string, start: number): { words: string; end: number } | null {
  let end = start + 1;
  for (;;) {
    end = text.indexOf('"', end);
    if (end === -1) return null;
    if (text[end + 1] !== '"') break;
    end += 2;
  }
  const after = text[end + 1];
  if (after !== undefined && after !== '\t' && after !== '\n') return null;
  const inside = text.slice(start + 1, end);
  if (!/[\t\n]|""/.test(inside)) return null;
  return { words: inside.replace(/""/g, '"'), end: end + 1 };
}

/** Cells as text a spreadsheet splits into the same cells. */
export function cellsText(cells: Cells): string {
  const written = (words: string) => {
    const plain = !/[\t\n]/.test(words) && parseCells(words)[0]![0] === words;
    return plain ? words : `"${words.replace(/"/g, '""')}"`;
  };
  return cells.map((row) => row.map(written).join('\t')).join('\n');
}

/** What the two big spreadsheets write into the page they copy. */
const SHEET_PAGE = /google-sheets-html-origin|data-sheets-|office:excel|excel\.sheet/i;

/**
 * The cells a paste carried, or null when it carried something else.
 *
 * Known by the page beside the text where a spreadsheet wrote one, which is
 * what tells a single column from a few lines of writing. A picture beside a
 * page with a table in it is a spreadsheet's as well. Failing that, by its
 * tabs: the same number in every row, and not only at the start of the lines,
 * which is code or a list set in.
 */
export function carriedCells(paste: {
  readonly text: string;
  readonly html: string;
  readonly images: readonly unknown[];
}): string[][] | null {
  if (paste.text.trim() === '') return null;
  const cells = parseCells(paste.text);
  const fromSheet =
    SHEET_PAGE.test(paste.html) ||
    paste.html.includes(TABLE_ATTRIBUTE) ||
    (paste.images.length > 0 && /<table/i.test(paste.html));
  if (fromSheet) return cells;
  const across = cells[0]!.length;
  const even = across > 1 && cells.every((row) => row.length === across);
  return even && cells.some((row) => row[0]!.trim() !== '') ? cells : null;
}

// --- a table's own copy ---

/** Holds the whole table on the page copied with it, so a board gets all of it back. */
const TABLE_ATTRIBUTE = 'data-canvasflow-table';

export function cellsOf(table: TableShape): string[][] {
  return table.rows.map((_, row) =>
    table.columns.map((__, column) => tableCellText(table, row, column)),
  );
}

function escapeHtml(words: string): string {
  return words.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** A table as a page: its cells for anything else, and all of it for a board. */
export function tablePage(table: TableShape): string {
  const rows = cellsOf(table).map((row) => {
    const cells = row.map((words) => {
      // Told to stay in the cell, or a spreadsheet starts a row at each break.
      const lines = escapeHtml(words).replace(/\n/g, '<br style="mso-data-placement:same-cell">');
      return `<td>${lines}</td>`;
    });
    return `<tr>${cells.join('')}</tr>`;
  });
  const whole = encodeURIComponent(JSON.stringify(table));
  return `<table ${TABLE_ATTRIBUTE}="${whole}"><tbody>${rows.join('')}</tbody></table>`;
}

/** The table a page copied from a board holds, or null when it holds none. */
export function tableFromPage(html: string, genId: () => string): TableShape | null {
  const opening = `${TABLE_ATTRIBUTE}="`;
  const start = html.indexOf(opening);
  if (start === -1) return null;
  const from = start + opening.length;
  const end = html.indexOf('"', from);
  if (end === -1) return null;
  let shape: Shape | null;
  try {
    shape = sanitizeShape(JSON.parse(decodeURIComponent(html.slice(from, end))), genId);
  } catch {
    // Cut short or rewritten on the way: its cells are still in the text.
    return null;
  }
  return shape && isTable(shape) ? shape : null;
}
