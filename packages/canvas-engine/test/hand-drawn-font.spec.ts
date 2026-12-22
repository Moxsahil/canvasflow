import * as Y from 'yjs';
import { shapeToYMap, yMapToShape } from '../src/document/yjs-shape.js';
import { sanitizeShape } from '../src/sanitize/sanitize-shape.js';
import { createNote, createRectangle, createText } from '../src/shapes/index.js';
import { DEFAULT_FONT_FAMILY, currentFontFamily } from '../src/shapes/text.js';
import type { NoteShape, RectangleShape, TextShape } from '../src/shapes/shape.js';

/** What "Hand-drawn" was stored as before it was Excalifont. */
const FORMER = '"Caveat", "Comic Sans MS", system-ui, sans-serif';

/** Put a Y.Map into a doc, as it would be when read back off the wire. */
function integrate(map: Y.Map<unknown>): Y.Map<unknown> {
  const doc = new Y.Doc();
  doc.getArray<Y.Map<unknown>>('shapes').push([map]);
  return doc.getArray<Y.Map<unknown>>('shapes').get(0);
}

describe('the hand-drawn font', () => {
  it('is Excalifont', () => {
    expect(DEFAULT_FONT_FAMILY.startsWith('"Excalifont"')).toBe(true);
    expect(createText({ id: 't', x: 0, y: 0, text: 'hi' }).fontFamily).toBe(DEFAULT_FONT_FAMILY);
  });

  it('is what the former hand-drawn font reads as, and no other font is changed', () => {
    expect(currentFontFamily(FORMER)).toBe(DEFAULT_FONT_FAMILY);
    const normal = 'Helvetica, Arial, system-ui, sans-serif';
    expect(currentFontFamily(normal)).toBe(normal);
    expect(currentFontFamily('"Kalam", cursive')).toBe('"Kalam", cursive');
  });

  it('is how words stored in the former font are read off the board', () => {
    const text = createText({ id: 't', x: 0, y: 0, text: 'old', fontFamily: FORMER });
    expect((yMapToShape(integrate(shapeToYMap(text))) as TextShape).fontFamily).toBe(
      DEFAULT_FONT_FAMILY,
    );

    const note = createNote({ id: 'n', x: 0, y: 0, text: 'old', fontFamily: FORMER });
    expect((yMapToShape(integrate(shapeToYMap(note))) as NoteShape).fontFamily).toBe(
      DEFAULT_FONT_FAMILY,
    );

    const box = {
      ...createRectangle({ id: 'r', x: 0, y: 0, width: 100, height: 60 }),
      label: 'old',
      fontFamily: FORMER,
    };
    expect((yMapToShape(integrate(shapeToYMap(box))) as RectangleShape).fontFamily).toBe(
      DEFAULT_FONT_FAMILY,
    );
  });

  it('is how a pasted, opened or library shape in the former font comes in', () => {
    const shape = sanitizeShape(
      { kind: 'text', id: 't', x: 0, y: 0, text: 'old', fontSize: 20, fontFamily: FORMER },
      () => 'new',
    ) as TextShape;
    expect(shape.fontFamily).toBe(DEFAULT_FONT_FAMILY);
  });
});
