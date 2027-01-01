import { useLayoutEffect, useRef, useState } from 'react';
import { writeList } from '@canvasflow/canvas-engine';
import { ListField } from './ListField';
import { useListDraft } from './useListDraft';

interface TextEditorProps {
  /** Screen-space position (already converted from world space via camera). */
  position: { x: number; y: number };
  /**
   * Where `position` sits relative to the text: its top-left, or its centre.
   *
   * A caption typed into the middle of something has to stay in the middle as
   * it grows, or what is on screen drifts away from where it will land.
   */
  align?: 'left' | 'center';
  /**
   * The room inside a shape the words are written in, in screen space. Given,
   * the box wraps its lines to this width, aligns them in it by `textAlign`
   * and stands in the middle of it top to bottom — where the shape's words
   * are drawn — and `position` and `align` are not read.
   */
  wrap?: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly textAlign: 'left' | 'center' | 'right';
  };
  /**
   * How far the shape being typed into is turned, and the middle it turns
   * about, in screen space. The box is laid out upright and then turned with
   * it, so the words stand where the shape will draw them.
   */
  turn?: {
    readonly angle: number;
    readonly centre: { readonly x: number; readonly y: number };
  };
  /** Screen-space font size (already scaled by camera zoom). */
  fontSize: number;
  fontFamily: string;
  color: string;
  initialText?: string;
  onCommit: (text: string) => void;
  onCancel: () => void;
  /**
   * Every keystroke, for publishing to collaborators.
   *
   * Separate from `onCommit` because it fires constantly and means something
   * different: this is what is being typed, not what has been decided.
   */
  onChange?: (text: string) => void;
  /**
   * Enter and Tab, when the caller has a use for them beyond finishing: a
   * mind map topic grows a sibling on one and a child on the other. Each is
   * handed what was typed, in place of the commit the key would otherwise be.
   */
  onEnter?: (text: string) => void;
  onTab?: (text: string) => void;
  /** Set in italics, as a quote is. */
  italic?: boolean;
  /** Escape keeps what was typed rather than throwing it away. */
  commitOnEscape?: boolean;
  /**
   * The words can hold a list. How they are aligned says how a list among them
   * is placed about `position`; `wrap` says it for words in a shape.
   */
  lists?: { readonly textAlign: 'left' | 'center' | 'right' };
}

