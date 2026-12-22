import { describe, expect, it } from 'vitest';
import { DEFAULT_ITEM_STYLE } from '../machine/tool-machine.types';
import { CORNER_OPTIONS } from './style-options';

describe('what a new shape starts with', () => {
  it('is a 2px line with round corners', () => {
    expect(DEFAULT_ITEM_STYLE.strokeWidth).toBe(2);
    expect(DEFAULT_ITEM_STYLE.edges).toBe('round');
  });

  it('offers round corners before sharp ones', () => {
    expect(CORNER_OPTIONS.map((option) => option.value)).toEqual(['round', 'sharp']);
  });
});
