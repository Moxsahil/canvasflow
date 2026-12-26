import { describe, expect, it } from 'vitest';
import { splitShortcut } from '@/components/ui/tooltip-look';
import { tooltipPlacement } from './tooltip-placement';

const view = { width: 1000, height: 600 };
const tip = { width: 100, height: 26 };
const button = (left: number, top: number, width = 28) => ({ left, top, width, height: 28 });

describe('tooltipPlacement', () => {
  it('stands under the middle of what it names', () => {
    expect(tooltipPlacement(button(486, 100), tip, view, null)).toEqual({ left: 450, top: 134 });
  });

  it('goes over it at the foot of the window', () => {
    expect(tooltipPlacement(button(486, 560), tip, view, null).top).toBe(528);
  });

  it('stays inside the window at either side', () => {
    expect(tooltipPlacement(button(4, 100), tip, view, null).left).toBe(8);
    expect(tooltipPlacement(button(968, 100), tip, view, null).left).toBe(892);
  });

  it('follows the pointer along something wide', () => {
    expect(tooltipPlacement(button(0, 100, 800), tip, view, 200).left).toBe(150);
  });

  it('goes beside a menu row, on the side with room', () => {
    expect(tooltipPlacement(button(100, 100, 200), tip, view, 200, true)).toEqual({
      left: 306,
      top: 101,
    });
    expect(tooltipPlacement(button(780, 100, 200), tip, view, 800, true).left).toBe(674);
  });
});

describe('splitShortcut', () => {
  it.each([
    ['Hide sidebar · Ctrl+B', 'Hide sidebar', 'Ctrl+B'],
    ['Hide sidebar · ⌘B', 'Hide sidebar', '⌘B'],
    ['Zoom out · Ctrl+-', 'Zoom out', 'Ctrl+-'],
    ['Rectangle · R', 'Rectangle', 'R'],
    ['End · Esc', 'End', 'Esc'],
  ])('takes the keys off %s', (text, words, keys) => {
    expect(splitShortcut(text)).toEqual({ words, keys });
  });

  it.each(['Close', '2 arrows broken · 1 stopped', 'Drag to move · double-click'])(
    'leaves %s whole',
    (text) => {
      expect(splitShortcut(text)).toEqual({ words: text, keys: null });
    },
  );
});
