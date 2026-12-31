import type { TableShape } from '../shapes/shape.js';
import { DEFAULT_STROKE_COLOR, strokeColorFor } from '../shapes/style.js';
import {
  isTableHeaderCell,
  tableCellColor,
  tableCellFont,
  tableCellKey,
  tableCellLines,
  tableCellTextX,
  tableLayout,
} from '../shapes/table.js';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** How much of the line colour the header is tinted with. */
const HEADER_TINT = 0.11;
/**
 * How much of its colour a cell is washed with: enough to tell it by, and
 * little enough that the words read on any colour, on either board.
 */
const CELL_WASH = 0.3;

/**
 * The words are the board's ink whatever colour the lines are, so a pale line
 * colour never takes them with it.
 */
function wordInk(darkMode: boolean): string {
  return strokeColorFor(DEFAULT_STROKE_COLOR, darkMode);
}

function outline(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** A box from the table's top-left: its left, top, width and height. */
type Box = readonly [number, number, number, number];

/** A box painted behind the words, in a colour and how much of it. */
interface Wash {
  readonly box: Box;
  readonly color: string;
  readonly alpha: number;
}

/** Everything painted behind the words, back to front: coloured cells, then the header's tint. */
function washesOf(table: TableShape): Wash[] {
  const { columnEdges, rowEdges } = tableLayout(table);
  const washes: Wash[] = [];
  if (table.colors) {
    for (let row = 0; row < table.rows.length; row++) {
      for (let column = 0; column < table.columns.length; column++) {
        const color = tableCellColor(table, row, column);
        if (color === null) continue;
        const left = columnEdges[column]!;
        const top = rowEdges[row]!;
        const box = [left, top, columnEdges[column + 1]! - left, rowEdges[row + 1]! - top] as const;
        washes.push({ box, color, alpha: CELL_WASH });
      }
    }
  }
  for (const box of headerBoxes(table)) {
    washes.push({ box, color: table.strokeColor, alpha: HEADER_TINT });
  }
  return washes;
}

/** The boxes tinted as the header; never overlapping. */
function headerBoxes(table: TableShape): Box[] {
  const { width, height, columnEdges, rowEdges } = tableLayout(table);
  if (table.header === 'none') return [];
  const top = rowEdges[1]!;
  const row = [0, 0, width, top] as const;
  return table.header === 'both' && height > top
    ? [row, [0, top, columnEdges[1]!, height - top]]
    : [row];
}

/**
 * A table's lines, header and words.
 *
 * `editingCell` is the key of the cell whose words are open for typing, which
 * are left to the overlay they are being typed in.
 */
export function drawTableShape(
  ctx: Ctx,
  table: TableShape,
  darkMode: boolean,
  editingCell?: string,
): void {
  const { x, y } = table;
  const layout = tableLayout(table);
  const { width, height, columnEdges, rowEdges } = layout;
  ctx.save();

  const washes = washesOf(table);
  if (washes.length > 0) {
    ctx.save();
    outline(ctx, x, y, width, height, layout.cornerRadius);
    ctx.clip();
    const { globalAlpha } = ctx;
    for (const { box, color, alpha } of washes) {
      const [left, top, w, h] = box;
      ctx.globalAlpha = globalAlpha * alpha;
      ctx.fillStyle = color;
      ctx.fillRect(x + left, y + top, w, h);
    }
    ctx.restore();
  }

  // One path, so lines that cross do not darken where they meet.
  outline(ctx, x, y, width, height, layout.cornerRadius);
  for (const edge of columnEdges.slice(1, -1)) {
    ctx.moveTo(x + edge, y);
    ctx.lineTo(x + edge, y + height);
  }
  for (const edge of rowEdges.slice(1, -1)) {
    ctx.moveTo(x, y + edge);
    ctx.lineTo(x + width, y + edge);
  }
  ctx.strokeStyle = table.strokeColor;
  ctx.lineWidth = layout.lineWidth;
  ctx.stroke();

  ctx.fillStyle = wordInk(darkMode);
  ctx.textAlign = table.textAlign;
  ctx.textBaseline = 'top';
  // Half the leading above each line, as a browser sets a line box, so the
  // words land where they were in the overlay they were typed into.
  const leading = (layout.lineHeight - layout.fontSize) / 2;
  table.rows.forEach((row, r) => {
    table.columns.forEach((column, c) => {
      if (tableCellKey(row.id, column.id) === editingCell) return;
      const lines = tableCellLines(table, r, c);
      if (lines.length === 0) return;
      ctx.font = tableCellFont(table, r, c);
      const top = y + rowEdges[r]! + layout.paddingY + leading;
      const at = tableCellTextX(table, c);
      lines.forEach((line, i) => ctx.fillText(line.text, at, top + i * layout.lineHeight));
    });
  });
  ctx.restore();
}

function num(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const SVG_ANCHOR = { left: 'start', center: 'middle', right: 'end' } as const;

/** A table as SVG, drawn as the canvas draws it. */
export function tableToSvg(table: TableShape, darkMode: boolean): string {
  const { x, y } = table;
  const layout = tableLayout(table);
  const { width, height, columnEdges, rowEdges } = layout;
  const line = escapeXml(table.strokeColor);
  const r = Math.min(layout.cornerRadius, width / 2, height / 2);
  // Rounded where the table's own corners are, without a clip path, whose id
  // would have to be unique across the file.
  const tint = washesOf(table)
    .map(({ box: [left, top, w, h], color, alpha }) => {
      const atLeft = left <= 0;
      const atRight = left + w >= width - 0.01;
      const atTop = top <= 0;
      const atBottom = top + h >= height - 0.01;
      const topLeft = atTop && atLeft ? r : 0;
      const topRight = atTop && atRight ? r : 0;
      const bottomLeft = atBottom && atLeft ? r : 0;
      const bottomRight = atBottom && atRight ? r : 0;
      const x0 = x + left;
      const y0 = y + top;
      const x1 = x0 + w;
      const y1 = y0 + h;
      const arc = (radius: number, tx: number, ty: number) =>
        radius === 0 ? '' : `A${num(radius)} ${num(radius)} 0 0 1 ${num(tx)} ${num(ty)}`;
      return (
        `<path fill="${escapeXml(color)}" fill-opacity="${alpha}" d="M${num(x0 + topLeft)} ${num(y0)}` +
        `H${num(x1 - topRight)}${arc(topRight, x1, y0 + topRight)}` +
        `V${num(y1 - bottomRight)}${arc(bottomRight, x1 - bottomRight, y1)}` +
        `H${num(x0 + bottomLeft)}${arc(bottomLeft, x0, y1 - bottomLeft)}` +
        `V${num(y0 + topLeft)}${arc(topLeft, x0 + topLeft, y0)}Z"/>`
      );
    })
    .join('');

  const rules = [
    ...columnEdges.slice(1, -1).map((edge) => `M${num(x + edge)} ${num(y)}V${num(y + height)}`),
    ...rowEdges.slice(1, -1).map((edge) => `M${num(x)} ${num(y + edge)}H${num(x + width)}`),
  ].join('');
  const pen = `fill="none" stroke="${line}" stroke-width="${num(layout.lineWidth)}"`;
  const frame =
    (rules && `<path ${pen} d="${rules}"/>`) +
    `<rect x="${num(x)}" y="${num(y)}" width="${num(width)}" height="${num(height)}" ` +
    `rx="${num(r)}" ${pen}/>`;

  const leading = (layout.lineHeight - layout.fontSize) / 2;
  let words = '';
  for (let row = 0; row < table.rows.length; row++) {
    for (let column = 0; column < table.columns.length; column++) {
      const weight = isTableHeaderCell(table, row, column) ? ' font-weight="600"' : '';
      const top = y + rowEdges[row]! + layout.paddingY + leading;
      tableCellLines(table, row, column).forEach((text, i) => {
        words +=
          `<text x="${num(tableCellTextX(table, column))}" y="${num(top + i * layout.lineHeight)}" ` +
          `font-family="${escapeXml(table.fontFamily)}" font-size="${num(layout.fontSize)}px"${weight} ` +
          `fill="${escapeXml(wordInk(darkMode))}" text-anchor="${SVG_ANCHOR[table.textAlign]}" ` +
          `dominant-baseline="text-before-edge" style="white-space: pre;">${escapeXml(text.text)}</text>`;
      });
    }
  }
  return tint + frame + words;
}
