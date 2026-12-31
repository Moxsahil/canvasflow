import {
  MAX_LIST_DEPTH,
  parseList,
  writeList,
  type ListItem,
  type ListKind,
} from '@canvasflow/canvas-engine';

/**
 * What typing does to words with a list in them: the rules alone, on the lines
 * and where the caret stands, so they hold whatever field the words are in.
 */

/** A place in the words: a line, and how far into its words, its marker not counted. */
export interface Caret {
  readonly line: number;
  readonly column: number;
}

export interface ListDraft {
  readonly items: readonly ListItem[];
  /** What is selected, in order. The same place twice for a caret alone. */
  readonly from: Caret;
  readonly to: Caret;
}

const PLAIN = { kind: null, depth: 0, checked: false } as const;

function itemsOf(text: string): ListItem[] {
  return parseList(text).map(({ kind, depth, checked, text: words }) => ({
    kind,
    depth,
    checked,
    text: words,
  }));
}

/** The words with the caret at `offset` into them, counting markers as they are written. */
export function draftAt(text: string, offset: number): ListDraft {
  const parsed = parseList(text);
  let line = parsed.length - 1;
  while (line > 0 && parsed[line]!.start > offset && !startsBy(text, parsed[line]!.start, offset)) {
    line--;
  }
  const { start, text: words } = parsed[line]!;
  const caret = { line, column: Math.max(0, Math.min(words.length, offset - start)) };
  return { items: itemsOf(text), from: caret, to: caret };
}

/** Whether `offset` is on the line whose words start at `start`: in its marker, that is. */
function startsBy(text: string, start: number, offset: number): boolean {
  return offset > text.lastIndexOf('\n', start - 1);
}

/** The words to keep: numbered afresh, without the blank lines left at the end. */
export function wordsToKeep(items: readonly ListItem[]): string {
  let count = items.length;
  while (count > 0 && items[count - 1]!.text.trim() === '') count--;
  return writeList(items.slice(0, count));
}

const caretAt = (items: readonly ListItem[], line: number, column: number): ListDraft => ({
  items,
  from: { line, column },
  to: { line, column },
});

/**
 * The selection swapped for `words`. More than one line of them is more than
 * one item, each with its own marker if it came with one and the marker of the
 * line it went into if not.
 */
export function withTyped(draft: ListDraft, words: string): ListDraft {
  const { items, from, to } = draft;
  const first = items[from.line]!;
  const head = first.text.slice(0, from.column);
  const tail = items[to.line]!.text.slice(to.column);
  const typed = words.replace(/\r\n?/g, '\n');
  // One line goes in as it is, or a marker typed by hand would be read as one
  // in the middle of the words.
  const lines: ListItem[] = typed.includes('\n') ? itemsOf(typed) : [{ ...PLAIN, text: typed }];

  const added = lines.map((line, i): ListItem => {
    // Into an empty line, the first keeps what it came with too.
    const own = line.kind !== null && (i > 0 || (first.kind === null && head === ''));
    const like = own ? line : { ...first, checked: i === 0 && first.checked };
    return { ...like, text: line.text };
  });
  added[0] = { ...added[0]!, text: head + added[0]!.text };
  const last = added.length - 1;
  const column = added[last]!.text.length;
  added[last] = { ...added[last]!, text: added[last]!.text + tail };
  return caretAt(
    [...items.slice(0, from.line), ...added, ...items.slice(to.line + 1)],
    from.line + last,
    column,
  );
}

/** A new line where the caret is, in the same list; an item with no words ends the list instead. */
export function withNewLine(draft: ListDraft): ListDraft {
  const { items, from, to } = draft;
  const item = items[from.line]!;
  if (item.kind !== null && item.text === '' && from.line === to.line) return withoutMarker(draft);
  const cut = withTyped(draft, '');
  const { line, column } = cut.from;
  const at = cut.items[line]!;
  const next = [...cut.items];
  // Broken at its very start, the tick goes on with the words.
  const above = column === 0 && at.text !== '' ? { ...at, checked: false } : at;
  next.splice(
    line,
    1,
    { ...above, text: at.text.slice(0, column) },
    { ...at, checked: column === 0 && at.checked, text: at.text.slice(column) },
  );
  return caretAt(next, line + 1, 0);
}

