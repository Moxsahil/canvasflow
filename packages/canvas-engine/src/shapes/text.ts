import { fontSizeOf, type TextShape } from './shape.js';
import type { Rect } from '../math.js';
import { measureTextWidth } from '../utils/text-measure.js';
import { listLayout, listLeft, type ListLayout } from './list-text.js';
import { resolveBaseStyle, type BaseStyleInput } from './style.js';
import { textBlockLayout, type BlockShape, type TextBlock } from './text-block.js';

/** The board's hand-drawn font, which new words are written in unless told otherwise. */
export const DEFAULT_FONT_FAMILY = '"Excalifont", "Comic Sans MS", system-ui, sans-serif';

/**
 * What the hand-drawn font was stored as before it was Excalifont. The font it
 * named was never served, so words set in it were drawn in whatever stood in.
 */
const FORMER_HAND_DRAWN_FONT_FAMILY = '"Caveat", "Comic Sans MS", system-ui, sans-serif';

/**
 * A stored font stack as it is drawn today: the former hand-drawn font reads
 * as the hand-drawn font, and every other stack as itself. Applied where
 * shapes are read, so nothing stored is rewritten until the words are edited.
 */
export function currentFontFamily(stack: string): string {
  return stack === FORMER_HAND_DRAWN_FONT_FAMILY ? DEFAULT_FONT_FAMILY : stack;
}
export const DEFAULT_FONT_SIZE = 20;

export function createText(
  input: BaseStyleInput & {
    id: string;
    x: number;
    y: number;
    text: string;
    fontSize?: number;
    fontFamily?: string;
    textAlign?: 'left' | 'center' | 'right';
    block?: TextBlock;
  },
): TextShape {
  return {
    kind: 'text',
    id: input.id,
    x: input.x,
    y: input.y,
    text: input.text,
    fontSize: input.fontSize ?? DEFAULT_FONT_SIZE,
    fontFamily: input.fontFamily ?? DEFAULT_FONT_FAMILY,
    textAlign: input.textAlign ?? 'left',
    ...resolveBaseStyle(input),
    fillColor: null,
    // Text is sized by fontSize; strokeWidth is carried only for BaseShape.
    strokeWidth: 1,
    ...(input.block && { block: input.block }),
  };
}

/** Where a text's list is drawn, or null for a text with none, as a quote, a date and code are. */
export function textListLayout(s: TextShape): {
  readonly list: ListLayout;
  readonly left: number;
  readonly top: number;
  readonly lineHeight: number;
  readonly fontSize: number;
} | null {
  if (s.block) return null;
  const fontSize = fontSizeOf(s);
  const list = listLayout(s.text, { fontSize, fontFamily: s.fontFamily });
  if (!list) return null;
  return {
    list,
    left: listLeft(list, s.textAlign, s.x),
    top: s.y,
    lineHeight: fontSize * 1.2,
    fontSize,
  };
}

/**
 * Measures actual text bounds via ctx.measureText, using the same font
 * string and line-height formula as the renderer (utils/rough.ts drawText),
 * so selection outlines / resize handles hug the rendered glyphs instead of
 * a per-character guess.
 */
export function textBoundsEstimate(s: TextShape): Rect {
  if (s.block) return textBlockLayout(s as BlockShape).box;

  const placed = textListLayout(s);
  if (placed) {
    const { list, left, lineHeight } = placed;
    return { x: left, y: s.y, width: list.width, height: list.lines.length * lineHeight };
  }

  const fontSize = fontSizeOf(s);
  const font = `${fontSize}px ${s.fontFamily}`;

  const lines = s.text.split('\n');
  let width = 0;
  for (const line of lines) {
    const lineWidth = measureTextWidth(line, font);
    if (lineWidth > width) width = lineWidth;
  }
  const height = lines.length * fontSize * 1.2;

  // The renderer sets ctx.textAlign, so x is the anchor rather than always the
  // left edge. Shift the box to match, or selection outlines and hit-testing
  // would sit beside centred and right-aligned text.
  const x =
    s.textAlign === 'center' ? s.x - width / 2 : s.textAlign === 'right' ? s.x - width : s.x;

  return { x, y: s.y, width, height };
}
