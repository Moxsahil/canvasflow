import { describe, expect, it } from 'vitest';
import { createFrame, createRectangle } from '@canvasflow/canvas-engine';
import { newSlideRect, slideCamera, SLIDE_GAP, SLIDE_SIZE } from './slide-placement';

const slide = (id: string, x: number, y: number, width = 800, height = 450) =>
  createFrame({ id, x, y, width, height });

describe('newSlideRect', () => {
  it('goes in the middle of the view, 16:9, on a board with no slide yet', () => {
    expect(newSlideRect([], [], { x: 0, y: 0 })).toEqual({
      x: -SLIDE_SIZE.width / 2,
      y: -SLIDE_SIZE.height / 2,
      ...SLIDE_SIZE,
    });
  });

  it('follows the last slide along its row, at its size', () => {
    const last = slide('b', 1000, 200);
    expect(newSlideRect([slide('a', 0, 200), last], [last], { x: 0, y: 0 })).toEqual({
      x: 1800 + SLIDE_GAP,
      y: 200,
      width: 800,
      height: 450,
    });
  });

  it('steps past a drawing standing where it would go', () => {
    const last = slide('a', 0, 0);
    const inTheWay = createRectangle({ id: 'r', x: 950, y: 100, width: 300, height: 100 });
    const rect = newSlideRect([last], [last, inTheWay], { x: 0, y: 0 });
    expect(rect.x).toBe(1250 + SLIDE_GAP);
  });
});

describe('slideCamera', () => {
  it('fits the slide into the part of the board the panel leaves clear', () => {
    const camera = slideCamera(
      { x: 0, y: 0, width: 1600, height: 900 },
      { width: 1288, height: 900 },
      { right: 288, bottom: 0 },
    );
    // 1000 wide, less 48 a side, over a 1600-wide slide.
    expect(camera.zoom).toBeCloseTo(904 / 1600);
    // The slide's middle stands in the middle of the clear part.
    expect((800 - camera.x) * camera.zoom).toBeCloseTo(500);
  });

  it('never shows a small slide above 100%', () => {
    expect(
      slideCamera(
        { x: 0, y: 0, width: 200, height: 100 },
        { width: 1200, height: 800 },
        {
          right: 0,
          bottom: 0,
        },
      ).zoom,
    ).toBe(1);
  });
});
