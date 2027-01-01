import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useT } from '../i18n';
import { INDENT, newLineIn, shiftedLines } from './block-ops';

interface CodeEditorProps {
  /**
   * Its first line's corner on screen, and the room it has at the board's own
   * size, as the font size and line height are too.
   */
  box: { left: number; top: number; width: number; height: number };
  fontSize: number;
  lineHeight: number;
  fontFamily: string;
  /** The board's zoom. */
  zoom: number;
  /** The block's turn, about a point on screen. */
  turn?: { angle: number; centre: { x: number; y: number } };
  initialText: string;
  onChange: (text: string) => void;
  onCommit: (text: string) => void;
}

/**
 * The words of a code block, open for typing.
 *
 * The board goes on drawing the code, coloured, as it is typed; this lies over
 * it with letters that cannot be seen, and shows the caret and what is
 * selected. So the colours never blink out while typing.
 *
 * Enter and Tab write code, so Escape, Ctrl or Cmd+Enter and a click
 * elsewhere are what finish, and all of them keep what was typed.
 */
export function CodeEditor({
  box,
  fontSize,
  lineHeight,
  fontFamily,
  zoom,
  turn,
  initialText,
  onChange,
  onCommit,
}: CodeEditorProps) {
  const t = useT();
  const [value, setValue] = useState(initialText);
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const field = ref.current;
    if (!field) return;
    field.focus({ preventScroll: true });
    field.setSelectionRange(field.value.length, field.value.length);
  }, []);

  const settled = useRef(false);
  const commit = () => {
    if (settled.current) return;
    settled.current = true;
    // Blank lines left at the end are not code; the indent of the first line is.
    onCommit(value.trimEnd());
  };

  /** Typed for the person, as a step their own undo takes back. */
  const write = (text: string) => {
    if (text === '') document.execCommand('delete');
    else document.execCommand('insertText', false, text);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    event.stopPropagation();
    if (event.nativeEvent.isComposing) return;
    const field = event.currentTarget;
    const { selectionStart: from, selectionEnd: to } = field;
    if (event.key === 'Escape' || (event.key === 'Enter' && (event.ctrlKey || event.metaKey))) {
      event.preventDefault();
      commit();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      write(newLineIn(value, from));
    } else if (event.key === 'Tab' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      if (!event.shiftKey && !value.slice(from, to).includes('\n')) {
        write(INDENT);
        return;
      }
      const moved = shiftedLines(value, from, to, event.shiftKey ? -1 : 1);
      const grew = moved.text.length - (moved.end - moved.start);
      if (grew === 0) return;
      field.setSelectionRange(moved.start, moved.end);
      write(moved.text);
      if (from === to) {
        const caret = Math.max(moved.start, from + grew);
        field.setSelectionRange(caret, caret);
      } else field.setSelectionRange(moved.start, moved.start + moved.text.length);
    }
  };

  const about = turn && { x: turn.centre.x - box.left, y: turn.centre.y - box.top };
  const turned =
    turn && about
      ? `translate(${about.x}px, ${about.y}px) rotate(${turn.angle}rad) translate(${-about.x}px, ${-about.y}px) `
      : '';

  return (
    <textarea
      ref={ref}
      value={value}
      aria-label={t('blocks.code')}
      data-testid="code-editor"
      // The board's own: a pencil writing beside it is writing into it.
      data-board-field=""
      spellCheck={false}
      autoCapitalize="off"
      autoCorrect="off"
      wrap="off"
      className="caret-neutral-950 selection:bg-[#6cb0ff]/30 dark:caret-white"
      onChange={(event) => {
        setValue(event.target.value);
        onChange(event.target.value);
      }}
      onPaste={(event) => {
        // A tab is drawn as wide as each board likes, and spaces are not.
        const text = event.clipboardData.getData('text/plain');
        if (!/[\t\r]/.test(text)) return;
        event.preventDefault();
        write(text.replace(/\r\n?/g, '\n').replace(/\t/g, INDENT));
      }}
      onBlur={commit}
      onKeyDown={onKeyDown}
      style={{
        fontFeatureSettings: 'normal',
        fontVariantLigatures: 'none',
        position: 'absolute',
        ...box,
        padding: 0,
        margin: 0,
        border: 'none',
        outline: 'none',
        resize: 'none',
        overflow: 'hidden',
        background: 'transparent',
        font: `${fontSize}px ${fontFamily}`,
        lineHeight: `${lineHeight}px`,
        whiteSpace: 'pre',
        color: 'transparent',
        // Set at the board's size and scaled up, as the drawn code is. Set at
        // the zoomed size, a browser which rounds letters to whole pixels
        // would leave the caret beside a letter that is not the one drawn.
        transformOrigin: '0 0',
        transform: `${turned}scale(${zoom})`,
      }}
    />
  );
}
