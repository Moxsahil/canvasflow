import { describe, expect, it } from 'vitest';
import { createFreehand } from '../src/shapes/freehand';
import { drawFreehandInk, freehandInkOutline } from '../src/utils/freehand-ink';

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

  it('ends a stroke being drawn short of the pen, and the finished one at it', () => {
    const pen = points[points.length - 1]!;
    const reach = (outline: readonly (readonly [number, number])[]) =>
      Math.min(...outline.map(([x, y]) => Math.hypot(x - pen[0] - 4, y - pen[1])));
    const finished = [...freehandInkOutline(stroke())];
    const drawing = [...freehandInkOutline(stroke(), false)];
    expect(drawing).not.toEqual(finished);
    // The finished ink's round end goes past the last point; the live one stops short of it.
    expect(reach(finished)).toBeLessThan(reach(drawing));
    expect(freehandInkOutline(stroke())).toEqual(finished);
  });

  it('never takes back ink it has shown, writing quickly', () => {
    // "nmw" at speed: a turn every few samples, nine or so units apart.
    const quick: Array<[number, number]> = [];
    for (let t = 0; t <= 1; t += 1 / 60) {
      quick.push([
        20 + t * 210,
        55 - 26 * Math.abs(Math.sin(t * Math.PI * 7)) + 6 * Math.sin(t * 40),
      ]);
    }
    const W = 260;
    const H = 110;
    const inked = (points: Array<[number, number]>, complete: boolean) => {
      const canvas = new OffscreenCanvas(W, H);
      const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
      drawFreehandInk(ctx, stroke({ points, simulatePressure: false }), complete);
      const data = ctx.getImageData(0, 0, W, H).data;
      return (x: number, y: number) => data[(y * W + x) * 4 + 3]! > 128;
    };
    const final = inked(quick, true);
    // Within a pixel of the finished ink counts as the finished ink.
    const nearFinal = (x: number, y: number) => {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < W && yy < H && final(xx, yy)) return true;
        }
      }
      return false;
    };
    let takenBack = 0;
    for (let i = 2; i <= quick.length; i++) {
      const live = inked(quick.slice(0, i), false);
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) if (live(x, y) && !nearFinal(x, y)) takenBack++;
    }
    expect(takenBack).toBe(0);
  });
});
