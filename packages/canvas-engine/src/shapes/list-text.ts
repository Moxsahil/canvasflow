import { registerTextLayoutCache } from '../utils/text-measure.js';
import { lineWidth, wrapWords } from '../utils/wrap-words.js';

/**
 * Lists in a shape's words: bulleted, numbered and checked.
 *
 * A list is kept in the words themselves, a marker at the head of each line,
 * rather than beside them. The words stay one plain string, so everything that
 * reads them — search, copying, a client that knows nothing of lists — still
 * can, and no second record can fall out of step with them.
 */

export type ListKind = 'bullet' | 'number' | 'check';

export interface ListItem {
  /** Null for a line that is in no list. */
  readonly kind: ListKind | null;
  /** How far in it is set: 0 is not at all. */
  readonly depth: number;
  /** A ticked box. Only a check item can be. */
  readonly checked: boolean;
  /** The line's words, without its marker. */
  readonly text: string;
}

export interface ParsedListItem extends ListItem {
  /** Where the line's words start in the whole text, past the marker. */
  readonly start: number;
  /** What a numbered item is numbered: `2.`, or `b.` one level in. */
  readonly label: string;
}

/** The furthest in a list goes. */
export const MAX_LIST_DEPTH = 4;

/** One level in, as it is written. */
const INDENT = '    ';
const BULLETS = ['•', '◦'] as const;
const UNTICKED = '☐';
const TICKED = '☑';

const ITEM = /^((?: {4}){0,4})(?:([•◦])|([☐☑])|(\d{1,3}\.|[a-z]{1,2}\.)) (.*)$/;
/** Whether a text could hold a list at all, asked before it is read line by line. */
const MAY_HOLD_LIST = /^ *(?:[•◦☐☑]|1\.|a\.) /m;

/** `1.`, `2.` … and one level in `a.`, `b.` …, turn about. */
function numberLabel(count: number, depth: number): string {
  if (depth % 2 === 0) return `${count}.`;
  let letters = '';
  for (let left = count; left > 0; left = Math.floor((left - 1) / 26)) {
    letters = String.fromCharCode(97 + ((left - 1) % 26)) + letters;
  }
  return `${letters}.`;
}

/** Counts each level's numbers down a list, starting over where a list is broken off. */
class Numbering {
  private counts: number[] = [];

  /** The number the next item gets, were it a numbered one. */
  peek(depth: number): number {
    return (this.counts[depth] ?? 0) + 1;
  }

  pass(kind: ListKind | null, depth: number): void {
    if (kind === null) {
      this.counts = [];
      return;
    }
    const count = kind === 'number' ? this.peek(depth) : 0;
    this.counts.length = Math.min(this.counts.length, depth);
    this.counts[depth] = count;
  }
}

/**
 * The words line by line, each one's marker read off it.
 *
 * A number counts only where it carries on from the one above, or is a first:
 * `3. Results` on its own is a heading somebody wrote, not a list.
 */
export function parseList(text: string): ParsedListItem[] {
  const numbering = new Numbering();
  let at = 0;
  return text.split('\n').map((line) => {
    const lineStart = at;
    at += line.length + 1;
    const found = ITEM.exec(line);
    if (found) {
      const [, indent, bullet, box, number, words] = found;
      const depth = indent!.length / INDENT.length;
      const kind = bullet ? 'bullet' : box ? 'check' : 'number';
      const label = numberLabel(numbering.peek(depth), depth);
      if (kind !== 'number' || number === label) {
        numbering.pass(kind, depth);
        return {
          kind,
          depth,
          checked: box === TICKED,
          text: words!,
          start: lineStart + line.length - words!.length,
          label: kind === 'number' ? label : '',
        };
      }
    }
    numbering.pass(null, 0);
    return { kind: null, depth: 0, checked: false, text: line, start: lineStart, label: '' };
  });
}

/** The lines as one text again, numbered afresh. */
export function writeList(items: readonly ListItem[]): string {
  const numbering = new Numbering();
  return items
    .map(({ kind, depth, checked, text }) => {
      const label = numberLabel(numbering.peek(depth), depth);
      numbering.pass(kind, depth);
      if (kind === null) return text;
      const marker =
        kind === 'number'
          ? label
          : kind === 'check'
            ? checked
              ? TICKED
              : UNTICKED
            : BULLETS[depth % 2];
      return `${INDENT.repeat(depth)}${marker} ${text}`;
    })
    .join('\n');
}

export function hasList(text: string): boolean {
  return MAY_HOLD_LIST.test(text) && parseList(text).some((item) => item.kind !== null);
}

/** The one kind of list all of a text is, `none` where none of it is, or null where it is mixed. */
export function listKindOf(text: string): ListKind | 'none' | null {
  const kinds = new Set(
    parseList(text)
      .filter((item) => item.kind !== null || item.text.trim() !== '')
      .map((item) => item.kind ?? 'none'),
  );
  if (kinds.size === 0) return 'none';
  return kinds.size === 1 ? [...kinds][0]! : null;
}

/** All of a text as one kind of list, or as no list. Blank lines are left as they are. */
export function withListKind(text: string, kind: ListKind | 'none'): string {
  return writeList(
    parseList(text).map((item) => {
      if (kind === 'none') return { ...item, kind: null, depth: 0, checked: false };
      if (item.kind === null && item.text.trim() === '') return item;
      return {
        kind,
        depth: item.depth,
        checked: kind === 'check' && item.checked,
        text: item.kind === null ? item.text.trimStart() : item.text,
      };
    }),
  );
}

