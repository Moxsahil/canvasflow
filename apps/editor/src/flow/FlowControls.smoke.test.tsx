import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { FlowWave } from '@canvasflow/canvas-engine';
import { TooltipProvider } from '@/components/ui/tooltip';
import { FlowButton } from './FlowButton';
import { FlowControls } from './FlowControls';

const noop = () => {};

type Overrides = Partial<Parameters<typeof FlowControls>[0]> & {
  /** What the round the flow is on has broken and stopped. */
  brokenArrows?: number;
  quietHops?: number;
};

const controls = ({ brokenArrows = 0, quietHops = 0, ...overrides }: Overrides = {}) =>
  renderToString(
    <TooltipProvider>
      <FlowControls
        playing
        speed={1}
        waveFor={() => ({ hops: [], stages: 1, period: 1.8, brokenArrows, quietHops }) as FlowWave}
        playhead={{ get: () => ({ round: 0, stage: -1 }), set: noop, subscribe: () => noop }}
        onTogglePlaying={noop}
        onSpeed={noop}
        onRepairAll={noop}
        faultedBoxes={0}
        hasDecisions={false}
        onStepBy={noop}
        stepsOpen={false}
        onToggleSteps={noop}
        loadTest={false}
        onToggleLoadTest={noop}
        compact={false}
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

  it('counts the boxes a load test is making fail, and offers to repair them', () => {
    const html = controls({ faultedBoxes: 2 });
    expect(html).toContain('2 boxes made to fail');
    expect(html).toContain('Repair all');
    expect(controls({ brokenArrows: 1, faultedBoxes: 1, quietHops: 2 })).toContain(
      '1 arrow broken · 1 box made to fail · 2 paths stopped',
    );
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

  it('steps back and on either side of play, and opens the list of steps', () => {
    const html = controls();
    expect(html).toContain('aria-label="Previous step"');
    expect(html).toContain('aria-label="Next step"');
    expect(html).toMatch(/aria-pressed="false"[^>]*data-testid="flow-steps-toggle"/);
    expect(controls({ stepsOpen: true })).toMatch(
      /aria-pressed="true"[^>]*data-testid="flow-steps-toggle"/,
    );
  });

  it('folds the speeds into one button on a phone, and keeps only marks', () => {
    const html = controls({ compact: true, speed: 2, brokenArrows: 1 });
    expect(html).not.toContain('data-testid="flow-speed-1"');
    expect(html).toMatch(/aria-label="Speed 2×"[^>]*data-testid="flow-speed"/);
    expect(html).toContain('aria-label="Steps"');
    expect(html).toContain('aria-label="Repair all"');
    expect(html).not.toContain('Repair all</');
  });

  it('says a diamond switches its way when the board has one', () => {
    expect(controls({ hasDecisions: true })).toContain(
      'Click an arrow to break it, or a diamond to pick its answer',
    );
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
    // The other word, which keeps it as wide while it plays.
    expect(html).toContain('data-other="Stop"');
    expect(html).toContain('lucide-play');
    expect(html).toContain('title="Play the flow"');
    expect(html).toContain('aria-pressed="false"');
  });

  it('says Stop, with the stop mark, while it plays', () => {
    const html = button(true);
    expect(html).toContain('<span>Stop</span>');
    expect(html).toContain('data-other="Play"');
    expect(html).toContain('lucide-square');
    expect(html).toContain('title="Stop the flow"');
    expect(html).toContain('aria-pressed="true"');
  });
});
