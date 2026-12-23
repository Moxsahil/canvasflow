import { describe, expect, it } from 'vitest';
import { flowPanelStyle } from './flow-place';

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
