import { describe, expect, it } from 'vitest';
import { containedIn, PPTX_WIDTH, pptxSlideSize, slideExportScale } from './slide-export';

describe('slideExportScale', () => {
  it('draws the longer side at 1920 pixels', () => {
    expect(slideExportScale({ width: 1600, height: 900 })).toBeCloseTo(1.2);
    expect(slideExportScale({ width: 900, height: 1600 })).toBeCloseTo(1.2);
  });

  it('enlarges a small slide no more than four times', () => {
    expect(slideExportScale({ width: 100, height: 50 })).toBe(4);
  });
});

describe('pptxSlideSize', () => {
  it('is widescreen for a widescreen slide', () => {
    const size = pptxSlideSize({ width: 1600, height: 900 });
    expect(size.width).toBeCloseTo(PPTX_WIDTH);
    expect(size.height).toBeCloseTo(7.5, 2);
  });

  it('keeps a tall or a long slide within the sizes PowerPoint takes', () => {
    const tall = pptxSlideSize({ width: 100, height: 1000 });
    expect(tall.height).toBe(56);
    expect(tall.width).toBeCloseTo(5.6);
    const long = pptxSlideSize({ width: 5000, height: 100 });
    expect(long.height).toBe(1);
    expect(long.width).toBeCloseTo(50);
  });
});

describe('containedIn', () => {
  it('fits a slide of another shape inside the page, centred', () => {
    expect(containedIn({ width: 16, height: 9 }, { width: 100, height: 100 })).toEqual({
      x: 3.5,
      y: 0,
      w: 9,
      h: 9,
    });
  });
});
