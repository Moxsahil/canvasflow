import { describe, expect, it } from 'vitest';
import { createFreehand } from '../src/shapes/freehand';
import { freehandInkOutline } from '../src/utils/freehand-ink';

const points: Array<[number, number]> = [
  [0, 0],
  [10, 4],
  [20, 0],
  [30, 4],
  [40, 0],
];

const stroke = (over: Partial<Parameters<typeof createFreehand>[0]> = {}) =>
  createFreehand({ id: 'f1', x: 0, y: 0, points, strokeWidth: 4, seed: 1, ...over });

describe('pencil ink', () => {
  it('surrounds the stroke, no further out than its weight', () => {
    const outline = freehandInkOutline(stroke({ simulatePressure: false }));
    expect(outline.length).toBeGreaterThan(points.length);
    const ys = outline.map(([, y]) => y);
    // A line about 4 wide, laid a little heavier, around points 0 to 4 down.
    // The zigzag is eased a little, so not quite all of it is reached.
    expect(Math.min(...ys)).toBeLessThan(-1.5);
    expect(Math.min(...ys)).toBeGreaterThan(-4);
    expect(Math.max(...ys)).toBeGreaterThan(4.5);
    expect(Math.max(...ys)).toBeLessThan(8);
  });

  it('is worked out once per stroke, however often it is moved', () => {
    const first = freehandInkOutline(stroke());
    expect(freehandInkOutline(stroke({ x: 500, y: -200 }))).toBe(first);
  });

  it('is worked out again for a new width or pressure setting', () => {
    const first = freehandInkOutline(stroke({ simulatePressure: false }));
    expect(freehandInkOutline(stroke({ simulatePressure: false, strokeWidth: 8 }))).not.toBe(first);
    expect(freehandInkOutline(stroke({ simulatePressure: true }))).not.toBe(first);
  });
});
