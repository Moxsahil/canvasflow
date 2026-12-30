import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Tool } from '../tools/tool';
import { RandomColorsButton } from './RandomColorsButton';

const render = (activeTool: Tool, on = false) =>
  renderToString(<RandomColorsButton activeTool={activeTool} on={on} onToggle={() => {}} />);

describe('RandomColorsButton', () => {
  it('shows for the tools that take a random colour, and no others', () => {
    for (const tool of ['rectangle', 'geo', 'arrow', 'note', 'sketch'] as Tool[]) {
      expect(render(tool), tool).toContain('<button');
    }
    for (const tool of ['select', 'hand', 'freehand', 'text', 'frame'] as Tool[]) {
      expect(render(tool), tool).toBe('');
    }
  });

  it('says which way it is set', () => {
    expect(render('rectangle', true)).toContain('aria-pressed="true"');
    expect(render('rectangle')).toContain('aria-pressed="false"');
  });
});
