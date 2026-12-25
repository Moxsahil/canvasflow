import * as Y from 'yjs';
import { shapeToYMap, yMapToShape } from '../src/document/yjs-shape.js';
import {
  newSlideIndex,
  readSlideIndex,
  readSlideNotes,
  SLIDE_NOTES_MAX,
  slideMoveUpdates,
  slidesInOrder,
  type SlideIndexUpdate,
} from '../src/frames/slides.js';
import { sanitizeShape } from '../src/sanitize/sanitize-shape.js';
import { createFrame } from '../src/shapes/frame.js';
import { createRectangle } from '../src/shapes/rectangle.js';
import type { FrameShape, Shape } from '../src/shapes/shape.js';

function frame(id: string, slideIndex?: string, frameId?: string): FrameShape {
  const made = createFrame({ id, x: 0, y: 0, width: 160, height: 90, slideIndex });
  return frameId ? { ...made, frameId } : made;
}

const ids = (shapes: readonly Shape[]) => shapes.map((shape) => shape.id);

/** The slides once the writes have landed, in their new order. */
function applied(slides: readonly FrameShape[], updates: readonly SlideIndexUpdate[]) {
  const byId = new Map(updates.map((update) => [update.id, update.slideIndex]));
  return ids(
    slidesInOrder(
      slides.map((slide) =>
        byId.has(slide.id) ? { ...slide, slideIndex: byId.get(slide.id)! } : slide,
      ),
    ),
  );
}

describe('slidesInOrder', () => {
  it('orders frames by their key, the unordered after them in board order', () => {
    const shapes = [
      frame('c'),
      frame('b', 'a1'),
      createRectangle({ id: 'r', x: 0, y: 0, width: 10, height: 10 }),
      frame('a', 'a0'),
      frame('d'),
    ];
    expect(ids(slidesInOrder(shapes))).toEqual(['a', 'b', 'c', 'd']);
  });

  it('leaves out a frame standing in another frame, but not one whose frame is gone', () => {
    const shapes = [
      frame('outer', 'a0'),
      frame('inner', 'a1', 'outer'),
      frame('orphan', 'a2', 'gone'),
    ];
    expect(ids(slidesInOrder(shapes))).toEqual(['outer', 'orphan']);
  });

  it('puts a copy that shares its key right after the slide it came from', () => {
    const shapes = [frame('a', 'a0'), frame('b', 'a1'), frame('a-copy', 'a0')];
    expect(ids(slidesInOrder(shapes))).toEqual(['a', 'a-copy', 'b']);
  });
});

describe('slideMoveUpdates', () => {
  const keyed = [frame('a', 'a0'), frame('b', 'a1'), frame('c', 'a2')];

  it('rewrites only the moved slide when its neighbours are ordered', () => {
    const updates = slideMoveUpdates(keyed, 'c', 0);
    expect(updates.map((update) => update.id)).toEqual(['c']);
    expect(applied(keyed, updates)).toEqual(['c', 'a', 'b']);
    expect(applied(keyed, slideMoveUpdates(keyed, 'a', 1))).toEqual(['b', 'a', 'c']);
    expect(applied(keyed, slideMoveUpdates(keyed, 'a', 2))).toEqual(['b', 'c', 'a']);
  });

  it('writes nothing for a move to where the slide already is, or for a stranger', () => {
    expect(slideMoveUpdates(keyed, 'b', 1)).toEqual([]);
    expect(slideMoveUpdates(keyed, 'zz', 0)).toEqual([]);
  });

  it('puts every slide in order when a neighbour has no key yet', () => {
    const slides = slidesInOrder([frame('a', 'a0'), frame('b'), frame('c')]);
    const updates = slideMoveUpdates(slides, 'a', 2);
    expect(applied(slides, updates)).toEqual(['b', 'c', 'a']);
    expect(updates.map((update) => update.id).sort()).toEqual(['a', 'b', 'c']);
  });

  it('splits a slide from its copy when they share a key', () => {
    const slides = slidesInOrder([frame('a', 'a0'), frame('b', 'a1'), frame('a-copy', 'a0')]);
    expect(applied(slides, slideMoveUpdates(slides, 'b', 1))).toEqual(['a', 'b', 'a-copy']);
  });
});

