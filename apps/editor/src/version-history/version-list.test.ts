import { describe, expect, it } from 'vitest';
import type { BoardVersion, BoardVersionPage } from '@canvasflow/types';
import {
  byDay,
  dayHeading,
  versionMoment,
  withChanged,
  withNewest,
  withOlder,
} from './version-list';

const now = new Date(2026, 11, 29, 15, 0);
const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 40).toISOString();
const version = (id: string, savedAt: string): BoardVersion => ({
  id,
  label: null,
  savedAt,
  author: { id: 'asha', name: 'Asha' },
});
const page = (versions: BoardVersion[], nextBefore: string | null): BoardVersionPage => ({
  versions,
  nextBefore,
  plan: 'pro',
  historyDays: 90,
});
const ids = (held: BoardVersionPage) => held.versions.map((it) => it.id);

describe('dayHeading', () => {
  it('says today and yesterday, by the calendar rather than by hours', () => {
    expect(dayHeading(new Date(2026, 11, 29, 0, 1), now, 'en-US')).toBe('Today');
    expect(dayHeading(new Date(2026, 11, 28, 23, 59), now, 'en-US')).toBe('Yesterday');
    expect(dayHeading(new Date(2026, 11, 28, 9), now, 'de')).toBe('Gestern');
  });

  it('names other days, with the year once it is another one', () => {
    expect(dayHeading(new Date(2026, 11, 21), now, 'en-US')).toBe('Monday, December 21');
    expect(dayHeading(new Date(2025, 11, 21), now, 'en-US')).toContain('2025');
  });
});

describe('versionMoment', () => {
  it('gives the day and the time', () => {
    expect(versionMoment(at(28, 15), now, 'en-US')).toMatch(/^Yesterday, 3:40\sPM$/);
    expect(versionMoment(at(21, 15), now, 'en-US')).toMatch(/^Dec 21, 3:40\sPM$/);
  });
});

describe('byDay', () => {
  it('puts each day under its own heading, newest first', () => {
    const days = byDay(
      [version('c', at(29, 9)), version('b', at(28, 18)), version('a', at(28, 9))],
      now,
      'en-US',
    );
    expect(days.map((day) => [day.heading, day.versions.map((it) => it.id)])).toEqual([
      ['Today', ['c']],
      ['Yesterday', ['b', 'a']],
    ]);
  });
});

describe('the list as pages arrive', () => {
  const first = page([version('d', at(28, 9)), version('c', at(27, 9))], at(27, 9));
  const older = page([version('b', at(26, 9)), version('a', at(25, 9))], null);

  it('adds an older page once, and ends where it ends', () => {
    const all = withOlder(first, older);
    expect(ids(all)).toEqual(['d', 'c', 'b', 'a']);
    expect(all.nextBefore).toBeNull();
    expect(ids(withOlder(all, older))).toEqual(['d', 'c', 'b', 'a']);
  });

  it('keeps the older pages when the first is read again', () => {
    const all = withOlder(first, older);
    const again = page([version('e', at(29, 9)), version('d', at(28, 9))], at(28, 9));
    const merged = withNewest(all, again);
    expect(ids(merged)).toEqual(['e', 'd', 'c', 'b', 'a']);
    expect(merged.nextBefore).toBeNull();
  });

  it('changes a version where it stands, on an older page too', () => {
    const all = withOlder(first, older);
    const named = { ...older.versions[0]!, label: 'Before client review' };
    const changed = withChanged(all, named);
    expect(ids(changed)).toEqual(ids(all));
    expect(changed.versions[2]).toEqual(named);
  });

  it('drops a version the server no longer lists', () => {
    const again = page([version('d', at(28, 9))], null);
    expect(ids(withNewest(first, again))).toEqual(['d']);
  });
});
