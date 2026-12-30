import type { ComponentProps } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { BoardVersionPage } from '@canvasflow/types';
import type { BoardVersions } from './useBoardVersions';
import { VersionHistoryPanel } from './VersionHistoryPanel';

const noop = () => {};
const page = (over: Partial<BoardVersionPage> = {}): BoardVersionPage => ({
  versions: [
    {
      id: 'v1',
      label: null,
      savedAt: new Date().toISOString(),
      author: { id: 'asha', name: 'Asha' },
    },
  ],
  nextBefore: null,
  plan: 'free',
  historyDays: 7,
  ...over,
});
const render = (
  list: BoardVersions['list'],
  onUpgrade?: () => void,
  viewedId: string | null = null,
  extra: Partial<ComponentProps<typeof VersionHistoryPanel>> = {},
) =>
  renderToString(
    <VersionHistoryPanel
      versions={{ list, older: 'idle', loadOlder: noop, retry: noop, refresh: noop, change: noop }}
      viewedId={viewedId}
      onView={noop}
      onCurrent={noop}
      onUpgrade={onUpgrade}
      onClose={noop}
      dark={false}
      container={null}
      onCopy={noop}
      {...extra}
    />,
  );

describe('VersionHistoryPanel', () => {
  it('lists versions under their day, with who saved each', () => {
    const html = render({ status: 'ready', page: page() });
    expect(html).toContain('Today');
    expect(html).toContain('Asha');
    expect(html).toContain('Free keeps the last 7 days.');
    expect(html).not.toContain('Upgrade to');
    expect(html).not.toContain('After a week');
  });

  it('offers the next plan to whoever can change it, until history has no end', () => {
    const upgrade = vi.fn();
    expect(render({ status: 'ready', page: page() }, upgrade)).toContain('Upgrade to Pro');
    expect(
      render({ status: 'ready', page: page({ plan: 'pro', historyDays: 90 }) }, upgrade),
    ).toContain('Upgrade to Team');
    const team = render(
      { status: 'ready', page: page({ plan: 'team', historyDays: null }) },
      upgrade,
    );
    expect(team).not.toContain('Upgrade to');
    expect(team).toContain('After a week');
  });

  it('marks the version being looked at, or the live board', () => {
    const marked = (html: string) =>
      /aria-current="true"[^>]*data-testid="([^"]+)"/.exec(html)?.[1];
    expect(marked(render({ status: 'ready', page: page() }))).toBe('version-current');
    expect(marked(render({ status: 'ready', page: page() }, undefined, 'v1'))).toBe('version-row');
  });

  it('shows a name with when it was, and offers naming only to whoever may', () => {
    const [version] = page().versions;
    const named = page({ versions: [{ ...version!, label: 'Before client review' }] });
    const looking = render({ status: 'ready', page: named });
    expect(looking).toContain('Before client review');
    expect(looking).toMatch(/\d:\d\d/);
    // An archived board's versions can still be copied from.
    expect(looking).toContain('version-options');
    expect(looking).not.toContain('version-save');
    const editing = render({ status: 'ready', page: named }, undefined, null, {
      onSave: noop,
      onName: noop,
      onRemoveName: noop,
    });
    expect(editing).toContain('Options for Before client review');
    expect(editing).toContain('Save this version');
  });

  it('says so when there is nothing yet, more to load, or an error', () => {
    expect(render({ status: 'ready', page: page({ versions: [] }) })).toContain(
      'No earlier versions yet',
    );
    expect(
      render({ status: 'ready', page: page({ nextBefore: new Date().toISOString() }) }),
    ).toContain('Show older versions');
    expect(render({ status: 'error', error: 'It broke.' })).toContain('It broke.');
  });
});
