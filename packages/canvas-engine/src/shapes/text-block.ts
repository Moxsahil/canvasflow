import type { Rect } from '../math.js';
import { measureTextWidth } from '../utils/text-measure.js';
import { CODE_LANGUAGES, isCodeLanguage, type CodeLanguage } from './code-tokens.js';
import { fontSizeOf, type TextShape } from './shape.js';

/** How a date is written out. */
export const DATE_FORMATS = ['short', 'medium', 'long', 'iso'] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];

/**
 * What a text shape's words are set as, when they are more than words: a
 * quote with a bar beside it, a date on a chip, or a block of code.
 *
 * The words stay the shape's `text` whatever this says — a date's written out
 * in full, code's as typed — so everything that reads text reads these, and
 * an editor that has never heard of them still shows the words.
 */
export type TextBlock =
  | { readonly type: 'quote' }
  /** `day` is the date itself, as YYYY-MM-DD; the shape's words are how it reads. */
  | { readonly type: 'date'; readonly day: string; readonly format: DateFormat }
  | { readonly type: 'code'; readonly language: CodeLanguage; readonly numbers: boolean };

export type BlockShape<T extends TextBlock['type'] = TextBlock['type']> = TextShape & {
  readonly block: Extract<TextBlock, { type: T }>;
};

/**
 * The font code is set in, whatever font the shape says. Served with the
 * editor, so a block is the same width on every screen.
 */
export const CODE_FONT_FAMILY = '"Source Code Pro", monospace';

/** Whether `day` is a real day written YYYY-MM-DD. */
export function isDay(day: unknown): day is string {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(day);
}

/** A block read from outside — the document, the clipboard, a file — or null for none. */
export function readTextBlock(value: unknown): TextBlock | null {
  if (typeof value !== 'object' || value === null) return null;
  const block = value as Record<string, unknown>;
  switch (block.type) {
    case 'quote':
      return { type: 'quote' };
    case 'date':
      if (!isDay(block.day)) return null;
      return {
        type: 'date',
        day: block.day,
        format: DATE_FORMATS.find((format) => format === block.format) ?? 'short',
      };
    case 'code':
      return {
        type: 'code',
        language: isCodeLanguage(block.language) ? block.language : 'text',
        numbers: block.numbers !== false,
      };
    default:
      return null;
  }
}

export function isBlock<T extends TextBlock['type']>(
  shape: { readonly kind: string },
  type: T,
): shape is BlockShape<T> {
  return shape.kind === 'text' && (shape as TextShape).block?.type === type;
}

// Every measure is by the font size, so a block keeps its look however it is scaled.
const QUOTE = { bar: 0.18, inset: 0.9, paddingY: 0.2 };
const DATE = { paddingX: 0.6, paddingY: 0.35, icon: 1, gap: 0.45 };
const CODE = {
  minWidth: 21,
  line: 1.55,
  header: 2.15,
  paddingX: 1.1,
  paddingY: 0.65,
  /** Between the numbers and the code. */
  gutter: 1.3,
  /** The tab's: before its icon, between that and the name, and after. */
  tabPadding: 0.9,
  tabIcon: 1,
  tabGap: 0.5,
  tabName: 0.86,
};

export interface TextBlockLayout {
  readonly box: Rect;
  /** Where the first line of words starts, and how far apart the lines are. */
  readonly textX: number;
  readonly textY: number;
  readonly lineHeight: number;
  readonly fontSize: number;
  readonly fontFamily: string;
  readonly lines: readonly string[];
  /** Code only: the strip along the top with the file's tab in it. */
  readonly header: number;
  readonly tab: { readonly icon: number; readonly name: number; readonly right: number };
  /** Code only: the right-hand edge the line numbers stand against; null without them. */
  readonly numbersRight: number | null;
}

/** Where everything in a block is, before the shape is turned. Blocks are set from their left edge. */
export function textBlockLayout(shape: BlockShape): TextBlockLayout {
  const { block, x, y } = shape;
  const em = fontSizeOf(shape);
  const code = block.type === 'code';
  const fontFamily = code ? CODE_FONT_FAMILY : shape.fontFamily;
  const lines = shape.text.split('\n');
  const font = `${block.type === 'quote' ? 'italic ' : ''}${em}px ${fontFamily}`;
  const across = Math.max(...widestOf(lines).map((line) => measureTextWidth(line, font)));
  const base = { fontSize: em, fontFamily, lines, header: 0, tab: { icon: 0, name: 0, right: 0 } };

  if (block.type === 'quote') {
    const lineHeight = em * 1.2;
    return {
      ...base,
      box: {
        x,
        y,
        width: em * QUOTE.inset + across,
        height: lines.length * lineHeight + em * QUOTE.paddingY * 2,
      },
      textX: x + em * QUOTE.inset,
      textY: y + em * QUOTE.paddingY,
      lineHeight,
      numbersRight: null,
    };
  }
  if (block.type === 'date') {
    const lineHeight = em * 1.2;
    const lead = DATE.paddingX + DATE.icon + DATE.gap;
    return {
      ...base,
      box: {
        x,
        y,
        width: em * (lead + DATE.paddingX) + across,
        height: lines.length * lineHeight + em * DATE.paddingY * 2,
      },
      textX: x + em * lead,
      textY: y + em * DATE.paddingY,
      lineHeight,
      numbersRight: null,
    };
  }

  const lineHeight = em * CODE.line;
  const header = em * CODE.header;
  const digits = block.numbers ? measureTextWidth(String(lines.length), font) : 0;
  const numbersRight = block.numbers ? x + em * CODE.paddingX + digits : null;
  const textX = numbersRight === null ? x + em * CODE.paddingX : numbersRight + em * CODE.gutter;
  const name = x + em * (CODE.tabPadding + CODE.tabIcon + CODE.tabGap);
  const file = CODE_LANGUAGES[block.language].file;
  return {
    ...base,
    box: {
      x,
      y,
      width: Math.max(em * CODE.minWidth, textX - x + across + em * CODE.paddingX),
      height: header + em * CODE.paddingY * 2 + lines.length * lineHeight,
    },
    textX,
    textY: y + header + em * CODE.paddingY,
    lineHeight,
    header,
    tab: {
      icon: x + em * CODE.tabPadding,
      name,
      right:
        name +
        measureTextWidth(file, `${em * CODE.tabName}px ${CODE_FONT_FAMILY}`) +
        em * CODE.tabPadding,
    },
    numbersRight,
  };
}

/** The lines worth measuring: a long paste is not measured line by line. */
function widestOf(lines: readonly string[]): readonly string[] {
  if (lines.length <= 40) return lines;
  return [...lines].sort((a, b) => b.length - a.length).slice(0, 40);
}

export const BLOCK_MEASURES = { quote: QUOTE, date: DATE, code: CODE } as const;
