import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createFrame,
  createRectangle,
  isArrow,
  isFrame,
  sanitizeShape,
  shapeBounds,
  slideEntrances,
  slidesInOrder,
  type FrameShape,
  type Shape,
} from '@canvasflow/canvas-engine';
import { withFreshIds } from '../clipboard/paste-placement';
import { placeTemplate, SLIDE_GAP, SLIDE_SIZE } from './slide-placement';
import { SLIDE_LAYOUTS } from './slide-layouts';
import { SLIDE_TEMPLATES } from './templates';

// There is no canvas here to measure words with, so they are taken as a little
// wider than the hand-drawn font sets them.
beforeAll(() => {
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      getContext() {
        return {
          font: '',
          measureText(text: string) {
            return { width: text.length * parseFloat(this.font) * 0.62 };
          },
        };
      }
    },
  );
});
afterAll(() => vi.unstubAllGlobals());

const CENTRE = { x: 0, y: 0 };
const counter = () => {
  let n = 0;
  return () => `new-${(n += 1)}`;
};

/** Every shape well inside its own slide, `margin` from the edge, and under an id of its own. */
function expectInside(shapes: readonly Shape[], margin = 40) {
  expect(new Set(shapes.map(({ id }) => id)).size).toBe(shapes.length);
  const byId = new Map(shapes.filter(isFrame).map((frame) => [frame.id, frame]));
  for (const shape of shapes) {
    if (isFrame(shape)) continue;
    const frame = byId.get(shape.frameId ?? '')!;
    const box = shapeBounds(shape);
    expect(box.x, shape.id).toBeGreaterThanOrEqual(frame.x + margin);
    expect(box.y, shape.id).toBeGreaterThanOrEqual(frame.y + margin);
    expect(box.x + box.width, shape.id).toBeLessThanOrEqual(frame.x + frame.width - margin);
    expect(box.y + box.height, shape.id).toBeLessThanOrEqual(frame.y + frame.height - margin);
  }
}

describe.each(SLIDE_TEMPLATES.map((template) => [template.id, template] as const))(
  'the %s template',
  (_id, template) => {
    const shapes = template.shapes();
    const frames = slidesInOrder(shapes);

    it('is a row of named slides with speaker notes', () => {
      expect(frames.length).toBeGreaterThanOrEqual(5);
      frames.forEach((frame, i) => {
        expect(frame).toMatchObject({ ...SLIDE_SIZE, y: 0 });
        expect(frame.x).toBe(i * (SLIDE_SIZE.width + SLIDE_GAP));
        expect(frame.name).not.toBe('');
        expect(frame.notes).toBeTruthy();
      });
    });

    it('keeps everything inside the slide it stands in, under its own id', () => {
      expectInside(shapes);
    });

    it('is made of shapes a board keeps as they are', () => {
      for (const shape of shapes) {
        expect(
          sanitizeShape(shape, () => 'x'),
          shape.id,
        ).toMatchObject({ kind: shape.kind });
      }
    });

    it('numbers what comes in on each slide 1, 2, 3', () => {
      for (const frame of frames) {
        const steps = slideEntrances(frame.id, shapes);
        for (const { appear, rank } of steps) expect(appear.step).toBe(rank);
      }
    });

    it('comes out the same each time', () => {
      expect(template.shapes()).toBe(shapes);
    });
  },
);

describe.each(SLIDE_LAYOUTS.map((layout) => [layout.id, layout] as const))(
  'the %s layout',
  (_id, layout) => {
    it('is one untimed slide of shapes a board keeps, all inside it', () => {
      const shapes = layout.shapes(SLIDE_SIZE);
      const frames = shapes.filter(isFrame);
      expect(frames).toHaveLength(1);
      expect(frames[0]).toMatchObject(SLIDE_SIZE);
      expect(frames[0]!.notes).toBeUndefined();
      expect(slideEntrances(frames[0]!.id, shapes)).toEqual([]);
      expectInside(shapes);
      for (const shape of shapes) {
        expect(sanitizeShape(shape, () => 'x')).toMatchObject({ kind: shape.kind });
      }
    });

    it('fits a slide of another size, in proportion and in the middle', () => {
      const full = layout.shapes(SLIDE_SIZE);
      const half = layout.shapes({ width: 800, height: 450 });
      full.forEach((shape, i) => {
        const [a, b] = [shapeBounds(shape), shapeBounds(half[i]!)];
        expect(b.x).toBeCloseTo(a.x / 2, 0);
        expect(b.y).toBeCloseTo(a.y / 2, 0);
        expect(Math.abs(b.width - a.width / 2), shape.id).toBeLessThan(4);
        expect(Math.abs(b.height - a.height / 2), shape.id).toBeLessThan(4);
      });
      const square = layout.shapes({ width: 1600, height: 1600 });
      expectInside(square);
      expect(shapeBounds(square[1]!).y).toBeCloseTo(shapeBounds(full[1]!).y + 350, 0);
    });
  },
);

describe('placeTemplate', () => {
  const template = SLIDE_TEMPLATES[0]!.shapes();
  const count = template.filter(isFrame).length;
  const order = (shapes: readonly Shape[]) => slidesInOrder(shapes).map(({ name }) => name);

  it('puts the first slide in the middle of the view on an empty board', () => {
    const { shapes, updates } = placeTemplate(template, [], [], CENTRE);
    const [first] = slidesInOrder(shapes);
    expect(first).toMatchObject({ x: -SLIDE_SIZE.width / 2, y: -SLIDE_SIZE.height / 2 });
    expect(order(shapes)).toEqual(order(template));
    expect(updates).toEqual([]);
  });

  it('follows the slides already there, giving unordered ones their keys', () => {
    const mine = createFrame({ id: 'mine', x: 500, y: 300, width: 800, height: 450, name: 'Mine' });
    const { shapes, updates } = placeTemplate(template, [mine], [mine], CENTRE);
    const keyed = { ...mine, slideIndex: updates[0]!.slideIndex } as FrameShape;
    expect(updates.map(({ id }) => id)).toEqual(['mine']);
    expect(order([...shapes, keyed])).toEqual(['Mine', ...order(template)]);
    expect(slidesInOrder(shapes)[0]).toMatchObject({ x: 1300 + SLIDE_GAP, y: 300 });
  });

  it('keeps the whole row clear of a drawing further along it', () => {
    const drawing = createRectangle({ id: 'd', x: 6000, y: 0, width: 200, height: 200 });
    const { shapes } = placeTemplate(template, [], [drawing], CENTRE);
    expect(slidesInOrder(shapes)[0]!.x).toBeGreaterThanOrEqual(6200);
    expect(slidesInOrder(shapes)).toHaveLength(count);
  });

  it('keeps shapes in their slides and arrows on their shapes, under new ids', () => {
    const { shapes } = placeTemplate(withFreshIds(template, counter()), [], [], CENTRE);
    const ids = new Set(shapes.map(({ id }) => id));
    for (const shape of shapes) {
      expect(shape.id).toMatch(/^new-/);
      if (!isFrame(shape)) expect(ids.has(shape.frameId!)).toBe(true);
      if (isArrow(shape)) {
        expect(ids.has(shape.startBinding!.shapeId)).toBe(true);
        expect(ids.has(shape.endBinding!.shapeId)).toBe(true);
      }
    }
  });
});
