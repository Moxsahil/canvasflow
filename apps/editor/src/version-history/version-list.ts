import type { BoardVersion, BoardVersionPage } from '@canvasflow/types';
import { formatLocale } from '../i18n';

/** The versions of one day, newest first. */
export interface VersionDay {
  /** The day as a key: its year, month and date where the reader is. */
  key: string;
  heading: string;
  versions: BoardVersion[];
}

function dayStart(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * "Today", "Yesterday", "Monday 21 December", and the year too once it is
 * another one. `short` says "21 Dec" for the last two.
 */
export function dayHeading(
  at: Date,
  now = new Date(),
  locale = formatLocale(),
  short = false,
): string {
  // Rounded, since a day the clocks change on is 23 or 25 hours long.
  const ago = Math.round((dayStart(now) - dayStart(at)) / DAY_MS);
  if (ago === 0 || ago === 1) {
    const word = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-ago, 'day');
    return word.charAt(0).toLocaleUpperCase(locale) + word.slice(1);
  }
  return new Intl.DateTimeFormat(locale, {
    ...(!short && { weekday: 'long' }),
    day: 'numeric',
    month: short ? 'short' : 'long',
    ...(at.getFullYear() !== now.getFullYear() && { year: 'numeric' }),
  }).format(at);
}

/** "3:40 PM", as the reader's language writes it. */
export function versionTime(savedAt: string, locale = formatLocale()): string {
  return new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(new Date(savedAt));
}

/** "Yesterday, 3:40 PM" or "21 Dec, 3:40 PM": a version named by when it was, away from its day's heading. */
export function versionMoment(savedAt: string, now = new Date(), locale = formatLocale()): string {
  return `${dayHeading(new Date(savedAt), now, locale, true)}, ${versionTime(savedAt, locale)}`;
}

/** The list under a heading for each day, in the reader's own time zone. */
export function byDay(
  versions: readonly BoardVersion[],
  now = new Date(),
  locale = formatLocale(),
): VersionDay[] {
  const days: VersionDay[] = [];
  for (const version of versions) {
    const at = new Date(version.savedAt);
    const key = `${at.getFullYear()}-${at.getMonth() + 1}-${at.getDate()}`;
    const last = days.at(-1);
    if (last?.key === key) last.versions.push(version);
    else days.push({ key, heading: dayHeading(at, now, locale), versions: [version] });
  }
  return days;
}

/** One version changed where it stands, wherever down the list that is. */
export function withChanged(held: BoardVersionPage, changed: BoardVersion): BoardVersionPage {
  return {
    ...held,
    versions: held.versions.map((version) => (version.id === changed.id ? changed : version)),
  };
}

/** The page after the ones held, added to them. */
export function withOlder(held: BoardVersionPage, older: BoardVersionPage): BoardVersionPage {
  const known = new Set(held.versions.map((version) => version.id));
  return {
    ...older,
    versions: [...held.versions, ...older.versions.filter((version) => !known.has(version.id))],
  };
}

/**
 * The first page read again, with any older pages already loaded kept below
 * it: someone reading far down the list is not sent back to the top of it.
 */
export function withNewest(held: BoardVersionPage, first: BoardVersionPage): BoardVersionPage {
  if (first.nextBefore === null) return first;
  const known = new Set(first.versions.map((version) => version.id));
  const end = Date.parse(first.nextBefore);
  const kept = held.versions.filter(
    (version) => !known.has(version.id) && Date.parse(version.savedAt) < end,
  );
  if (kept.length === 0) return first;
  return { ...first, versions: [...first.versions, ...kept], nextBefore: held.nextBefore };
}