describe('newSlideIndex', () => {
  it('goes after the last slide without touching the others', () => {
    const slides = [frame('a', 'a0'), frame('b', 'a1')];
    const next = newSlideIndex(slides);
    expect(next.updates).toEqual([]);
    expect(next.slideIndex > 'a1').toBe(true);
  });

  it('orders any unordered slides first, so the new one is last by key', () => {
    const slides = slidesInOrder([frame('a', 'a0'), frame('b')]);
    const next = newSlideIndex(slides);
    expect(next.updates.map((update) => update.id)).toEqual(['b']);
    const all = [...slides, frame('new', next.slideIndex)];
    expect(applied(all, next.updates)).toEqual(['a', 'b', 'new']);
  });

  it('starts a key for the first slide on an empty board', () => {
    expect(newSlideIndex([]).slideIndex).toBe('a0');
  });
});

describe('the stored key', () => {
  it('survives the trip through the document, and is absent when never set', () => {
    const doc = new Y.Doc();
    const list = doc.getArray<Y.Map<unknown>>('shapes');
    list.push([shapeToYMap(frame('a', 'a0V')), shapeToYMap(frame('b'))]);
    const [a, b] = [yMapToShape(list.get(0)), yMapToShape(list.get(1))];
    expect(a).toMatchObject({ kind: 'frame', slideIndex: 'a0V' });
    expect(b && 'slideIndex' in b).toBe(false);
  });

  it('reads nothing that could not be a key', () => {
    expect(readSlideIndex('a0')).toBe('a0');
    expect(readSlideIndex('')).toBeUndefined();
    expect(readSlideIndex('a 0')).toBeUndefined();
    expect(readSlideIndex(3)).toBeUndefined();
    expect(readSlideIndex('x'.repeat(65))).toBeUndefined();
  });

  it('comes through a file, so a saved deck opens in its order', () => {
    let next = 0;
    const genId = () => `id${next++}`;
    const kept = sanitizeShape({ ...frame('a', 'a1'), name: 'Intro' }, genId);
    expect(kept).toMatchObject({ kind: 'frame', name: 'Intro', slideIndex: 'a1' });
    const dropped = sanitizeShape({ ...frame('b'), slideIndex: '<b>' }, genId);
    expect(dropped && 'slideIndex' in dropped).toBe(false);
  });
});

describe('speaker notes', () => {
  it('survive the trip through the document, and are absent when never written', () => {
    const doc = new Y.Doc();
    const list = doc.getArray<Y.Map<unknown>>('shapes');
    const noted = createFrame({
      id: 'a',
      x: 0,
      y: 0,
      width: 160,
      height: 90,
      notes: 'Say hi.\nThen the plan.',
    });
    list.push([shapeToYMap(noted), shapeToYMap(frame('b'))]);
    const [a, b] = [yMapToShape(list.get(0)), yMapToShape(list.get(1))];
    expect(a).toMatchObject({ kind: 'frame', notes: 'Say hi.\nThen the plan.' });
    expect(b && 'notes' in b).toBe(false);
    expect(list.get(1).has('notes')).toBe(false);
  });

  it('read as none once cleared, as an edit stores them', () => {
    const doc = new Y.Doc();
    const list = doc.getArray<Y.Map<unknown>>('shapes');
    list.push([
      shapeToYMap(createFrame({ id: 'a', x: 0, y: 0, width: 160, height: 90, notes: 'x' })),
    ]);
    list.get(0).set('notes', '');
    const a = yMapToShape(list.get(0));
    expect(a && 'notes' in a).toBe(false);
  });

  it('are text, not blank, and no longer than the limit', () => {
    expect(readSlideNotes('Pause here.')).toBe('Pause here.');
    expect(readSlideNotes('   \n ')).toBeUndefined();
    expect(readSlideNotes(42)).toBeUndefined();
    expect(readSlideNotes({ toString: () => 'sneaky' })).toBeUndefined();
    expect(readSlideNotes('n'.repeat(SLIDE_NOTES_MAX + 5))).toHaveLength(SLIDE_NOTES_MAX);
  });

  it('come through a file with the slide', () => {
    let next = 0;
    const genId = () => `id${next++}`;
    const kept = sanitizeShape({ ...frame('a', 'a1'), notes: 'Open with the demo.' }, genId);
    expect(kept).toMatchObject({ kind: 'frame', notes: 'Open with the demo.' });
    const dropped = sanitizeShape({ ...frame('b'), notes: ['not', 'text'] }, genId);
    expect(dropped && 'notes' in dropped).toBe(false);
  });
});
