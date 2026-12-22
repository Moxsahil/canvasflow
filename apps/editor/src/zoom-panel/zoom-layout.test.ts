import { describe, expect, it } from 'vitest';
import { zoomPanelLayout } from './zoom-layout';

const editor = { history: true };

describe('zoomPanelLayout', () => {
  it('is one bar where all of it fits beside the toolbar', () => {
    expect(zoomPanelLayout({ ...editor, room: 400, boardWidth: 1400 })).toEqual({ kind: 'full' });
  });

  it('folds where it would reach the toolbar: a bar over it when wide, a list when narrow', () => {
    expect(zoomPanelLayout({ ...editor, room: 150, boardWidth: 900 })).toEqual({
      kind: 'folded',
      opens: 'row',
    });
    expect(zoomPanelLayout({ ...editor, room: 150, boardWidth: 700 })).toEqual({
      kind: 'folded',
      opens: 'list',
    });
  });

  it('needs less room for a viewer, who has no undo or redo', () => {
    expect(zoomPanelLayout({ history: false, room: 160, boardWidth: 900 }).kind).toBe('full');
  });
});
