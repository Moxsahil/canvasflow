import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { listLayout, parseList, writeList, type ListItem } from '@canvasflow/canvas-engine';
import { useT } from '../i18n';
import {
  copiedWords,
  listKeyFor,
  withIndent,
  withKind,
  withNewLine,
  withoutMarker,
  withStarter,
  withTick,
  withTyped,
  wordsToKeep,
  type Caret,
  type ListDraft,
} from './list-editing';
import './ListField.css';

export interface ListFieldPlace {
  /** The room the words have: its left edge, and how wide lines may run before they wrap. */
  readonly left: number;
  readonly width?: number;
  readonly textAlign: 'left' | 'center' | 'right';
  /** Where the top goes, given how tall the words have come out. */
  readonly top: (height: number) => number;
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly fontFamily: string;
  readonly color: string;
  /** Turned with the shape the words are in, about a point on screen. */
  readonly turn?: {
    readonly angle: number;
    readonly centre: { readonly x: number; readonly y: number };
  };
}

interface ListFieldProps {
  initial: ListDraft;
  place: ListFieldPlace;
  onChange: (text: string) => void;
  /** Typing has ended by a click elsewhere, or by Enter where Enter finishes. */
  onCommit: (text: string) => void;
  /** Enter on a line in no list, or on an empty last item, finishes. Shift+Enter still adds a line. */
  enterFinishes: boolean;
  /** Keys the list has no use for: returns whether it was used. */
  onKey: (event: KeyboardEvent, text: string) => boolean;
  testId?: string;
}

/** How long a pause starts a new step to undo. */
const UNDO_PAUSE_MS = 1000;

/**
 * Words with a list in them, open for typing in place.
 *
 * A text area cannot set a wrapped line in under the words of its item, nor
 * draw a box to tick, so a list is typed into lines of its own here, laid out
 * as the board draws them. Every change goes through `list-editing` and is
 * then shown, except while an input method is composing: that is the browser's
 * to do, and is read back off the page.
 */