/** Backspace at the start of an item: one level out, or out of the list from the first. */
export function withoutMarker(draft: ListDraft): ListDraft {
  const { line } = draft.from;
  const item = draft.items[line]!;
  const items = [...draft.items];
  items[line] = item.depth > 0 ? { ...item, depth: item.depth - 1 } : { ...PLAIN, text: item.text };
  return { ...draft, items };
}

/** The lines selected, or the one the caret is on. */
function picked({ from, to }: ListDraft, line: number): boolean {
  return line >= from.line && line <= to.line;
}

/** Tab and Shift+Tab. Null where no line selected is in a list, which leaves the key alone. */
export function withIndent(draft: ListDraft, by: 1 | -1): ListDraft | null {
  if (!draft.items.some((item, i) => picked(draft, i) && item.kind !== null)) return null;
  const items = draft.items.map((item, i) => {
    if (!picked(draft, i) || item.kind === null) return item;
    return { ...item, depth: Math.max(0, Math.min(MAX_LIST_DEPTH, item.depth + by)) };
  });
  return { ...draft, items };
}

/** The lines selected made into a kind of list, or taken out of it when all of them are one. */
export function withKind(draft: ListDraft, kind: ListKind): ListDraft {
  const lines = draft.items.filter((_, i) => picked(draft, i));
  const off = lines.every((item) => item.kind === kind);
  const items = draft.items.map((item, i): ListItem => {
    if (!picked(draft, i)) return item;
    return off ? { ...PLAIN, text: item.text } : { ...item, kind, checked: false };
  });
  return { ...draft, items };
}

export function withTick(draft: ListDraft, line: number): ListDraft {
  const items = draft.items.map((item, i) =>
    i === line && item.kind === 'check' ? { ...item, checked: !item.checked } : item,
  );
  return { ...draft, items };
}

/** What starts a list, typed at the head of a line and followed by a space. */
const STARTERS: ReadonlyArray<readonly [RegExp, ListKind]> = [
  [/^ *[-*•] /, 'bullet'],
  [/^ *1[.)] /, 'number'],
  [/^ *\[[ xX]?\] /, 'check'],
];

/**
 * The line the caret has just typed a starter on, as the list it asked for.
 * Null when it has not: the caret must stand right after the space, so words
 * that only happen to begin that way are never changed under someone editing
 * further along them. An item already in a list takes the new kind, where it is.
 */
export function withStarter(draft: ListDraft): ListDraft | null {
  const { line, column } = draft.from;
  const item = draft.items[line]!;
  if (line !== draft.to.line || column !== draft.to.column) return null;
  for (const [starter, kind] of STARTERS) {
    const typed = starter.exec(item.text)?.[0];
    if (typed === undefined || typed.length !== column) continue;
    const items = [...draft.items];
    items[line] = {
      kind,
      depth: item.depth,
      checked: /x/i.test(typed),
      text: item.text.slice(typed.length),
    };
    return caretAt(items, line, 0);
  }
  return null;
}

/** What copying the selection copies: whole lines with their markers, part of one as it is. */
export function copiedWords({ items, from, to }: ListDraft): string {
  if (from.line === to.line) return items[from.line]!.text.slice(from.column, to.column);
  // Numbered as the whole is, then cut down to the lines picked.
  const written = writeList(items).split('\n');
  const parsed = parseList(written.join('\n'));
  return written
    .slice(from.line, to.line + 1)
    .map((line, i) => {
      const at = from.line + i;
      const marker = line.slice(0, line.length - parsed[at]!.text.length);
      const words = items[at]!.text.slice(
        at === from.line ? from.column : 0,
        at === to.line ? to.column : undefined,
      );
      return at === from.line && from.column > 0 ? words : marker + words;
    })
    .join('\n');
}

/** Ctrl or Cmd+Shift+7, 8 and 9, by where the keys are: shifted, they type other characters. */
export function listKeyFor(event: {
  code: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}): ListKind | null {
  if (!event.shiftKey || event.altKey || !(event.ctrlKey || event.metaKey)) return null;
  return event.code === 'Digit8'
    ? 'bullet'
    : event.code === 'Digit7'
      ? 'number'
      : event.code === 'Digit9'
        ? 'check'
        : null;
}
