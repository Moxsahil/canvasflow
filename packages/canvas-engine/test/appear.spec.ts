import * as Y from 'yjs';
import { shapeToYMap, yMapToShape } from '../src/document/yjs-shape.js';
import {
  appearEffectUpdates,
  appearMoveUpdates,
  readAppear,
  shapesOnSlide,
  slideEntrances,
  slideStepCount,
  type AppearUpdate,
} from '../src/frames/appear.js';
import { renderStaticScene } from '../src/renderers/static.js';
import { sanitizeShape } from '../src/sanitize/sanitize-shape.js';
import { createFrame } from '../src/shapes/frame.js';
import { createRectangle } from '../src/shapes/rectangle.js';
import type { Shape, ShapeAppear } from '../src/index.js';

const slide = createFrame({ id: 's', x: 0, y: 0, width: 400, height: 300 });
const inner = {
  ...createFrame({ id: 'inner', x: 200, y: 150, width: 150, height: 100 }),
  frameId: 's',
};

function box(id: string, appear?: ShapeAppear, frameId: string | null = 's'): Shape {
  return {
    ...createRectangle({ id, x: 10, y: 10, width: 20, height: 20 }),
    frameId,
    ...(appear && { appear }),
  };
}

/** The board once the writes have landed. */
function applied(shapes: readonly Shape[], updates: readonly AppearUpdate[]): Shape[] {
  const byId = new Map(updates.map((update) => [update.id, update.appear]));
  return shapes.map((shape) =>
    byId.has(shape.id) ? { ...shape, appear: byId.get(shape.id) } : shape,
  );
}

const order = (shapes: readonly Shape[]) =>
  slideEntrances('s', shapes).map(
    ({ shape, rank, appear }) => `${shape.id}:${rank}:${appear.effect}`,
  );

describe('what is on a slide', () => {
  it('counts shapes in frames inside the slide, but not the slide or shapes elsewhere', () => {
    const shapes = [
      slide,
      inner,
      box('a'),
      box('b', undefined, 'inner'),
      box('c', undefined, null),
    ];
    expect(shapesOnSlide('s', shapes).map((shape) => shape.id)).toEqual(['inner', 'a', 'b']);
  });

  it('orders entrances by step, by rank, whatever the numbers are', () => {
    const shapes = [
      slide,
      box('a', { effect: 'fade', step: 7 }),
      box('b', { effect: 'up', step: 2 }),
      box('c', { effect: 'left', step: 7 }),
    ];
    expect(order(shapes)).toEqual(['b:1:up', 'a:2:fade', 'c:2:left']);
    expect(slideStepCount('s', shapes)).toBe(2);
  });
});

describe('appearEffectUpdates', () => {
  it('puts shapes picked together in one new step after the last', () => {
    const shapes = [slide, box('a', { effect: 'fade', step: 1 }), box('b'), box('c')];
    const next = applied(shapes, appearEffectUpdates('s', shapes, ['b', 'c'], 'right'));
    expect(order(next)).toEqual(['a:1:fade', 'b:2:right', 'c:2:right']);
  });

  it('changes the effect of animated shapes without moving them', () => {
    const shapes = [
      slide,
      box('a', { effect: 'fade', step: 1 }),
      box('b', { effect: 'up', step: 2 }),
    ];
    const updates = appearEffectUpdates('s', shapes, ['a'], 'down');
    expect(updates).toEqual([{ id: 'a', appear: { effect: 'down', step: 1 } }]);
  });

  it('takes an entrance away and closes the gap it leaves', () => {
    const shapes = [
      slide,
      box('a', { effect: 'fade', step: 1 }),
      box('b', { effect: 'up', step: 2 }),
      box('c', { effect: 'up', step: 3 }),
    ];
    const next = applied(shapes, appearEffectUpdates('s', shapes, ['b'], 'none'));
    expect(order(next)).toEqual(['a:1:fade', 'c:2:up']);
    expect(next.find((shape) => shape.id === 'b')?.appear).toBeNull();
  });

  it('leaves alone shapes that are not on the slide', () => {
    const shapes = [slide, box('a', undefined, null)];
    expect(appearEffectUpdates('s', shapes, ['a', 's'], 'fade')).toEqual([]);
  });
});

