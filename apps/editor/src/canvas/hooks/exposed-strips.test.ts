import { describe, expect, it } from 'vitest';
import { exposedStrips } from './useStaticRender';

describe('exposedStrips', () => {
  it('is nothing when nothing moved', () => {
    expect(exposedStrips(0, 0, 800, 600)).toEqual([]);
  });

  it('is the column a sideways pan uncovers, on the side the picture moved away from', () => {
    expect(exposedStrips(30, 0, 800, 600)).toEqual([{ x: 0, y: 0, width: 30, height: 600 }]);
    expect(exposedStrips(-30, 0, 800, 600)).toEqual([{ x: 770, y: 0, width: 30, height: 600 }]);
  });

  it('is the row an up or down pan uncovers', () => {
    expect(exposedStrips(0, 20, 800, 600)).toEqual([{ x: 0, y: 0, width: 800, height: 20 }]);
    expect(exposedStrips(0, -20, 800, 600)).toEqual([{ x: 0, y: 580, width: 800, height: 20 }]);
  });

  it('covers a diagonal pan with a column and the rest of a row, overlapping nowhere', () => {
    const strips = exposedStrips(30, -20, 800, 600);
    expect(strips).toEqual([
      { x: 0, y: 0, width: 30, height: 600 },
      { x: 30, y: 580, width: 770, height: 20 },
    ]);
    // Together they are exactly the uncovered L: 30×600 + 770×20.
    const area = strips.reduce((sum, s) => sum + s.width * s.height, 0);
    expect(area).toBe(30 * 600 + 770 * 20);
  });
});
