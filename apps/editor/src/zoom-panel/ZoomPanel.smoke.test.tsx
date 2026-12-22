import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ZoomPanel } from './ZoomPanel';

const noop = () => {};

function render(props: Partial<Parameters<typeof ZoomPanel>[0]> = {}) {
  return renderToString(
    <TooltipProvider>
      <ZoomPanel
        zoom={1}
        syncStatus="connected"
        onZoomIn={noop}
        onZoomOut={noop}
        onResetZoom={noop}
        onZoomToFit={noop}
        {...props}
      />
    </TooltipProvider>,
  );
}

/** The opening tag of the `<button>` carrying `aria-label`, attribute order aside. */
function buttonTag(html: string, label: string): string {
  const tag = html
    .split('<button')
    .map((part) => part.slice(0, part.indexOf('>')))
    .find((part) => part.includes(`aria-label="${label}"`));
  return tag ?? '';
}

describe('ZoomPanel smoke', () => {
  it('renders a toolbar with the zoom readout', () => {
    const html = render();
    expect(html).toContain('role="toolbar"');
    expect(html).toContain('100%');
  });

  it('makes the readout itself the reset control', () => {
    const html = render({ zoom: 2 });
    // Reset has no button of its own any more, so the percentage has to be the
    // thing that carries both the label and the reading.
    expect(buttonTag(html, 'Reset zoom to 100%, currently 200%')).not.toBe('');
    expect(html).toContain('>200%</button>');
  });

  it('leaves the theme picker to the sidebar', () => {
    const html = render();
    expect(html).not.toContain('Light mode');
    expect(html).not.toContain('Dark mode');
  });

  it('orients separators vertically inside a horizontal toolbar', () => {
    expect(
      render({ history: { canUndo: true, canRedo: true, onUndo: () => {}, onRedo: () => {} } }),
    ).toContain('data-orientation="vertical"');
  });

  it('disables zoom out at the minimum and zoom in at the maximum', () => {
    expect(buttonTag(render({ zoom: 0.1 }), 'Zoom out')).toContain('disabled=""');
    expect(buttonTag(render({ zoom: 5 }), 'Zoom in')).toContain('disabled=""');
    expect(buttonTag(render({ zoom: 1 }), 'Zoom out')).not.toContain('disabled=""');
    expect(buttonTag(render({ zoom: 1 }), 'Zoom in')).not.toContain('disabled=""');
  });

  it('folds to the zoom level alone where the whole panel would reach the toolbar', () => {
    const html = render({
      layout: { kind: 'folded', opens: 'row' },
      history: { canUndo: true, canRedo: true, onUndo: noop, onRedo: noop },
    });
    expect(html).toContain('data-testid="zoom-folded"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('>100%</span>');
    // Folded shut, nothing else is drawn until it opens.
    expect(html).not.toContain('aria-label="Undo"');
  });

  it('offers zoom to fit beside zoom in', () => {
    expect(buttonTag(render(), 'Zoom to fit')).not.toBe('');
  });
});
