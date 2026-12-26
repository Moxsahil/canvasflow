'use client';

import { useLayoutEffect, useRef } from 'react';
import {
  isNote,
  isText,
  isTextContainer,
  noteLayout,
  rectCentre,
  rotatePoint,
  shapeAngle,
  shapeBox,
  shapeTextArea,
  shapeTextColor,
  shapeTextFont,
  strokeColorFor,
  textBoundsEstimate,
  wrapText,
  type Camera,
  type NoteShape,
  type Shape,
  type TextContainerShape,
  type TextShape,
} from '@canvasflow/canvas-engine';

export type WordsShape = TextShape | NoteShape | TextContainerShape;

/** The kinds of shape that can be typed into. */
export function holdsWords(shape: Shape): shape is WordsShape {
  return isText(shape) || isNote(shape) || isTextContainer(shape);
}

export function wordsOf(shape: WordsShape): string {
  return isText(shape) || isNote(shape) ? shape.text : (shape.label ?? '');
}

export function withWords(shape: WordsShape, words: string): WordsShape {
  return isText(shape) || isNote(shape) ? { ...shape, text: words } : { ...shape, label: words };
}

/** Where a shape's words are drawn, in board coordinates, and how. */
function placeOf(shape: WordsShape) {
  if (isNote(shape)) {
    const layout = noteLayout(shape);
    return {
      x: shape.x + (layout.width - layout.textWidth) / 2,
      y: layout.textY,
      width: layout.textWidth,
      height: Math.max(1, layout.lines.length) * layout.lineHeight,
      fontSize: layout.fontSize,
      fontFamily: shape.fontFamily,
      lineHeight: layout.lineHeight,
      align: shape.textAlign,
      color: shape.strokeColor,
    };
  }
  if (isText(shape)) {
    const bounds = textBoundsEstimate(shape);
    const { fontSize, textAlign } = shape;
    const lineHeight = fontSize * 1.2;
    // Room past the last letter for the caret, and for the next one, on
    // whichever side the words grow to.
    const room = fontSize * 2;
    return {
      x: bounds.x - (textAlign === 'left' ? 0 : textAlign === 'right' ? room : room / 2),
      // A field stands its letters in the middle of the line, the board at the
      // top of it.
      y: shape.y - fontSize * 0.125,
      width: bounds.width + room,
      height: Math.max(lineHeight, bounds.height),
      fontSize,
      fontFamily: shape.fontFamily,
      lineHeight,
      align: textAlign,
      color: strokeColorFor(shape.strokeColor, true),
    };
  }
  const area = shapeTextArea(shape);
  const { fontSize, fontFamily, textAlign } = shapeTextFont(shape);
  const lineHeight = fontSize * 1.2;
  const lines = wrapText(wordsOf(shape), `${fontSize}px ${fontFamily}`, area.width);
  const height = Math.max(1, lines.length) * lineHeight;
  return {
    x: area.x,
    y: area.y + (area.height - height) / 2,
    width: area.width,
    height,
    fontSize,
    fontFamily,
    lineHeight,
    align: textAlign,
    color: shape.textColor ?? strokeColorFor(shapeTextColor(shape), true),
  };
}

/**
 * The box words are typed in, laid exactly where the board will draw them.
 * Enter finishes, Shift+Enter starts a new line, Escape keeps what is there,
 * and so does pressing anywhere else.
 */
export function BoardText({
  shape,
  camera,
  onChange,
  onDone,
}: {
  shape: WordsShape;
  camera: Camera;
  onChange: (words: string) => void;
  onDone: () => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const place = placeOf(shape);
  // A turned shape's words are typed at the angle they are drawn at.
  const angle = shapeAngle(shape);
  const corner = rotatePoint(place, rectCentre(shapeBox(shape)), angle);

  useLayoutEffect(() => {
    const element = field.current;
    if (!element) return;
    // The page must not jump to the field.
    element.focus({ preventScroll: true });
    element.setSelectionRange(element.value.length, element.value.length);
  }, []);

  return (
    <textarea
      ref={field}
      aria-label="Text"
      value={wordsOf(shape)}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onDone}
      onKeyDown={(event) => {
        event.stopPropagation();
        // An Enter that picks a word in an input method is not the end.
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Escape' || (event.key === 'Enter' && !event.shiftKey)) {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
      className="absolute top-0 left-0 resize-none overflow-hidden border-0 bg-transparent p-0 outline-none"
      style={{
        // Laid out at the board's own size and scaled with it: a phone zooms
        // the page in on a field whose font is under 16px, whatever its scale.
        transformOrigin: '0 0',
        transform: `translate(${(corner.x - camera.x) * camera.zoom}px, ${(corner.y - camera.y) * camera.zoom}px) rotate(${angle}rad) scale(${camera.zoom})`,
        width: place.width,
        height: place.height,
        font: `${place.fontSize}px ${place.fontFamily}`,
        lineHeight: `${place.lineHeight}px`,
        fontFeatureSettings: 'normal',
        textAlign: place.align,
        color: place.color,
        whiteSpace: isText(shape) ? 'pre' : 'pre-wrap',
        overflowWrap: isText(shape) ? 'normal' : 'anywhere',
      }}
    />
  );
}
