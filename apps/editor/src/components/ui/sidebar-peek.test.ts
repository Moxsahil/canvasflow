import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSidebarPeek, PEEK_CLOSE_DELAY } from './sidebar-peek';

describe('the sidebar shown while it is closed', () => {
  let changes: boolean[];
  let peek: ReturnType<typeof createSidebarPeek>;

  beforeEach(() => {
    vi.useFakeTimers();
    changes = [];
    peek = createSidebarPeek((peeking) => changes.push(peeking), {
      set: (run, ms) => setTimeout(run, ms) as unknown as number,
      clear: (id) => clearTimeout(id),
    });
  });

  it('comes out the moment the pointer reaches its button', () => {
    peek.show();
    expect(changes).toEqual([true]);
  });

  it('goes a moment after the pointer leaves, not at once', () => {
    peek.show();
    peek.leave();
    vi.advanceTimersByTime(PEEK_CLOSE_DELAY - 1);
    expect(changes).toEqual([true]);
    vi.advanceTimersByTime(1);
    expect(changes).toEqual([true, false]);
  });

  it('stays while the pointer crosses from the button onto the sidebar', () => {
    peek.show();
    peek.leave();
    vi.advanceTimersByTime(PEEK_CLOSE_DELAY / 2);
    peek.enter();
    vi.advanceTimersByTime(PEEK_CLOSE_DELAY * 3);
    expect(changes).toEqual([true]);
  });

  it('holds while a menu opened from it is open, and goes once that closes', () => {
    peek.show();
    peek.hold(true);
    peek.leave();
    vi.advanceTimersByTime(PEEK_CLOSE_DELAY * 3);
    expect(changes).toEqual([true]);

    peek.hold(false);
    vi.advanceTimersByTime(PEEK_CLOSE_DELAY);
    expect(changes).toEqual([true, false]);
  });

  it('stays when a menu closes with the pointer still over it', () => {
    peek.show();
    peek.hold(true);
    peek.hold(false);
    vi.advanceTimersByTime(PEEK_CLOSE_DELAY * 3);
    expect(changes).toEqual([true]);
  });

  it('goes once a menu closes with the pointer away from it, though no leave came', () => {
    peek.show();
    peek.hold(true);
    // Out over the menu, which hangs outside the sidebar, and on to the board.
    peek.hold(false, false);
    vi.advanceTimersByTime(PEEK_CLOSE_DELAY);
    expect(changes).toEqual([true, false]);
  });

  it('ends at once when pinned or closed, with no wait left behind', () => {
    peek.show();
    peek.leave();
    peek.stop();
    expect(changes).toEqual([true, false]);
    vi.advanceTimersByTime(PEEK_CLOSE_DELAY * 3);
    expect(changes).toEqual([true, false]);
  });

  it('does not come out from the pointer passing over the hidden sidebar', () => {
    peek.enter();
    peek.leave();
    vi.advanceTimersByTime(PEEK_CLOSE_DELAY * 3);
    expect(changes).toEqual([]);
  });
});
