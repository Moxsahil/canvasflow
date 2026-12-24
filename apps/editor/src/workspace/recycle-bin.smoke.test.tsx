import { renderToString } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DeletedList, RecycleBinDialog } from './RecycleBinDialog';
import { daysLeft, prefetchDeletedBoards } from './useDeletedBoards';
import type { BoardSwitcherState } from './useBoardSwitcher';
import type { DeletedBoard, WorkspaceSummary } from './workspace-api';

const noop = () => {};
const DAY = 24 * 60 * 60 * 1000;

// The window eases its list's height in a layout effect, which a server render
// skips and warns about; the markup these tests read is complete without it.
const consoleError = console.error;
beforeAll(() => {
  vi.spyOn(console, 'error').mockImplementation((message: unknown, ...rest: unknown[]) => {
    if (typeof message === 'string' && message.includes('useLayoutEffect does nothing')) return;
    consoleError(message, ...rest);
  });
});
afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const workspace = (role: WorkspaceSummary['role']): WorkspaceSummary => ({
  id: 'home',
  name: 'Northwind',
  slug: 'home',
  plan: 'free',
  logoUrl: null,
  role,
  boardCount: 2,
});

const deleted = (
  id: string,
  title: string,
  deletedBy: DeletedBoard['deletedBy'],
  msLeft: number,
): DeletedBoard => ({
  id,
  workspaceId: 'home',
  title,
  visibility: 'workspace',
  color: 'green',
  updatedAt: '2026-12-20T10:00:00.000Z',
  ownerId: 'me',
  archivedAt: null,
  deletedAt: new Date(Date.now() - 30 * DAY + msLeft).toISOString(),
  purgeAfter: new Date(Date.now() + msLeft).toISOString(),
  deletedBy,
});

/** Only what the window reads; the rest of the switcher is not its business. */
function state(trashWorkspaceId: string | null): BoardSwitcherState {
  return {
    userId: 'me',
    workspaces: [workspace('owner')],
    trashWorkspaceId,
    closeTrash: noop,
  } as unknown as BoardSwitcherState;
}

describe('daysLeft', () => {
  it('counts whole days up: all 30 just after a delete, and 1 in the last hours', () => {
    expect(daysLeft(new Date(Date.now() + 30 * DAY - 1000).toISOString())).toBe(30);
    expect(daysLeft(new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString())).toBe(1);
    // Past its time, but not erased yet: it still says the last day, never 0.
    expect(daysLeft(new Date(Date.now() - 1000).toISOString())).toBe(1);
  });
});

describe('RecycleBinDialog', () => {
  it('renders nothing while closed', () => {
    expect(renderToString(<RecycleBinDialog state={state(null)} theme="light" />)).toBe('');
  });

  it('names the workspace and the 30 days, and reads the list', () => {
    const html = renderToString(<RecycleBinDialog state={state('home')} theme="dark" />);
    expect(html).toContain('data-testid="recycle-bin-dialog"');
    expect(html).toContain('Recycle bin');
    expect(html).toContain('Boards deleted from Northwind wait here for 30 days');
    expect(html).toContain('Loading deleted boards…');
    expect(html).toContain('Done');
  });
});

describe('opening the Recycle bin', () => {
  it('shows a list read ahead of the click from its first frame, not "loading"', async () => {
    const board = deleted('ahead', 'Read ahead', { id: 'me', name: 'Me' }, 10 * DAY);
    const fetched = vi.fn(async () => Response.json({ data: [board] }));
    vi.stubGlobal('fetch', fetched);

    // What the sidebar row does as the pointer reaches it.
    prefetchDeletedBoards('ahead-ws');
    await vi.waitFor(() => expect(fetched).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 0));

    const open = { ...state('ahead-ws'), workspaces: [] } as unknown as BoardSwitcherState;
    const html = renderToString(<RecycleBinDialog state={open} theme="light" />);
    expect(html).toContain('Read ahead');
    expect(html).not.toContain('Loading deleted boards…');

    // A second hover straight after shares that read rather than asking again.
    prefetchDeletedBoards('ahead-ws');
    expect(fetched).toHaveBeenCalledTimes(1);
  });
});

describe('DeletedList', () => {
  const boards = [
    deleted('a', 'Roadmap', { id: 'me', name: 'Me' }, 30 * DAY - 1000),
    deleted('b', 'Retro notes', { id: 'ada', name: 'Ada' }, 2 * 60 * 60 * 1000),
    deleted('c', 'Old sketch', null, 12 * DAY),
  ];
  const list = (restoring: string | null = null) =>
    renderToString(
      <DeletedList
        list={{ status: 'ready', boards }}
        userId="me"
        restoring={restoring}
        onRestore={noop}
        onErase={noop}
        onRetry={noop}
      />,
    );

  it('says who deleted each board and how long it has left', () => {
    const html = list();
    expect(html).toContain('Deleted by you · 30 days left');
    expect(html).toContain('Deleted by Ada · 1 day left');
    // Deleted before anyone was recorded: only the time left.
    expect(html).toMatch(/>12 days left</);
  });

  it('offers Restore and Delete forever on each, named for the board', () => {
    const html = list();
    expect(html).toContain('aria-label="Restore Roadmap"');
    expect(html).toContain('aria-label="Delete Retro notes forever"');
    expect(html).toContain('data-testid="deleted-board-erase-c"');
  });

  it('waits on one restore at a time', () => {
    const html = list('b');
    const button = (testId: string) =>
      new RegExp(`<button[^>]*data-testid="${testId}"[^>]*>`).exec(html)?.[0] ?? '';
    expect(html).toContain('Restoring…');
    for (const id of ['a', 'b', 'c']) {
      expect(button(`deleted-board-restore-${id}`), id).toContain('disabled=""');
    }
    // Only the board being restored keeps its Delete forever from being pressed.
    expect(button('deleted-board-erase-b')).toContain('disabled=""');
    expect(button('deleted-board-erase-a')).not.toContain('disabled=""');
  });

  it('says so when there is nothing, and when the list would not load', () => {
    const empty = renderToString(
      <DeletedList
        list={{ status: 'ready', boards: [] }}
        userId="me"
        restoring={null}
        onRestore={noop}
        onErase={noop}
        onRetry={noop}
      />,
    );
    expect(empty).toContain('No deleted boards.');

    const failed = renderToString(
      <DeletedList
        list={{ status: 'error', error: 'Too many tries' }}
        userId="me"
        restoring={null}
        onRestore={noop}
        onErase={noop}
        onRetry={noop}
      />,
    );
    expect(failed).toContain('role="alert"');
    expect(failed).toContain('Too many tries');
    expect(failed).toContain('Try again');
  });
});