/** With the box on one line ticked, or its tick taken off. */
export function withBoxToggled(text: string, line: number): string {
  const items = parseList(text);
  if (items[line]?.kind !== 'check') return text;
  return writeList(
    items.map((item, i) => (i === line ? { ...item, checked: !item.checked } : item)),
  );
}

// --- where it is drawn ---

/** How far in each level is set, and the room a bullet or a box takes, by the font size. */
const DEPTH_INDENT = 1.5;
const MARKER_ROOM = 1.35;

export interface ListMarker {
  readonly kind: ListKind;
  readonly label: string;
  readonly depth: number;
  readonly checked: boolean;
  /** Its left edge, from the list's. */
  readonly x: number;
}

export interface ListLine {
  readonly text: string;
  /** Where it starts in the whole text. */
  readonly start: number;
  /** Where its words start, from the list's left edge. */
  readonly x: number;
  readonly width: number;
  /** Which line of the text it is, or is part of. */
  readonly item: number;
  /** Drawn beside an item's first line only. */
  readonly marker: ListMarker | null;
  /** Its box is ticked, so its words are struck through. */
  readonly done: boolean;
}

export interface ListLayout {
  readonly lines: readonly ListLine[];
  /** The widest line, its marker included. */
  readonly width: number;
  /** A word was wider than the room on its own, and was not broken. */
  readonly overflows: boolean;
}

const layoutCache = new Map<string, ListLayout>();
const LAYOUT_CACHE_LIMIT = 1000;
registerTextLayoutCache(() => layoutCache.clear());

export interface ListLayoutOptions {
  readonly fontSize: number;
  readonly fontFamily: string;
  /** The widest a line may run before it wraps. Absent for words that never do. */
  readonly maxWidth?: number;
  /** Break a word too wide for a line, rather than let it run over. */
  readonly breakWords?: boolean;
}

/**
 * Words with a list in them, line by line as they are drawn: each item's
 * marker, its words beside it, and what wraps set in under the words rather
 * than under the marker. Null for words with no list, which are laid out as
 * they always were.
 *
 * All of it is set from one left edge, whatever the shape's alignment: markers
 * that did not line up would not read as a list. The alignment places the
 * whole of it — see `listLeft`.
 */
export function listLayout(
  text: string,
  { fontSize, fontFamily, maxWidth, breakWords = true }: ListLayoutOptions,
): ListLayout | null {
  if (!MAY_HOLD_LIST.test(text)) return null;
  const font = `${fontSize}px ${fontFamily}`;
  const key = `${font}\u0000${maxWidth ?? ''}\u0000${breakWords ? 1 : 0}\u0000${text}`;
  const cached = layoutCache.get(key);
  if (cached) return cached;

  const items = parseList(text);
  if (items.every((item) => item.kind === null)) return null;
  const widthOf = (words: string) => lineWidth(words, font, fontSize);

  // One column of numbers per level, as wide as its widest, so `9.` and `10.`
  // have their words in line.
  const numberRoom: number[] = [];
  for (const { kind, depth, label } of items) {
    if (kind !== 'number') continue;
    numberRoom[depth] = Math.max(numberRoom[depth] ?? 0, widthOf(`${label} `));
  }

  let overflows = false;
  let width = 0;
  const lines: ListLine[] = [];
  items.forEach((item, index) => {
    const { kind, depth } = item;
    const markerX = depth * DEPTH_INDENT * fontSize;
    const room = kind === 'number' ? numberRoom[depth]! : MARKER_ROOM * fontSize;
    const x = kind === null ? 0 : markerX + room;
    const wrapped =
      maxWidth === undefined
        ? { lines: [{ text: item.text, start: 0 }], overflows: false }
        : wrapWords(item.text, font, fontSize, Math.max(fontSize * 0.5, maxWidth - x), breakWords);
    overflows ||= wrapped.overflows;
    wrapped.lines.forEach((line, i) => {
      // Less the space a wrapped line ends in, which nobody sees.
      const across = widthOf(line.text.trimEnd());
      width = Math.max(width, x + across);
      lines.push({
        text: line.text,
        start: item.start + line.start,
        x,
        width: across,
        item: index,
        marker:
          kind !== null && i === 0
            ? { kind, depth, label: item.label, checked: item.checked, x: markerX }
            : null,
        done: item.checked,
      });
    });
  });

  const layout: ListLayout = { lines, width, overflows };
  if (layoutCache.size >= LAYOUT_CACHE_LIMIT) layoutCache.clear();
  layoutCache.set(key, layout);
  return layout;
}

/** The list's left edge, from the point words of this alignment are drawn from. */
export function listLeft(
  layout: ListLayout,
  textAlign: 'left' | 'center' | 'right',
  anchor: number,
): number {
  return textAlign === 'left'
    ? anchor
    : textAlign === 'right'
      ? anchor - layout.width
      : anchor - layout.width / 2;
}

/**
 * A checkbox and a bullet, by the font size: how far in from the marker's edge
 * and how far below the top of the letters each one's middle is, and its size.
 */
export const LIST_MARKS = {
  middle: 0.5,
  box: { x: 0.5, side: 0.86, radius: 0.22, line: 0.085 },
  bullet: { x: 0.45, radius: 0.15, line: 0.08 },
} as const;
