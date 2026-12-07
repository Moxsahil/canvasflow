import { describe, expect, it } from 'vitest';
import { createFreehand } from '../src/shapes/freehand';
import { freehandDotPoints } from '../src/utils/rough';
import { renderStaticScene } from '../src/renderers/static';
import { renderSceneToSvgString } from '../src/renderers/svg-scene';

const stroke = (points: Array<[number, number]>, simulatePressure: boolean, strokeWidth = 8) =>
  createFreehand({
    id: 'f1',
    x: 40,
    y: 40,
    points,
    simulatePressure,
    strokeWidth,
    strokeColor: '#000000',
    seed: 1,
  });

/** Alpha of the pixel at (x, y) after drawing the shape on a 100 × 100 board. */
function alphaAt(shape: ReturnType<typeof stroke>, x: number, y: number): number {
  const canvas = new OffscreenCanvas(100, 100);
  const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
  renderStaticScene(ctx, canvas, { width: 100, height: 100, shapes: [shape] });
  return ctx.getImageData(x, y, 1, 1).data[3]!;
}

describe('freehand dots', () => {
  it('takes a stroke no wider than its own line for a dot, and nothing longer', () => {
    expect(freehandDotPoints(stroke([[0, 0]], false))).toEqual([[40, 40]]);
    expect(
      freehandDotPoints(
        stroke(
          [
            [0, 0],
            [3, 2],
          ],
          true,
        ),
      ),
    ).toEqual([
      [40, 40],
      [43, 42],
    ]);
    expect(
      freehandDotPoints(
        stroke(
          [
            [0, 0],
            [20, 0],
          ],
          false,
        ),
      ),
    ).toBeNull();
  });

  it('paints a tap of the pencil, tapered or not', () => {
    for (const simulatePressure of [false, true]) {
      const tap = stroke([[0, 0]], simulatePressure);
      // The middle of the dot, and a point within its radius of 4.
      expect(alphaAt(tap, 40, 40)).toBeGreaterThan(200);
      expect(alphaAt(tap, 42, 40)).toBeGreaterThan(200);
      // And nothing past its edge.
      expect(alphaAt(tap, 46, 40)).toBe(0);
    }
  });

  it('exports a dot as round ink the width of the line', () => {
    const svg = renderSceneToSvgString([stroke([[0, 0]], false)], { padding: 0 });
    expect(svg).toContain('<circle');
    expect(svg).toContain('r="4"');
  });
});
