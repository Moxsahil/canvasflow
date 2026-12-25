import { describe, expect, it } from 'vitest';
import { presentCamera } from './usePresentation';

describe('presentCamera', () => {
  it('fills the screen with the slide, edge to edge, centred', () => {
    const camera = presentCamera(
      { x: 100, y: 50, width: 1600, height: 900 },
      { width: 1280, height: 720 },
    );
    expect(camera.zoom).toBeCloseTo(0.8);
    expect(camera.x).toBeCloseTo(100);
    expect(camera.y).toBeCloseTo(50);
  });

  it('letterboxes a slide of another shape, bars top and bottom', () => {
    const camera = presentCamera(
      { x: 0, y: 0, width: 1600, height: 900 },
      { width: 1440, height: 900 },
    );
    expect(camera.zoom).toBeCloseTo(0.9);
    // 810 pixels of slide in 900 of screen: 45 of dark above.
    expect(-camera.y * camera.zoom).toBeCloseTo(45);
  });

  it('enlarges a small slide to fill the screen, within the zoom the board allows', () => {
    expect(
      presentCamera({ x: 0, y: 0, width: 400, height: 225 }, { width: 1600, height: 900 }).zoom,
    ).toBeCloseTo(4);
    expect(
      presentCamera({ x: 0, y: 0, width: 40, height: 22.5 }, { width: 1600, height: 900 }).zoom,
    ).toBe(5);
  });
});
