import { renderStaticScene } from '../src/renderers/static.js';
import { createFrame } from '../src/shapes/frame.js';
import { makeTestFreehand, makeTestRectangle } from './fixtures/shapes.js';

const W = 200;
const H = 120;

function canvas() {
  const surface = new OffscreenCanvas(W, H);
  const ctx = surface.getContext('2d') as OffscreenCanvasRenderingContext2D;
  return { surface, ctx };
}

/** How many pixels in a rectangle of the canvas have anything painted on them. */
function inked(
  ctx: OffscreenCanvasRenderingContext2D,
  x = 0,
  y = 0,
  width = W,
  height = H,
): number {
  const { data } = ctx.getImageData(x, y, width, height);
  let count = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]! > 0) count += 1;
  return count;
}

describe('painting only what is on screen', () => {
  it('still paints a shape that only reaches onto the screen from off it', () => {
    // Mostly off to the left, its right edge on screen.
    const wide = makeTestRectangle({ id: 'wide', x: -400, y: 20, width: 430, height: 60 });
    const { surface, ctx } = canvas();
    renderStaticScene(ctx, surface, {
      width: W,
      height: H,
      shapes: [wide],
      camera: { x: 0, y: 0, zoom: 1 },
      cull: true,
      darkMode: false,
    });
    expect(inked(ctx)).toBeGreaterThan(0);
  });

  it('paints the same picture as painting everything', () => {
    const shapes = [
      makeTestRectangle({ id: 'on', x: 20, y: 20 }),
      makeTestFreehand({ id: 'ink', x: 120, y: 30 }),
      makeTestRectangle({ id: 'far', x: 5000, y: 5000 }),
    ];
    const all = canvas();
    const culled = canvas();
    const scene = { width: W, height: H, shapes, camera: { x: 0, y: 0, zoom: 1 }, darkMode: false };
    renderStaticScene(all.ctx, all.surface, scene);
    renderStaticScene(culled.ctx, culled.surface, { ...scene, cull: true });
    expect(culled.ctx.getImageData(0, 0, W, H).data).toEqual(all.ctx.getImageData(0, 0, W, H).data);
  });
});

describe('painting one region', () => {
  it('repaints inside the region and leaves the rest of the canvas as it was', () => {
    const { surface, ctx } = canvas();
    const scene = { width: W, height: H, camera: { x: 0, y: 0, zoom: 1 }, darkMode: false };
    const left = makeTestRectangle({ id: 'left', x: 10, y: 20, width: 60, height: 60 });
    const right = makeTestRectangle({ id: 'right', x: 130, y: 20, width: 60, height: 60 });
    renderStaticScene(ctx, surface, { ...scene, shapes: [left, right] });
    const rightBefore = inked(ctx, 100, 0, 100, H);
    expect(inked(ctx, 0, 0, 100, H)).toBeGreaterThan(0);

    // The left half repainted with nothing in it: cleared there, untouched past it.
    renderStaticScene(ctx, surface, {
      ...scene,
      shapes: [],
      region: { x: 0, y: 0, width: 100, height: H },
    });
    expect(inked(ctx, 0, 0, 100, H)).toBe(0);
    expect(inked(ctx, 100, 0, 100, H)).toBe(rightBefore);
  });

  // Screens and browser zooms that are not a whole number of device pixels to
  // a screen pixel, over a slide filled with colour: what a strip leaves
  // half painted shows on it as a line.
  it.each([1.1, 1.25, 1.5])('leaves no line along its edge at a pixel ratio of %d', (ratio) => {
    const surface = new OffscreenCanvas(Math.floor(W * ratio), Math.floor(H * ratio));
    const ctx = surface.getContext('2d') as OffscreenCanvasRenderingContext2D;
    ctx.scale(ratio, ratio);
    const slide = createFrame({
      id: 'slide',
      x: -500,
      y: -500,
      width: 1200,
      height: 1200,
      fillColor: '#ffe8a3',
    });
    const scene = {
      width: W,
      height: H,
      shapes: [slide],
      camera: { x: 0, y: 0, zoom: 1 },
      bareFrames: true,
      darkMode: false,
    };
    renderStaticScene(ctx, surface, scene);
    for (const edge of [33.3, 60.7, 101.1]) {
      renderStaticScene(ctx, surface, {
        ...scene,
        region: { x: edge, y: edge / 2, width: W - edge, height: H - edge / 2 },
      });
    }
    // Every pixel solid. The last row and column may be only part covered by
    // the board itself.
    const { data } = ctx.getImageData(0, 0, surface.width - 1, surface.height - 1);
    let seeThrough = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) seeThrough += 1;
    expect(seeThrough).toBe(0);
  });
});
