import { describe, expect, it } from 'vitest';
import { formatElapsed } from './PresenterView';

describe('formatElapsed', () => {
  it('reads as a clock reads, minutes and seconds', () => {
    expect(formatElapsed(0)).toBe('0:00');
    expect(formatElapsed(9_999)).toBe('0:09');
    expect(formatElapsed(245_000)).toBe('4:05');
  });

  it('counts hours once there are any', () => {
    expect(formatElapsed(3_729_000)).toBe('1:02:09');
  });

  it('never runs below nothing', () => {
    expect(formatElapsed(-5_000)).toBe('0:00');
  });
});
