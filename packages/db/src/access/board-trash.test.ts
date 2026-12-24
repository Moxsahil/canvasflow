import { describe, expect, it } from 'vitest';
import { BOARD_TRASH_DAYS } from '@canvasflow/types';
import { boardStorageFolder, trashPurgeAfter } from './board-trash.js';

const BOARD_ID = '318a4e6c-bf17-4ec4-a5bd-966fac7a8738';

describe('trashPurgeAfter', () => {
  it('is 30 days after the delete, to the millisecond', () => {
    expect(BOARD_TRASH_DAYS).toBe(30);
    expect(trashPurgeAfter(new Date('2026-12-24T10:15:30.123Z')).toISOString()).toBe(
      '2027-01-23T10:15:30.123Z',
    );
  });
});

describe('boardStorageFolder', () => {
  it('names the one board folder', () => {
    expect(boardStorageFolder(BOARD_ID)).toBe(`boards/${BOARD_ID}/`);
  });

  it('refuses any id that would widen the folder past one board', () => {
    for (const bad of ['', ' ', '..', '*', `${BOARD_ID}/..`, `../${BOARD_ID}`, `${BOARD_ID}/`]) {
      expect(() => boardStorageFolder(bad), JSON.stringify(bad)).toThrow(/Refusing/);
    }
  });
});