describe('appearMoveUpdates', () => {
  const shapes = [
    slide,
    box('a', { effect: 'fade', step: 1 }),
    box('b', { effect: 'fade', step: 2 }),
    box('c', { effect: 'fade', step: 2 }),
  ];

  it('moves a shape into the step before or after its own', () => {
    expect(order(applied(shapes, appearMoveUpdates('s', shapes, 'b', -1)))).toEqual([
      'a:1:fade',
      'b:1:fade',
      'c:2:fade',
    ]);
  });

  it('gives a shape sharing the last step a step of its own after it', () => {
    expect(order(applied(shapes, appearMoveUpdates('s', shapes, 'c', 1)))).toEqual([
      'a:1:fade',
      'b:2:fade',
      'c:3:fade',
    ]);
  });

  it('does nothing for a shape alone at either end', () => {
    expect(appearMoveUpdates('s', shapes, 'a', -1)).toEqual([]);
  });
});

describe('the stored entrance', () => {
  it('survives the trip through the document, and reads nothing it could not play', () => {
    const doc = new Y.Doc();
    const list = doc.getArray<Y.Map<unknown>>('shapes');
    list.push([shapeToYMap(box('a', { effect: 'left', step: 3 })), shapeToYMap(box('b'))]);
    expect(yMapToShape(list.get(0))).toMatchObject({ appear: { effect: 'left', step: 3 } });
    expect('appear' in yMapToShape(list.get(1))!).toBe(false);
    expect(readAppear({ effect: 'spin', step: 1 })).toBeNull();
    expect(readAppear({ effect: 'fade', step: 0 })).toBeNull();
    expect(readAppear({ effect: 'fade', step: 1.5 })).toBeNull();
    expect(readAppear(null)).toBeNull();
  });

  it('comes through a file', () => {
    let next = 0;
    const kept = sanitizeShape(box('a', { effect: 'up', step: 2 }), () => `id${next++}`);
    expect(kept).toMatchObject({ appear: { effect: 'up', step: 2 } });
  });
});

describe('drawing a shape on its way in', () => {
  function alphaAt(overrides?: ReadonlyMap<string, { opacity: number; dx: number; dy: number }>) {
    const shape = {
      ...createRectangle({ id: 'r', x: 20, y: 20, width: 60, height: 60 }),
      fillColor: '#000000',
      fillStyle: 'solid' as const,
      roughness: 0 as const,
    };
    const canvas = new OffscreenCanvas(200, 120);
    const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
    renderStaticScene(ctx, canvas, {
      width: 200,
      height: 120,
      shapes: [shape],
      shapeOverrides: overrides,
    });
    const at = (x: number, y: number) => ctx.getImageData(x, y, 1, 1).data[3]!;
    return { inside: at(50, 50), moved: at(150, 50) };
  }

  it('leaves out a shape still to come, fades one coming in, and draws it where it is moving', () => {
    expect(alphaAt().inside).toBeGreaterThan(200);
    expect(alphaAt(new Map([['r', { opacity: 0, dx: 0, dy: 0 }]])).inside).toBe(0);
    const half = alphaAt(new Map([['r', { opacity: 0.5, dx: 0, dy: 0 }]])).inside;
    expect(half).toBeGreaterThan(80);
    expect(half).toBeLessThan(180);
    const moved = alphaAt(new Map([['r', { opacity: 1, dx: 100, dy: 0 }]]));
    expect(moved.inside).toBe(0);
    expect(moved.moved).toBeGreaterThan(200);
  });
});
