import { describe, expect, it } from 'vitest';
import { shapeBounds } from '@canvasflow/canvas-engine';
import { DEFAULT_ITEM_STYLE } from '../machine/tool-machine.types';
import {
  calendarYears,
  dayAlong,
  dayIn,
  dayOf,
  firstWeekday,
  monthWeeks,
  newInsert,
  newLineIn,
  shiftedLines,
  writtenDay,
  yearFirst,
} from './block-ops';

const OPTIONS = {
  id: 'x',
  scale: 1,
  zoom: 1,
  screenWidth: 1200,
  locale: 'en',
  today: new Date(2027, 0, 5, 23, 30),
};

describe('what the insert menu makes', () => {
  it('starts a date on today, written out in the reader’s language', () => {
    expect(newInsert('date', DEFAULT_ITEM_STYLE, OPTIONS)).toMatchObject({
      kind: 'text',
      text: 'Tue, Jan 5',
      block: { type: 'date', day: '2027-01-05', format: 'short' },
    });
    expect(writtenDay('2027-01-05', 'long', 'de')).toBe('Dienstag, 5. Januar 2027');
    expect(writtenDay('2027-01-05', 'iso', 'ja')).toBe('2027-01-05');
  });

  it('makes a divider a plain level line that fits the screen', () => {
    const line = newInsert('divider', DEFAULT_ITEM_STYLE, {
      ...OPTIONS,
      screenWidth: 390,
      zoom: 2,
    });
    expect(line).toMatchObject({ kind: 'line', roughness: 0 });
    expect(shapeBounds(line)).toMatchObject({ width: 147, height: 0 });
  });

  it('opens code and quotes empty', () => {
    expect(newInsert('code', DEFAULT_ITEM_STYLE, OPTIONS)).toMatchObject({
      text: '',
      block: { type: 'code', language: 'javascript', numbers: true },
    });
    expect(newInsert('quote', DEFAULT_ITEM_STYLE, OPTIONS)).toMatchObject({
      text: '',
      block: { type: 'quote' },
    });
  });
});

describe('the calendar', () => {
  it('lays a month out in weeks from the day weeks start on', () => {
    const monday = monthWeeks(2027, 0, 1);
    expect(monday[0]).toEqual([null, null, null, null, '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(monday).toHaveLength(5);
    expect(monthWeeks(2027, 0, 7)[0]![5]).toBe('2027-01-01');
    expect(monthWeeks(2027, 1, 1).flat().filter(Boolean)).toHaveLength(28);
    expect(firstWeekday('de')).toBe(1);
  });

  it('steps by days and by months', () => {
    expect(dayAlong('2026-12-31', 1)).toBe('2027-01-01');
    expect(dayAlong('2027-01-31', 0, 1)).toBe('2027-02-28');
    expect(dayAlong('2027-01-15', 0, -1)).toBe('2026-12-15');
    expect(dayOf(new Date(2027, 8, 9))).toBe('2027-09-09');
  });

  it('goes straight to a month and year', () => {
    expect(dayIn('2027-01-20', 2001, 3)).toBe('2001-04-20');
    expect(dayIn('2027-01-31', 2027, 1)).toBe('2027-02-28');
    expect(dayIn('2024-02-29', 2001, 1)).toBe('2001-02-28');
    expect(dayIn('2001-04-20', 2027, 11)).toBe('2027-12-20');
  });

  it('offers a lifetime of years, and always the one it is on', () => {
    const years = calendarYears(2027);
    expect([years[0], years.at(-1)]).toEqual([1900, 2100]);
    expect(calendarYears(1850)[0]).toBe(1850);
    expect(calendarYears(2200).at(-1)).toBe(2200);
  });

  it('puts the year where the language does', () => {
    expect(yearFirst('en')).toBe(false);
    expect(yearFirst('ja')).toBe(true);
  });
});

describe('typing code', () => {
  it('starts a new line as far in as the last, and further after an opening', () => {
    expect(newLineIn('  a', 3)).toBe('\n  ');
    expect(newLineIn('x\nif (a) {', 10)).toBe('\n  ');
    expect(newLineIn('', 0)).toBe('\n');
  });

  it('moves whole lines in and back out', () => {
    expect(shiftedLines('a\nb\nc', 0, 3, 1)).toEqual({ start: 0, end: 3, text: '  a\n  b' });
    expect(shiftedLines('  a\n b\nc', 2, 7, -1)).toEqual({ start: 0, end: 8, text: 'a\nb\nc' });
  });
});
