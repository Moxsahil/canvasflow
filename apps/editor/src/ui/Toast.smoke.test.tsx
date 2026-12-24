import { renderToString } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  TOAST_ACTION_DURATION_MS,
  TOAST_DURATION_MS,
  Toast,
  hideToast,
  showToast,
  useToast,
} from './Toast';

// The toast measures where to stand in a layout effect, which a server render
// skips and warns about; the markup these tests read is complete without it.
const consoleError = console.error;
beforeAll(() => {
  vi.spyOn(console, 'error').mockImplementation((message: unknown, ...rest: unknown[]) => {
    if (typeof message === 'string' && message.includes('useLayoutEffect does nothing')) return;
    consoleError(message, ...rest);
  });
});
afterAll(() => vi.restoreAllMocks());

describe('Toast', () => {
  it('says what happened in a live region that is there before anything is said', () => {
    const empty = renderToString(<Toast toast={null} />);
    expect(empty).toContain('role="status"');
    expect(empty).toContain('aria-live="polite"');
    expect(empty).not.toContain('data-testid="toast"');

    const shown = renderToString(<Toast toast={{ id: 1, text: 'Link copied to clipboard' }} />);
    expect(shown).toContain('data-testid="toast"');
    expect(shown).toContain('Link copied to clipboard');
  });

  it('takes no clicks, so it never stands between the pointer and the board', () => {
    expect(renderToString(<Toast toast={{ id: 1, text: 'x' }} />)).toContain('pointer-events-none');
  });

  it('stays up for three seconds', () => {
    expect(TOAST_DURATION_MS).toBe(3000);
  });
});

describe('Toast with an action', () => {
  const undo = { label: 'Undo', run: () => {} };

  it('offers its one action as a button, which alone takes the pointer', () => {
    const html = renderToString(<Toast toast={{ id: 2, text: 'Moved', action: undo }} />);
    expect(html).toContain('data-testid="toast-action"');
    expect(html).toContain('>Undo</button>');
    expect(html).toContain('pointer-events-auto');
  });

  it('stays up for six seconds, long enough to reach it', () => {
    expect(TOAST_ACTION_DURATION_MS).toBe(6000);
  });

  it('is still up for an editor built after it was shown, as on another board', () => {
    showToast('“Plans” moved to the Recycle bin', undefined, undo);
    function Fresh() {
      return <Toast toast={useToast().toast} />;
    }
    expect(renderToString(<Fresh />)).toContain('moved to the Recycle bin');
    hideToast();
    expect(renderToString(<Fresh />)).not.toContain('data-testid="toast"');
  });
});