export function ListField({
  initial,
  place,
  onChange,
  onCommit,
  enterFinishes,
  onKey,
  testId,
}: ListFieldProps) {
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState(initial.items);
  const [height, setHeight] = useState(place.lineHeight);
  // Ahead of the render, for a key pressed before it.
  const itemsRef = useRef(initial.items);
  /** Where the caret goes once the lines are on the page; null leaves it be. */
  const pendingCaret = useRef<{ from: Caret; to: Caret } | null>(initial);

  const text = useMemo(() => writeList(items), [items]);
  const labels = useMemo(() => parseList(text), [text]);
  const { fontSize, fontFamily, width } = place;
  const layout = useMemo(
    () => listLayout(text, { fontSize, fontFamily, maxWidth: width }),
    [text, fontSize, fontFamily, width],
  );

  // --- undo ---
  const history = useRef<{ past: ListDraft[]; future: ListDraft[]; last: string; at: number }>({
    past: [],
    future: [],
    last: '',
    at: 0,
  });

  const selection = (): ListDraft => {
    const field = root.current!;
    const picked = window.getSelection();
    const end = itemsRef.current.length - 1;
    const fallback = { line: end, column: itemsRef.current[end]!.text.length };
    if (!picked || picked.rangeCount === 0 || !field.contains(picked.anchorNode)) {
      return { items: itemsRef.current, from: fallback, to: fallback };
    }
    const range = picked.getRangeAt(0);
    return {
      items: itemsRef.current,
      from: caretOf(field, range.startContainer, range.startOffset),
      to: caretOf(field, range.endContainer, range.endOffset),
    };
  };

  const show = (next: ListDraft) => {
    itemsRef.current = next.items;
    pendingCaret.current = { from: next.from, to: next.to };
    setItems(next.items);
    onChange(writeList(next.items));
  };

  /** `kind` runs like changes together, so a word typed is one step to undo. */
  const apply = (before: ListDraft, next: ListDraft | null, kind = '') => {
    if (!next) return;
    const { current: steps } = history;
    const now = performance.now();
    if (kind === '' || kind !== steps.last || now - steps.at > UNDO_PAUSE_MS) {
      steps.past.push(before);
    }
    steps.future = [];
    steps.last = kind;
    steps.at = now;
    show(next);
  };

  const step = (back: boolean) => {
    const { current: steps } = history;
    const next = (back ? steps.past : steps.future).pop();
    if (!next) return;
    (back ? steps.future : steps.past).push(selection());
    steps.last = '';
    show(next);
  };

  // --- ending ---
  // The key that ends typing is followed by the blur of the field going away,
  // which is not a second ending.
  const settled = useRef(false);
  const commit = () => {
    if (settled.current) return;
    settled.current = true;
    onCommit(wordsToKeep(itemsRef.current));
  };

  const enter = (finishes: boolean) => {
    const at = selection();
    const item = at.items[at.from.line]!;
    const lastAndEmpty =
      item.kind !== null && item.text === '' && at.from.line === at.items.length - 1;
    if (finishes && (item.kind === null || lastAndEmpty)) commit();
    else apply(at, withNewLine(at));
  };

  const typeWords = (at: ListDraft, words: string) => {
    const next = withTyped(at, words);
    apply(at, next, /\s/.test(words) ? '' : 'type');
    const started = words === ' ' ? withStarter(next) : null;
    if (started) apply(next, started);
  };

  const beforeInput = (event: InputEvent) => {
    if (event.isComposing || !event.cancelable) return;
    const type = event.inputType;
    if (type === 'historyUndo' || type === 'historyRedo') {
      event.preventDefault();
      step(type === 'historyUndo');
      return;
    }
    event.preventDefault();
    if (type === 'insertParagraph') return enter(enterFinishes);
    if (type === 'insertLineBreak') return enter(false);

    // What the browser says it would change, which for a word or a line
    // deleted, or a spelling put right, is more than what is selected.
    const [target] = event.getTargetRanges();
    const field = root.current!;
    const here = selection();
    const at = target
      ? {
          items: here.items,
          from: caretOf(field, target.startContainer, target.startOffset),
          to: caretOf(field, target.endContainer, target.endOffset),
        }
      : here;
    if (type.startsWith('insert')) {
      const words = event.data ?? event.dataTransfer?.getData('text/plain') ?? '';
      if (words !== '') typeWords(at, words);
    } else if (type.startsWith('delete')) {
      const alone = here.from.line === here.to.line && here.from.column === here.to.column;
      if (
        alone &&
        type.endsWith('Backward') &&
        here.from.column === 0 &&
        here.items[here.from.line]!.kind !== null
      ) {
        apply(here, withoutMarker(here));
      } else if (at.from.line !== at.to.line || at.from.column !== at.to.column) {
        apply(here, withTyped(at, ''), 'delete');
      }
    }
  };

  /** After the browser changed the page itself: read the words back off it. */
  const readBack = (composing: boolean) => {
    const field = root.current!;
    const caret = selection();
    const was = itemsRef.current;
    const lines = [...field.childNodes];
    const next = lines.map(
      (node, i): ListItem => ({
        ...(was[i] ?? { kind: null, depth: 0, checked: false }),
        text: (node.textContent ?? '').replace(/\n/g, ''),
      }),
    );
    if (next.length === 0) next.push({ kind: null, depth: 0, checked: false, text: '' });
    itemsRef.current = next;
    if (composing) {
      pendingCaret.current = null;
      setItems(next);
      onChange(writeList(next));
      return;
    }
    const read = { items: next, from: caret.from, to: caret.to };
    apply({ ...caret, items: was }, read, 'type');
    const started = withStarter(read);
    if (started) apply(read, started);
  };

  const handlers = useRef({ beforeInput, readBack });
  handlers.current = { beforeInput, readBack };
  useEffect(() => {
    const field = root.current!;
    // React's own is made from other events, and cannot say what will change.
    const before = (event: Event) => handlers.current.beforeInput(event as InputEvent);
    const after = (event: Event) => handlers.current.readBack((event as InputEvent).isComposing);
    const composed = () => handlers.current.readBack(false);
    field.addEventListener('beforeinput', before);
    field.addEventListener('input', after);
    field.addEventListener('compositionend', composed);
    return () => {
      field.removeEventListener('beforeinput', before);
      field.removeEventListener('input', after);
      field.removeEventListener('compositionend', composed);
    };
  }, []);

  // --- showing ---
  // The lines are put on the page here rather than by React, which would
  // rebuild them under an input method in the middle of a word.
  useLayoutEffect(() => {
    const field = root.current!;
    while (field.childNodes.length > items.length) field.lastChild!.remove();
    items.forEach((item, i) => {
      let line = field.childNodes[i];
      if (!(line instanceof HTMLDivElement)) {
        const made = document.createElement('div');
        if (line) line.replaceWith(made);
        else field.append(made);
        line = made;
      }
      showLine(line as HTMLDivElement, item, labels[i]?.label ?? '', layout, i);
    });
    const caret = pendingCaret.current;
    pendingCaret.current = null;
    if (caret) {
      // It may sit past the canvas's edge; focusing it mustn't scroll the
      // panel it is drawn in.
      field.focus({ preventScroll: true });
      const from = pointOf(field, caret.from);
      const to = pointOf(field, caret.to);
      window.getSelection()?.setBaseAndExtent(from.node, from.offset, to.node, to.offset);
    }
    setHeight(Math.max(place.lineHeight, field.offsetHeight));
  }, [items, labels, layout, place.lineHeight, width]);

  const { textAlign } = place;
  const across = layout?.width ?? 0;
  // Room past the last letter, for the caret and the letter after it.
  const spare = fontSize * 0.6;
  let left = place.left;
  let box: CSSProperties;
  if (layout) {
    // A list is set from one left edge, and the alignment places the whole.
    const room = width ?? 0;
    const share = textAlign === 'left' ? 0 : textAlign === 'right' ? 1 : 0.5;
    left += (room - across) * share;
    box = width === undefined ? { width: across + spare } : { width: width + 1 };
  } else {
    box = width === undefined ? { minWidth: spare } : { width, textAlign };
  }
  const top = place.top(height);

  const onKeyDown = (event: KeyboardEvent) => {
    event.stopPropagation();
    if (event.nativeEvent.isComposing) return;
    const mod = event.ctrlKey || event.metaKey;
    const kind = listKeyFor(event);
    if (kind) {
      event.preventDefault();
      const at = selection();
      apply(at, withKind(at, kind));
      return;
    }
    const key = event.key.toLowerCase();
    if (mod && !event.altKey && (key === 'z' || key === 'y')) {
      event.preventDefault();
      step(key === 'z' && !event.shiftKey);
      return;
    }
    if (event.key === 'Tab' && !mod && !event.altKey) {
      const at = selection();
      const next = withIndent(at, event.shiftKey ? -1 : 1);
      if (next) {
        event.preventDefault();
        apply(at, next);
        return;
      }
    }
    if (onKey(event, wordsToKeep(itemsRef.current))) {
      event.preventDefault();
      settled.current = true;
    } else if (event.key === 'Tab') {
      event.preventDefault();
    }
  };

  return (
    <div
      ref={root}
      contentEditable
      role="textbox"
      aria-multiline="true"
      aria-label={t('lists.words')}
      spellCheck
      className="cf-list-field"
      data-testid={testId}
      // The board's own: a pencil writing beside it is writing into it.
      data-board-field=""
      onKeyDown={onKeyDown}
      onBlur={commit}
      onCopy={(event) => {
        event.preventDefault();
        event.clipboardData.setData('text/plain', copiedWords(selection()));
      }}
      onCut={(event) => {
        event.preventDefault();
        const at = selection();
        event.clipboardData.setData('text/plain', copiedWords(at));
        apply(at, withTyped(at, ''));
      }}
      onPaste={(event) => {
        event.preventDefault();
        event.stopPropagation();
        const words = event.clipboardData.getData('text/plain');
        const at = selection();
        if (words !== '') apply(at, withTyped(at, words));
      }}
      onPointerDown={(event) => {
        event.stopPropagation();
        const line = boxPressed(event.nativeEvent, itemsRef.current, layout, root.current!);
        if (line === null) return;
        event.preventDefault();
        const at = selection();
        apply(at, withTick(at, line));
      }}
      // Pressing a box ticks it; it does not move the caret there.
      onMouseDown={(event) => {
        if (boxPressed(event.nativeEvent, itemsRef.current, layout, root.current!) !== null) {
          event.preventDefault();
        }
      }}
      style={{
        // As the canvas draws it, without the chrome's alternate letterforms.
        fontFeatureSettings: 'normal',
        position: 'absolute',
        left,
        top,
        ...box,
        font: `${fontSize}px ${fontFamily}`,
        lineHeight: `${place.lineHeight}px`,
        color: place.color,
        whiteSpace: width === undefined ? 'pre' : 'pre-wrap',
        userSelect: 'text',
        ...(place.turn && {
          transform: `rotate(${place.turn.angle}rad)`,
          transformOrigin: `${place.turn.centre.x - left}px ${place.turn.centre.y - top}px`,
        }),
      }}
    />
  );
}