export function TextEditor({
  position,
  align = 'left',
  wrap,
  turn,
  fontSize,
  fontFamily,
  color,
  initialText,
  onCommit,
  onCancel,
  onChange,
  onEnter,
  onTab,
  commitOnEscape = false,
  lists,
  italic = false,
}: TextEditorProps) {
  const [value, setValue] = useState(initialText ?? '');
  const list = useListDraft(initialText ?? '', lists !== undefined);
  const ref = useRef<HTMLTextAreaElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fontSize);
  const [wrappedHeight, setWrappedHeight] = useState(fontSize * 1.2);
  const wrapWidth = wrap?.width;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // The field may sit past the canvas's edge; focusing it mustn't scroll the
    // panel it is drawn in.
    el.focus({ preventScroll: true });
    // Cursor at the end of the existing text, not a select-all or position 0.
    const length = el.value.length;
    el.setSelectionRange(length, length);
  }, []);

  // Auto-grow the textarea to fit its content, measured via a hidden mirror
  // using the same font, so width tracks what's actually being typed.
  useLayoutEffect(() => {
    if (wrapWidth !== undefined) {
      // Wrapped to a fixed width, the mirror measures how tall the lines are.
      setWrappedHeight(Math.max(fontSize * 1.2, measureRef.current?.offsetHeight ?? 0));
      return;
    }
    const measured = measureRef.current?.scrollWidth ?? 0;
    // Small trailing buffer so the caret has room past the last character.
    setWidth(Math.max(fontSize, measured + fontSize * 0.6));
    // The width alone, not the object: the editor hands a new one every render.
  }, [value, fontSize, fontFamily, wrapWidth]);

  // Always commit on blur/Enter — the caller (Editor.tsx) decides what an
  // empty commit means (discard a new box vs. delete an edited shape).
  // Escape is the only path that reverts without committing.
  // Once a key has finished the session, the blur that follows — this box
  // giving way to the next one Enter or Tab opened — is not a second ending.
  const settledRef = useRef(false);
  const settle = (finish: () => void) => {
    if (settledRef.current) return;
    settledRef.current = true;
    finish();
  };
  const commit = () => {
    if (!list.handedOver.current) settle(() => onCommit(value));
  };

  const font = `${italic ? 'italic ' : ''}${fontSize}px ${fontFamily}`;
  const lineCount = value.split('\n').length;
  const centred = align === 'center';
  // Wrapping as the canvas wraps: between words, and inside a word only when
  // it is wider than the line.
  const wrapping = wrap
    ? ({ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } as const)
    : ({ whiteSpace: 'pre' } as const);
  const height = wrap ? wrappedHeight : lineCount * fontSize * 1.2;
  const left = wrap ? wrap.x : centred ? position.x - width / 2 : position.x;
  const top = wrap
    ? wrap.y + Math.max(0, (wrap.height - height) / 2)
    : centred
      ? position.y - height / 2
      : position.y;

  if (list.draft && lists) {
    return (
      <ListField
        initial={list.draft}
        testId="text-list-editor"
        place={{
          left: wrap ? wrap.x : position.x,
          width: wrap?.width,
          textAlign: wrap ? wrap.textAlign : lists.textAlign,
          top: (tall) => (wrap ? wrap.y + Math.max(0, (wrap.height - tall) / 2) : position.y),
          fontSize,
          lineHeight: fontSize * 1.2,
          fontFamily,
          color,
          turn,
        }}
        onChange={(text) => onChange?.(text)}
        onCommit={(text) => settle(() => onCommit(text))}
        enterFinishes
        onKey={(event) => {
          if (event.key !== 'Escape') return false;
          settle(onCancel);
          return true;
        }}
      />
    );
  }

  return (
    <>
      {/* Hidden mirror, used only to measure rendered text width for auto-grow. */}
      <div
        ref={measureRef}
        aria-hidden
        style={{
          position: 'absolute',
          top: -9999,
          left: -9999,
          display: 'inline-block',
          ...wrapping,
          ...(wrap && { width: wrap.width }),
          font,
          lineHeight: 1.2,
        }}
      >
        {/* A trailing line break still takes a line, which a mirror ending in one would not show. */}
        {value.endsWith('\n') ? `${value} ` : value || ' '}
      </div>
      <textarea
        ref={ref}
        value={value}
        // The board's own: a pencil writing beside it is writing into it.
        data-board-field=""
        onChange={(e) => {
          setValue(e.target.value);
          const started = list.typed(e.target);
          onChange?.(started ? writeList(started.items) : e.target.value);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation();
          const started = list.pressed(e);
          if (started) {
            onChange?.(writeList(started.items));
          } else if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (onEnter) settle(() => onEnter(value));
            else commit();
          } else if (e.key === 'Tab' && onTab && !e.shiftKey) {
            e.preventDefault();
            settle(() => onTab(value));
          } else if (e.key === 'Escape') {
            e.preventDefault();
            if (commitOnEscape) commit();
            else settle(onCancel);
          }
        }}
        style={{
          // As the canvas draws it, without the chrome's alternate letterforms.
          fontFeatureSettings: 'normal',
          position: 'absolute',
          left,
          top,
          width: wrap ? wrap.width : width,
          height,
          textAlign: wrap ? wrap.textAlign : align,
          padding: 0,
          margin: 0,
          border: 'none',
          background: 'transparent',
          font,
          color,
          resize: 'none',
          outline: 'none',
          overflow: 'hidden',
          ...wrapping,
          lineHeight: 1.2,
          ...(turn && {
            transform: `rotate(${turn.angle}rad)`,
            transformOrigin: `${turn.centre.x - left}px ${turn.centre.y - top}px`,
          }),
        }}
      />
    </>
  );
}
