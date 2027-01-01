import {
  CODE_FONT_FAMILY,
  createLine,
  createText,
  type DateFormat,
  type LineShape,
  type Shape,
  type TextBlock,
  type TextShape,
} from '@canvasflow/canvas-engine';
import type { TranslationKey } from '../i18n';
import type { ItemStyle } from '../machine/tool-machine.types';

/** What the insert menu can put on the board. */
export const INSERTS = ['code', 'quote', 'divider', 'date'] as const;
export type InsertKind = (typeof INSERTS)[number];

export const INSERT_NAMES: Readonly<Record<InsertKind, TranslationKey>> = {
  code: 'blocks.code',
  quote: 'blocks.quote',
  divider: 'blocks.divider',
  date: 'blocks.date',
};

/** The size code starts at: the smallest the panel offers, as code runs wide. */
const CODE_FONT_SIZE = 16;
/** A divider's length on screen, and the least room to leave beside it. */
const DIVIDER_WIDTH = 420;
const DIVIDER_MARGIN = 48;

const FORMATS: Readonly<Record<Exclude<DateFormat, 'iso'>, Intl.DateTimeFormatOptions>> = {
  short: { weekday: 'short', day: 'numeric', month: 'short' },
  medium: { day: 'numeric', month: 'short', year: 'numeric' },
  long: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
};

/** A day as YYYY-MM-DD, by the clock of whoever is looking. */
export function dayOf(date: Date): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** A day written out in the reader's language. */
export function writtenDay(day: string, format: DateFormat, locale: string): string {
  if (format === 'iso') return day;
  // A day is the same day everywhere, so no time zone may move it.
  return new Intl.DateTimeFormat(locale, { ...FORMATS[format], timeZone: 'UTC' }).format(
    new Date(`${day}T00:00:00Z`),
  );
}

/** A new block with its corner at the origin, for the board to find a place for. */
export function newInsert(
  kind: InsertKind,
  style: ItemStyle,
  {
    id,
    scale,
    zoom,
    screenWidth,
    locale,
    today = new Date(),
  }: {
    id: string;
    scale: number;
    zoom: number;
    screenWidth: number;
    locale: string;
    today?: Date;
  },
): TextShape | LineShape {
  const { strokeColor, opacity, fontFamily, fontSize } = style;
  const base = { id, x: 0, y: 0, strokeColor, opacity, scale };
  if (kind === 'divider') {
    const width = Math.min(DIVIDER_WIDTH, screenWidth - DIVIDER_MARGIN * 2) / zoom;
    return createLine({
      ...base,
      points: [
        [0, 0],
        [width, 0],
      ],
      strokeWidth: style.strokeWidth,
      strokeStyle: style.strokeStyle,
      // Ruled, whatever the shapes round it are drawn like.
      roughness: 0,
    });
  }
  const words = (text: string, block: TextBlock) =>
    createText({ ...base, text, fontFamily, fontSize, block });
  if (kind === 'quote') return words('', { type: 'quote' });
  if (kind === 'date') {
    const day = dayOf(today);
    return words(writtenDay(day, 'short', locale), { type: 'date', day, format: 'short' });
  }
  return createText({
    ...base,
    text: '',
    fontFamily: CODE_FONT_FAMILY,
    fontSize: CODE_FONT_SIZE,
    block: { type: 'code', language: 'javascript', numbers: true },
  });
}

/** A style change less what a block has no use for: code has its own font and colours, and none is aligned. */
export function forBlock(block: TextBlock, patch: Partial<Shape>): Partial<Shape> {
  const kept: Record<string, unknown> = { ...patch };
  delete kept.textAlign;
  if (block.type === 'code') {
    delete kept.fontFamily;
    delete kept.strokeColor;
  }
  return kept as Partial<Shape>;
}

/** The weeks of a month as rows of days, blank before the first and after the last. */
export function monthWeeks(
  year: number,
  month: number,
  /** 1 for Monday to 7 for Sunday. */
  firstDay: number,
): (string | null)[][] {
  const lead = (new Date(year, month, 1).getDay() + 7 - (firstDay % 7)) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: count }, (_, i) => dayOf(new Date(year, month, i + 1))),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

/** A day so many days, or months, from another. A month on from the 31st is the next one's last day. */
export function dayAlong(day: string, days: number, months = 0): string {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  if (months === 0) return dayOf(new Date(year, month - 1, date + days));
  const last = new Date(year, month + months, 0).getDate();
  return dayOf(new Date(year, month - 1 + months, Math.min(date, last)));
}

/** The same day in another month, 0 to 11, and year. The 31st becomes the last day of a shorter month. */
export function dayIn(day: string, year: number, month: number): string {
  const [fromYear, fromMonth] = day.split('-').map(Number) as [number, number];
  return dayAlong(day, 0, (year - fromYear) * 12 + month - (fromMonth - 1));
}

const FIRST_YEAR = 1900;
const LAST_YEAR = 2100;

/** The years a calendar offers, always with the one it is on. */
export function calendarYears(current: number): number[] {
  const first = Math.min(FIRST_YEAR, current);
  const last = Math.max(LAST_YEAR, current);
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

/** Whether `locale` writes the year ahead of the month. */
export function yearFirst(locale: string): boolean {
  const parts = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' })
    .formatToParts(new Date(2027, 0, 1))
    .map((part) => part.type);
  return parts.indexOf('year') < parts.indexOf('month');
}

/** The day weeks start on where `locale` is spoken: 1 for Monday to 7 for Sunday. */
export function firstWeekday(locale: string): number {
  const info = new Intl.Locale(locale) as Intl.Locale & {
    getWeekInfo?: () => { firstDay: number };
    weekInfo?: { firstDay: number };
  };
  return (info.getWeekInfo?.() ?? info.weekInfo)?.firstDay ?? 1;
}

/** One press of Tab in code. */
export const INDENT = '  ';

/** What Enter types at `at`: a new line as far in as this one, or further after an opening. */
export function newLineIn(code: string, at: number): string {
  const line = code.slice(code.lastIndexOf('\n', at - 1) + 1, at);
  const lead = line.slice(0, line.length - line.trimStart().length);
  return `\n${lead}${/[{([:]$/.test(line.trimEnd()) ? INDENT : ''}`;
}

/** The lines from `from` to `to` one step further in, or back out, and what that selects. */
export function shiftedLines(
  code: string,
  from: number,
  to: number,
  by: 1 | -1,
): { readonly start: number; readonly end: number; readonly text: string } {
  const start = code.lastIndexOf('\n', from - 1) + 1;
  const next = code.indexOf('\n', to);
  const end = next === -1 ? code.length : next;
  const text = code
    .slice(start, end)
    .split('\n')
    .map((line) =>
      by === 1 ? (line === '' ? line : INDENT + line) : line.replace(/^( {1,2}|\t)/, ''),
    )
    .join('\n');
  return { start, end, text };
}
