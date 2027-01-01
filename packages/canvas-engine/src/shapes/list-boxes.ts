import type { Point } from '../math.js';
import { shapeBox } from './bounds.js';
import { LIST_MARKS, type ListLayout } from './list-text.js';
import { noteLayout } from './note.js';
import { rectCentre, rotatePoint, shapeAngle } from './rotation.js';
import { shapeTextLayout, shapeTextOf } from './shape-text.js';
import {
  isNote,
  isText,
  isTextContainer,
  type NoteShape,
  type Shape,
  type TextContainerShape,
  type TextShape,
} from './shape.js';
import { textListLayout } from './text.js';

/**
 * The shapes whose words can hold a list. A topic's, an arrow's and a cell's
 * cannot, nor can a quote's, a date's or code's, where a dash is only a dash.
 */
export type ListHolder = TextShape | NoteShape | TextContainerShape;

export function canHoldList(shape: Shape): shape is ListHolder {
  if (isText(shape)) return !shape.block;
  return isNote(shape) || isTextContainer(shape);
}

export function listWordsOf(shape: ListHolder): string {
  return isTextContainer(shape) ? shapeTextOf(shape) : shape.text;
}

/** One checkbox on the board. */
export interface ListBox {
  /** The line of the shape's words it is on. */
  readonly line: number;
  readonly checked: boolean;
  /** The words beside it. */
  readonly text: string;
  /** Its middle, where the shape is turned to, and how long its side is. */
  readonly centre: Point;
  readonly size: number;
}

/** Where a shape's list is drawn, whatever kind of shape it is in. */
function placedList(
  shape: ListHolder,
): { list: ListLayout; left: number; top: number; lineHeight: number; fontSize: number } | null {
  if (isText(shape)) return textListLayout(shape);
  if (isNote(shape)) {
    const layout = noteLayout(shape);
    if (!layout.list) return null;
    const { fontSize, lineHeight, textY } = layout;
    return {
      list: layout.list,
      left: layout.listLeft,
      top: textY + (lineHeight - fontSize) / 2,
      lineHeight,
      fontSize,
    };
  }
  const layout = shapeTextLayout(shape);
  if (!layout?.list) return null;
  return {
    list: layout.list,
    left: layout.listLeft,
    top: layout.textTop,
    lineHeight: layout.fontSize * 1.2,
    fontSize: layout.fontSize,
  };
}

/** Every checkbox in a shape's words, where it is drawn. */
export function listBoxes(shape: Shape): ListBox[] {
  if (!canHoldList(shape)) return [];
  const placed = placedList(shape);
  if (!placed) return [];
  const { list, left, top, lineHeight, fontSize } = placed;
  const angle = shapeAngle(shape);
  const middle = angle === 0 ? null : rectCentre(shapeBox(shape));
  return list.lines.flatMap((line, index) => {
    if (line.marker?.kind !== 'check') return [];
    const upright = {
      x: left + line.marker.x + LIST_MARKS.box.x * fontSize,
      y: top + index * lineHeight + LIST_MARKS.middle * fontSize,
    };
    return [
      {
        line: line.item,
        checked: line.marker.checked,
        // The whole of it, over however many lines it wrapped.
        text: list.lines
          .filter((it) => it.item === line.item)
          .map((it) => it.text.trimEnd())
          .join(' '),
        centre: middle ? rotatePoint(upright, middle, angle) : upright,
        size: LIST_MARKS.box.side * fontSize,
      },
    ];
  });
}
