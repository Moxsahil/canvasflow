import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { FlowButton } from './FlowButton';
import { FlowControls } from './FlowControls';

const noop = () => {};

const controls = (overrides: Partial<Parameters<typeof FlowControls>[0]> = {}) =>
  renderToString(
    <TooltipProvider>
      <FlowControls
        playing
        speed={1}
        brokenArrows={0}
        quietHops={0}
        onTogglePlaying={noop}
        onSpeed={noop}
        onRepairAll={noop}
        belowTopRow={false}
        {...overrides}
      />
    </TooltipProvider>,
  );

describe('FlowControls smoke', () => {
  it('says what a click does while nothing is broken, with nothing to repair', () => {
    const html = controls();
    expect(html).toContain('Click an arrow to break or repair it');
    expect(html).not.toContain('Repair all');
  });

  it('offers pause while playing and play while paused', () => {
    expect(controls()).toContain('aria-label="Pause"');
    expect(controls({ playing: false })).toContain('aria-label="Play"');
  });

  it('marks the speed in use, out of four', () => {
    const html = controls({ speed: 2 });
    expect(html.match(/data-testid="flow-speed-/g)).toHaveLength(4);
    expect(html).toMatch(/aria-pressed="true"[^>]*data-testid="flow-speed-2"/);
    expect(html).toMatch(/aria-pressed="false"[^>]*data-testid="flow-speed-1"/);
  });

  it('counts what is broken and stopped, and offers to repair it', () => {
    expect(controls({ brokenArrows: 1 })).toContain('1 arrow broken');
    const html = controls({ brokenArrows: 2, quietHops: 3 });
    expect(html).toContain('2 arrows broken · 3 paths stopped');
    expect(html).toContain('Repair all');
  });

  it('stands at the top of the board, under the top row where that runs across it', () => {
    expect(controls()).toMatch(/class="[^"]*\btop-4\b/);
    expect(controls({ belowTopRow: true })).toMatch(/class="[^"]*\btop-16\b/);
  });

  it('has a stop of its own only when it is given one', () => {
    expect(controls()).not.toContain('data-testid="flow-stop"');
    expect(controls({ onStop: noop })).toContain('aria-label="Stop the flow"');
  });
});

describe('FlowButton smoke', () => {
  const button = (playing: boolean) =>
    renderToString(<FlowButton playing={playing} onToggle={noop} />);

  it('says Play, with the play mark, until the flow plays', () => {
    const html = button(false);
    expect(html).toContain('<span>Play</span>');
    expect(html).toContain('lucide-play');
    expect(html).toContain('title="Play the flow"');
    expect(html).toContain('aria-pressed="false"');
  });

  it('says Stop, with the stop mark, while it plays', () => {
    const html = button(true);
    expect(html).toContain('<span>Stop</span>');
    expect(html).toContain('lucide-square');
    expect(html).toContain('title="Stop the flow"');
    expect(html).toContain('aria-pressed="true"');
  });
});
