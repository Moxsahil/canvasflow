import { describe, expect, it } from 'vitest';
import { contentOffScreen, visibleBoard } from './back-to-content';

const box = (x: number, y: number, width = 100, height = 50) => ({ x, y, width, height });

describe('visibleBoard', () => {
  it('is the screen in board units, from the camera corner', () => {
    expect(visibleBoard({ x: 100, y: 50, zoom: 2 }, 800, 600)).toEqual(box(100, 50, 400, 300));
  });
});

describe('contentOffScreen', () => {
  const view = box(0, 0, 800, 600);

  it('is not, on an empty board', () => {
    expect(contentOffScreen([], view)).toBe(false);
  });

  it('is not, while any shape is in sight, even just along the edge', () => {
    expect(contentOffScreen([box(2000, 2000), box(400, 300)], view)).toBe(false);
    expect(contentOffScreen([box(800, 600)], view)).toBe(false);
    expect(contentOffScreen([box(-100, -50)], view)).toBe(false);
  });

  it('is, once every shape is past an edge', () => {
    expect(contentOffScreen([box(900, 0), box(0, 700), box(-200, -200)], view)).toBe(true);
  });
});