/** One line on the page, made to say what its item says and changed only where it does not. */
function showLine(
  line: HTMLDivElement,
  item: ListItem,
  label: string,
  layout: ReturnType<typeof listLayout>,
  index: number,
): void {
  if (item.text === '') {
    if (line.childNodes.length !== 1 || line.firstChild?.nodeName !== 'BR') {
      line.replaceChildren(document.createElement('br'));
    }
  } else if (line.childNodes.length !== 1 || line.textContent !== item.text) {
    line.textContent = item.text;
  }
  const drawn = layout?.lines.find((it) => it.item === index);
  line.style.paddingLeft = `${drawn?.x ?? 0}px`;
  line.style.setProperty('--marker-x', `${drawn?.marker?.x ?? 0}px`);
  const say = (name: string, value: string | null) =>
    value === null ? line.removeAttribute(name) : line.setAttribute(name, value);
  say('data-kind', item.kind);
  say('data-label', item.kind === 'number' ? label : null);
  say('data-hollow', item.depth % 2 === 1 ? '' : null);
  say('data-checked', item.checked ? '' : null);
}

/** The line whose checkbox was pressed, or null for a press anywhere else. */
function boxPressed(
  event: MouseEvent,
  items: readonly ListItem[],
  layout: ReturnType<typeof listLayout>,
  field: HTMLElement,
): number | null {
  if (event.button !== 0 || !(event.target instanceof HTMLElement)) return null;
  const index = [...field.children].indexOf(event.target);
  if (items[index]?.kind !== 'check') return null;
  const drawn = layout?.lines.find((line) => line.item === index);
  if (!drawn?.marker) return null;
  // Measured inside the line, so it holds however the shape is turned.
  return event.offsetX >= drawn.marker.x && event.offsetX < drawn.x ? index : null;
}

/** A place on the page as a line and how far into its words. */
function caretOf(field: HTMLElement, node: Node, offset: number): Caret {
  const lines = [...field.childNodes];
  if (node === field) {
    const line = Math.min(offset, lines.length - 1);
    const past = offset >= lines.length;
    return { line: Math.max(0, line), column: past ? (lines[line]?.textContent?.length ?? 0) : 0 };
  }
  const line = lines.findIndex((it) => it.contains(node));
  if (line === -1) return { line: 0, column: 0 };
  const before = document.createRange();
  before.selectNodeContents(lines[line]!);
  before.setEnd(node, offset);
  return { line, column: before.toString().length };
}

/** The other way: where on the page a line and a column are. */
function pointOf(field: HTMLElement, { line, column }: Caret): { node: Node; offset: number } {
  const at = field.childNodes[line] ?? field;
  const words = at.firstChild;
  return words?.nodeType === Node.TEXT_NODE
    ? { node: words, offset: Math.min(column, words.textContent!.length) }
    : { node: at, offset: 0 };
}
