import { describe, expect, it } from 'vitest';
import { presentCamera, presentKeyAction } from './usePresentation';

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

describe('presentKeyAction', () => {
  const press = (
    key: string,
    held: Partial<Record<'metaKey' | 'ctrlKey' | 'altKey', boolean>> = {},
  ) => presentKeyAction({ key, metaKey: false, ctrlKey: false, altKey: false, ...held });

  it('moves through the deck with the keys a clicker sends, and the arrows', () => {
    for (const key of ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter']) {
      expect(press(key)).toBe('next');
    }
    for (const key of ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace']) {
      expect(press(key)).toBe('previous');
    }
    expect(press('Home')).toBe('first');
    expect(press('End')).toBe('last');
    expect(press('Escape')).toBe('end');
  });

  it('puts the notes up with N, either case', () => {
    expect(press('n')).toBe('notes');
    expect(press('N')).toBe('notes');
  });

  it("leaves other keys, and the browser's shortcuts, alone", () => {
    expect(press('a')).toBeNull();
    expect(press('ArrowRight', { altKey: true })).toBeNull();
    expect(press('n', { ctrlKey: true })).toBeNull();
    expect(press('Escape', { metaKey: true })).toBeNull();
  });
});
