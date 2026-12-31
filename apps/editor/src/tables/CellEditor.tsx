import { useLayoutEffect, useRef } from 'react';
import {
  strokeColorFor,
  tableCellLines,
  tableLayout,
  DEFAULT_STROKE_COLOR,
  isTableHeaderCell,
  type TableShape,
} from '@canvasflow/canvas-engine';
import type { Camera } from '../machine/tool-machine.types';

interface CellEditorProps {
  /** The table as it is drawn, holding what is being typed. */
  table: TableShape;
  row: number;
  column: number;
  camera: Camera;
  darkMode: boolean;
  text: string;
  label: string;
  onChange: (text: string) => void;
  onCommit: () => void;
  onCarryOn: (to: 'next' | 'previous' | 'below') => void;
}

/**
 * A table cell's words, open for typing in place: laid exactly over where the
 * table draws them, wrapped as it wraps them, with the row growing underneath
 * as they need it.
 *
 * Tab and Enter keep the words and go on to another cell, as in a sheet;
 * Shift+Enter starts a new line. Escape and clicking away keep them too.
 */
export function CellEditor({
  table,
  row,
  column,
  camera,
  darkMode,
  text,
  label,
  onChange,
  onCommit,
  onCarryOn,
}: CellEditorProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const field = ref.current;
    if (!field) return;
    // The cell may sit past the canvas's edge; focusing it mustn't scroll the
    // panel it is drawn in.
    field.focus({ preventScroll: true });
    field.setSelectionRange(field.value.length, field.value.length);
  }, []);

  const layout = tableLayout(table);
  const { zoom } = camera;
  const left = table.x + layout.columnEdges[column]! + layout.paddingX;
  const right = table.x + layout.columnEdges[column + 1]! - layout.paddingX;
  const top = table.y + layout.rowEdges[row]! + layout.paddingY;
  const lines = Math.max(1, tableCellLines(table, row, column).length);

  return (
    <textarea
      ref={ref}
      value={text}
      aria-label={label}
      data-testid="cell-editor"
      data-cell-editor=""
      // The board's own: a pencil writing beside it is writing into it.
      data-board-field=""
      onChange={(event) => onChange(event.target.value)}
      onBlur={onCommit}
      onKeyDown={(event) => {
        event.stopPropagation();
        // Enter that settles a word being composed is the keyboard's own.
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          onCommit();
        } else if (event.key === 'Tab' && !event.ctrlKey && !event.metaKey) {
          event.preventDefault();
          onCarryOn(event.shiftKey ? 'previous' : 'next');
        } else if (event.key === 'Enter' && !event.shiftKey) {
          event.preventDefault();
          onCarryOn('below');
        }
      }}
      className="absolute z-(--zIndex-wysiwyg) m-0 resize-none overflow-hidden border-none bg-transparent p-0 outline-none"
      style={{
        // As the canvas draws it, without the chrome's alternate letterforms.
        fontFeatureSettings: 'normal',
        left: (left - camera.x) * zoom,
        top: (top - camera.y) * zoom,
        width: Math.max(1, right - left) * zoom,
        height: lines * layout.lineHeight * zoom,
        textAlign: table.textAlign,
        fontFamily: table.fontFamily,
        fontSize: layout.fontSize * zoom,
        fontWeight: isTableHeaderCell(table, row, column) ? 600 : 400,
        lineHeight: `${layout.lineHeight * zoom}px`,
        color: strokeColorFor(DEFAULT_STROKE_COLOR, darkMode),
        whiteSpace: 'pre-wrap',
        overflowWrap: 'break-word',
      }}
    />
  );
}
