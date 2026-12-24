import { describe, expect, it } from 'vitest';
import { flowBarOffset, flowPanelStyle } from './flow-place';

const panel = (extra: Partial<Parameters<typeof flowPanelStyle>[0]> = {}) =>
  flowPanelStyle({
    place: null,
    boardWidth: 1440,
    panelWidth: 288,
    phone: false,
    belowTopRow: false,
    ...extra,
  });

describe('flowPanelStyle', () => {
  it('sits just under the top row, as tall as it always was, until the bar is measured', () => {
    expect(panel()).toEqual({ top: 64, maxHeight: 'calc(100% - 0px - 12rem)' });
    expect(panel({ belowTopRow: true }).top).toBe(160);
    expect(panel({ phone: true }).top).toBe(160);
  });

  it('stays up beside a bar that ends short of it', () => {
    // A wide board: the panel starts at 1136, the bar ends at 1091.
    expect(panel({ place: { left: 414, right: 1091, bottom: 134 } }).top).toBe(64);
  });

  it('steps down under a bar it would meet, and is that much shorter', () => {
    // A laptop's board: the panel starts at 976, the bar runs on to 1011.
    expect(panel({ boardWidth: 1280, place: { left: 334, right: 1011, bottom: 134 } })).toEqual({
      top: 142,
      maxHeight: 'calc(100% - 78px - 12rem)',
    });
  });

  it('keeps under the bar across a phone, never higher than it sat', () => {
    expect(
      panel({ phone: true, boardWidth: 390, place: { left: 8, right: 382, bottom: 120 } }).top,
    ).toBe(160);
    expect(
      panel({ phone: true, boardWidth: 390, place: { left: 8, right: 382, bottom: 210 } }).top,
    ).toBe(218);
  });
});

describe('flowBarOffset', () => {
  // The bar's buttons as a flow plays them: 461 px; a load test's numbers under them: 864.
  const bar = (extra: Partial<Parameters<typeof flowBarOffset>[0]> = {}) =>
    flowBarOffset({
      boardWidth: 1920,
      barWidth: 461,
      buttonsWidth: 461,
      row: { left: 1500, right: 1904 },
      ...extra,
    });

  it('stays centred where the buttons at the top right leave it room', () => {
    expect(bar()).toBe(0);
    expect(bar({ row: null })).toBe(0);
    // The chrome away: the row is there but empty.
    expect(bar({ row: { left: 1904, right: 1904 } })).toBe(0);
  });

  it('moves left of the middle on a tablet, as far as clears the buttons and no further', () => {
    // 1180 wide, the row from 766: centred, the buttons would run on to 821.
    expect(bar({ boardWidth: 1180, row: { left: 766, right: 1164 } })).toBe(63);
    // With a load test's numbers under it too, which stay on the board.
    expect(bar({ boardWidth: 1180, barWidth: 864, row: { left: 766, right: 1164 } })).toBe(63);
  });

  it('steps down where it would reach the top-left corner', () => {
    expect(bar({ boardWidth: 900, row: { left: 486, right: 884 } })).toBeNull();
  });

  it('steps down where its numbers would run off the board', () => {
    expect(bar({ boardWidth: 1000, barWidth: 980, row: { left: 640, right: 984 } })).toBeNull();
  });
});
