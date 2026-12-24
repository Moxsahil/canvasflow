/**
 * How long the sidebar stays out after the pointer leaves it before it goes
 * again: long enough to cross the gap to a menu it opened, or to slip off its
 * edge and back, without it flicking shut under the pointer.
 */
export const PEEK_CLOSE_DELAY = 300;

export interface PeekTimers {
  set: (run: () => void, ms: number) => number;
  clear: (id: number) => void;
}

const windowTimers: PeekTimers = {
  set: (run, ms) => window.setTimeout(run, ms),
  clear: (id) => window.clearTimeout(id),
};

export interface SidebarPeek {
  /** The pointer reached the button that shows the sidebar: out it comes. */
  show: () => void;
  /** The pointer is over the sidebar or that button. */
  enter: () => void;
  /** The pointer left the sidebar or that button. */
  leave: () => void;
  /**
   * A menu or panel opened from inside the sidebar is open, or has closed. The
   * sidebar holds while one is, wherever the pointer goes: it is where that
   * menu hangs from. On closing, `hovered` says whether the pointer is over the
   * sidebar now; it may have left by way of the menu, which reports no leave.
   */
  hold: (held: boolean, hovered?: boolean) => void;
  /** Put away now: the sidebar was pinned open, or closed outright. */
  stop: () => void;
  /** Drops any wait still running, for when the sidebar goes. */
  dispose: () => void;
}

/**
 * The sidebar shown for a moment while it is closed, over the board rather
 * than beside it: out when the pointer reaches the button in the board's
 * corner, away again a moment after it leaves both. Pinning it open with a
 * click, or closing it, ends the peek.
 */
export function createSidebarPeek(
  onChange: (peeking: boolean) => void,
  timers: PeekTimers = windowTimers,
): SidebarPeek {
  let peeking = false;
  let hovered = false;
  let held = false;
  let timer: number | null = null;

  const cancel = () => {
    if (timer === null) return;
    timers.clear(timer);
    timer = null;
  };
  const set = (next: boolean) => {
    if (peeking === next) return;
    peeking = next;
    onChange(next);
  };
  const closeSoon = () => {
    cancel();
    if (!peeking || hovered || held) return;
    timer = timers.set(() => {
      timer = null;
      set(false);
    }, PEEK_CLOSE_DELAY);
  };

  return {
    show: () => {
      hovered = true;
      cancel();
      set(true);
    },
    enter: () => {
      hovered = true;
      cancel();
    },
    leave: () => {
      hovered = false;
      closeSoon();
    },
    hold: (next, over) => {
      held = next;
      if (over !== undefined) hovered = over;
      closeSoon();
    },
    stop: () => {
      cancel();
      hovered = false;
      held = false;
      set(false);
    },
    dispose: cancel,
  };
}
