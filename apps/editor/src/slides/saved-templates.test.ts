import { describe, expect, it } from 'vitest';
import {
  createArrow,
  createFrame,
  createImage,
  createRectangle,
  isArrow,
  isFrame,
  slideEntrances,
  slidesInOrder,
  type ArrowBinding,
  type FrameShape,
  type Shape,
} from '@canvasflow/canvas-engine';
import { readLibraryShapes } from '../library/library-items';
import { placeTemplate, SLIDE_GAP } from './slide-placement';
import { templateFromSlides, tooLargeForTemplate } from './saved-templates';

const frame = (id: string, x: number, y: number, slideIndex: string, extra = {}): FrameShape =>
  ({
    ...createFrame({ id, x, y, width: 800, height: 450, name: id, slideIndex }),
    ...extra,
  }) as FrameShape;
const box = (id: string, x: number, y: number, frameId: string | null, extra = {}): Shape =>
  ({ ...createRectangle({ id, x, y, width: 50, height: 50 }), frameId, ...extra }) as Shape;
const joined = (shapeId: string): ArrowBinding => ({
  shapeId,
  anchor: { x: 0.5, y: 0.5 },
  precise: false,
});

// Shown second-first, one above the other, with a taller one to end on.
const board: Shape[] = [
  frame('two', 1000, 2000, 'a2', { notes: 'Say this' }),
  frame('one', 3000, -500, 'a1'),
  frame('three', 0, 0, 'a3', { height: 900 }),
  box('a', 1100, 2100, 'two', { appear: { effect: 'fade', step: 1 }, locked: true }),
  box('b', 3100, -400, 'one'),
  box('loose', 9000, 9000, null),
  box('unseen', 3200, -400, 'one', { hidden: true }),
  {
    ...createImage({
      id: 'photo',
      x: 3300,
      y: -400,
      width: 10,
      height: 10,
      fileId: 'f',
      mimeType: 'image/png',
      naturalWidth: 10,
      naturalHeight: 10,
    }),
    frameId: 'one',
  } as Shape,
  {
    ...createArrow({
      id: 'across',
      x: 1100,
      y: 2100,
      points: [
        [0, 0],
        [100, 0],
      ],
    }),
    frameId: 'two',
    startBinding: joined('a'),
    endBinding: joined('b'),
  } as Shape,
];

describe('templateFromSlides', () => {
  const { shapes, imagesLeftOut } = templateFromSlides(slidesInOrder(board), board);
  const byId = new Map(shapes.map((shape) => [shape.id, shape]));

  it('lays the slides out in a row, in the order they are shown', () => {
    expect(shapes.filter(isFrame).map(({ id, x, y }) => [id, x, y])).toEqual([
      ['one', 0, 0],
      ['two', 800 + SLIDE_GAP, 0],
      ['three', 2 * (800 + SLIDE_GAP), 0],
    ]);
    expect(byId.get('b')).toMatchObject({ x: 100, y: 100, frameId: 'one' });
    expect(byId.get('a')).toMatchObject({ x: 1000, y: 100, frameId: 'two' });
  });

  it('keeps notes and entrances, and leaves the rest of the board behind', () => {
    expect(byId.get('two')).toMatchObject({ notes: 'Say this' });
    expect(byId.get('a')).toMatchObject({ appear: { effect: 'fade', step: 1 } });
    expect(byId.get('a')).not.toHaveProperty('locked');
    for (const id of ['loose', 'unseen', 'photo']) expect(byId.has(id), id).toBe(false);
    expect(imagesLeftOut).toBe(1);
  });

  it('lets an arrow go at the end that was on another slide', () => {
    const arrow = byId.get('across')!;
    expect(isArrow(arrow) && [arrow.startBinding?.shapeId, arrow.endBinding]).toEqual(['a', null]);
  });

  it('comes back from the gateway ready to place, as it was', () => {
    let n = 0;
    const read = readLibraryShapes(JSON.parse(JSON.stringify(shapes)), () => `n${(n += 1)}`);
    expect(read.skipped).toBe(0);
    // Clear of a drawing beside the tallest slide, which is not the first.
    const drawing = box('d', 1900, 800, null);
    const { shapes: placed } = placeTemplate(read.shapes, [], [drawing], { x: 400, y: 225 });
    const slides = slidesInOrder(placed);
    expect(slides.map(({ name }) => name)).toEqual(['one', 'two', 'three']);
    expect(slides[0]!.x).toBeGreaterThan(1950);
    expect(slides[1]!.notes).toBe('Say this');
    expect(slideEntrances(slides[1]!.id, placed)).toHaveLength(1);
  });
});

describe('tooLargeForTemplate', () => {
  it('says so for a drawing the gateway would refuse', () => {
    expect(tooLargeForTemplate(board)).toBe(false);
    expect(tooLargeForTemplate([box('x', 0, 0, null, { label: 'é'.repeat(800_000) })])).toBe(true);
  });
});
