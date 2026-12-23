import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  buildFlowGraph,
  buildSimModel,
  createArrow,
  createRectangle,
  findBreakingPoint,
  runSim,
  simTotals,
  withFaults,
  type Shape,
  type SimFaults,
  type SimFinding,
} from '@canvasflow/canvas-engine';
import { FlowBoxPanel } from './FlowBoxPanel';
import { FlowChecks } from './FlowChecks';
import { FlowResults, VerdictView } from './FlowResults';
import { createLoadHistory, STEPS_PER_POINT } from './load-history';
import { LoadBadges } from './LoadBadges';
import { LoadBar } from './LoadBar';
import { LoadTimeline } from './LoadTimeline';
import type { LoadFrame, LoadStore } from './useLoadTest';

const noop = () => {};

const box = (id: string, label: string, x: number): Shape =>
  createRectangle({ id, x, y: 0, width: 100, height: 50, seed: 1, label });
const link = (id: string, from: string, to: string): Shape =>
  createArrow({
    id,
    x: 0,
    y: 0,
    points: [
      [0, 0],
      [100, 0],
    ],
    startBinding: { shapeId: from, anchor: { x: 1, y: 0.5 }, precise: true },
    endBinding: { shapeId: to, anchor: { x: 0, y: 0.5 }, precise: true },
  });

/**
 * Users → API → Postgres, run until it settles at `traffic` times what the
 * users send, with these faults tried and this much of a spike to go.
 */
function running(traffic: number, faults: SimFaults = new Map(), spikeLeft = 0) {
  const shapes = [
    box('users', 'Users', 0),
    box('api', 'API', 200),
    box('db', 'Postgres', 400),
    link('u-a', 'users', 'api'),
    link('a-d', 'api', 'db'),
  ];
  const shapesById = new Map(shapes.map((shape) => [shape.id, shape]));
  const model = buildSimModel(
    buildFlowGraph(shapes),
    shapesById,
    new Map([['api', { capacity: 5000 }]]),
  );
  const tried = withFaults(model, faults);
  const state = runSim(
    tried.model,
    { traffic, broken: new Set(), down: tried.down, shares: new Map(), seed: 1 },
    20,
  );
  const frame: LoadFrame = {
    model: tried.model,
    state,
    totals: simTotals(tried.model, state),
    faulted: tried.faulted,
    spikeLeft,
  };
  const store: LoadStore = { get: () => frame, subscribe: () => noop };
  return { shapesById, model, store };
}

const camera = { x: -50, y: -100, zoom: 1 };
const board = { width: 1200, height: 800 };

describe('LoadBar smoke', () => {
  it('says how the system is doing, and what holds it up once something does', () => {
    const calm = running(1);
    const calmBar = renderToString(
      <LoadBar
        store={calm.store}
        shapesById={calm.shapesById}
        traffic={1}
        onTraffic={noop}
        onToggleSpike={noop}
        findings={[]}
        checksOpen={false}
        onToggleChecks={noop}
        resultsOpen={false}
        onToggleResults={noop}
      />,
    );
    expect(calmBar).toContain('coming in');
    expect(calmBar).toContain('100%');
    expect(calmBar).toContain('none');
    expect(calmBar).toContain('0 checks');

    const busy = running(10);
    const findings: SimFinding[] = [
      { code: 'over-capacity', severity: 'problem', shapeId: 'db', value: 900, limit: 300 },
    ];
    const busyBar = renderToString(
      <LoadBar
        store={busy.store}
        shapesById={busy.shapesById}
        traffic={10}
        onTraffic={noop}
        onToggleSpike={noop}
        findings={findings}
        checksOpen
        onToggleChecks={noop}
        resultsOpen
        onToggleResults={noop}
      />,
    );
    expect(busyBar).toContain('Postgres');
    expect(busyBar).toContain('1 check');
    expect(busyBar).toMatch(/aria-pressed="true"[^>]*data-testid="load-checks"/);
    expect(calmBar).toContain('Results');
    expect(calmBar).toMatch(/aria-pressed="false"[^>]*data-testid="load-results"/);
    expect(busyBar).toMatch(/aria-pressed="true"[^>]*data-testid="load-results"/);
  });

  it('offers a traffic spike, and counts down the one going', () => {
    const bar = (spikeLeft: number) => {
      const { store, shapesById } = running(1, new Map(), spikeLeft);
      return renderToString(
        <LoadBar
          store={store}
          shapesById={shapesById}
          traffic={1}
          onTraffic={noop}
          onToggleSpike={noop}
          findings={[]}
          checksOpen={false}
          onToggleChecks={noop}
          resultsOpen={false}
          onToggleResults={noop}
        />,
      );
    };
    expect(bar(0)).toContain('Traffic spike');
    expect(bar(0)).toContain('5× the traffic for 10 seconds');
    expect(bar(0)).toMatch(/aria-pressed="false"[^>]*data-testid="load-spike"/);
    expect(bar(6.3)).toContain('Spike · 7 s left');
    expect(bar(6.3)).toMatch(/aria-pressed="true"[^>]*data-testid="load-spike"/);
  });
});

describe('LoadBadges smoke', () => {
  it('puts how each box is doing under it, with where traffic starts saying what comes back', () => {
    const { store, shapesById } = running(10);
    const html = renderToString(
      <LoadBadges
        store={store}
        shapesById={shapesById}
        camera={camera}
        board={board}
        onOpen={noop}
      />,
    );
    expect(html.match(/data-testid="load-badge"/g)).toHaveLength(3);
    expect(html).toMatch(/data-shape-id="db" data-health="overloaded"/);
    expect(html).toMatch(/data-shape-id="users" data-health="overloaded"/);
    expect(html).toContain('answered');
    expect(html).toContain('fail');
  });

  it('marks a box being made to fail, apart from one failing under the load', () => {
    const { store, shapesById } = running(1, new Map([['db', new Set(['off'] as const)]]));
    const html = renderToString(
      <LoadBadges
        store={store}
        shapesById={shapesById}
        camera={camera}
        board={board}
        onOpen={noop}
      />,
    );
    expect(html).toMatch(/data-shape-id="db" data-health="down" data-faulted=""/);
    expect(html).toContain('Made to fail on purpose');
    expect(html).not.toMatch(/data-shape-id="api"[^>]*data-faulted/);
  });

  it('shows nothing zoomed too far out to read', () => {
    const { store, shapesById } = running(1);
    expect(
      renderToString(
        <LoadBadges
          store={store}
          shapesById={shapesById}
          camera={{ ...camera, zoom: 0.2 }}
          board={board}
          onOpen={noop}
        />,
      ),
    ).toBe('');
  });
});

describe('FlowChecks smoke', () => {
  it('says each finding in plain words, by the names on the boxes', () => {
    const { shapesById } = running(1);
    const html = renderToString(
      <FlowChecks
        findings={[
          { code: 'over-capacity', severity: 'problem', shapeId: 'db', value: 900, limit: 300 },
          { code: 'single-point-of-failure', severity: 'warning', shapeId: 'db' },
          {
            code: 'timeout-too-short',
            severity: 'warning',
            shapeId: 'db',
            otherShapeId: 'api',
            value: 1500,
            limit: 1000,
          },
        ]}
        shapesById={shapesById}
        onOpen={noop}
        belowTopRow={false}
        place={null}
        boardWidth={1440}
        phone={false}
      />,
    );
    expect(html).toContain('Postgres is sent 900 requests a second but handles 300.');
    expect(html).toContain('Only one copy of Postgres, and every request goes through it.');
    expect(html).toContain('Postgres takes 1,500 ms, but API gives up after 1,000 ms.');
  });

  it('says when there is nothing to warn about', () => {
    expect(
      renderToString(
        <FlowChecks
          findings={[]}
          shapesById={new Map()}
          onOpen={noop}
          belowTopRow={false}
          place={null}
          boardWidth={1440}
          phone={false}
        />,
      ),
    ).toContain('Nothing to warn about');
  });
});

describe('FlowBoxPanel smoke', () => {
  const panel = (canEdit: boolean, shapeId = 'db', faults: SimFaults = new Map()) => {
    const { shapesById, model, store } = running(1, faults);
    return renderToString(
      <FlowBoxPanel
        shapeId={shapeId}
        shapesById={shapesById}
        model={model}
        store={store}
        canEdit={canEdit}
        onChange={noop}
        onReset={noop}
        faults={faults}
        onToggleFault={noop}
        onClose={noop}
        belowTopRow={false}
        place={null}
        boardWidth={1440}
        phone={false}
      />,
    );
  };

  it('shows a box’s kind, guessed from its words, and the numbers its kind runs on', () => {
    const html = panel(true);
    expect(html).toContain('Postgres');
    expect(html).toContain('aria-label="Type: Database"');
    expect(html).toContain('Handles per second, each copy');
    expect(html).toContain('value="300"');
    expect(html).toContain('Back to defaults');
    expect(html).not.toContain('Gives up after');
  });

  it('asks where traffic starts how much it sends', () => {
    expect(panel(true, 'users')).toContain('Sends per second');
  });

  it('lets someone who can only look see the settings, not change them', () => {
    const html = panel(false);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Type: Database"/);
    expect(html).not.toContain('Back to defaults');
  });

  it('offers what can go wrong with a box, marking what is being tried', () => {
    const html = panel(true, 'db', new Map([['db', new Set(['slow'] as const)]]));
    expect(html).toContain('What if');
    expect(html).toContain('Make it 10× slower');
    expect(html).toContain('Fail 20% of requests');
    // One copy and no cache: nothing of either to lose.
    expect(html).not.toContain('flow-fault-fewerCopies');
    expect(html).not.toContain('flow-fault-coldCache');
    expect(html).toMatch(/aria-pressed="true"[^>]*data-testid="flow-fault-slow"/);
    expect(html).toMatch(/aria-pressed="false"[^>]*data-testid="flow-fault-off"/);
  });

  it('lets someone who can only look try what goes wrong too, but not where traffic starts', () => {
    expect(panel(false)).toMatch(
      /<button type="button" aria-pressed="false"[^>]*data-testid="flow-fault-off"/,
    );
    expect(panel(true, 'users')).not.toContain('flow-box-faults');
  });
});

describe('FlowResults smoke', () => {
  const system = () => {
    const { model, store, shapesById } = running(1);
    const inputs = {
      traffic: 1,
      broken: new Set<string>(),
      down: new Set<string>(),
      shares: new Map(),
      seed: 1,
    };
    return { model, store, shapesById, inputs };
  };

  it('says it is working out the breaking point, before it has', () => {
    const { model, store, shapesById, inputs } = system();
    const html = renderToString(
      <FlowResults
        designed={{ model, inputs }}
        tried={null}
        store={store}
        history={createLoadHistory()}
        traffic={1}
        shapesById={shapesById}
        onOpen={noop}
        onCopy={noop}
        belowTopRow={false}
        place={null}
        boardWidth={1200}
        phone={false}
      />,
    );
    expect(html).toContain('Results');
    expect(html).toContain('Working it out…');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('Last 60 seconds');
    expect(html).toContain('Fills in as the test runs');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*data-testid="flow-results-copy"/);
  });

  it('says where the system breaks, and names what gives way first and after it', () => {
    const { model, shapesById, inputs } = system();
    const point = findBreakingPoint(model, inputs);
    const html = renderToString(
      <VerdictView
        point={point}
        shapesById={shapesById}
        onOpen={noop}
        heading={null}
        testId="flow-results-designed"
      />,
    );
    expect(html).toContain('data-kind="breaks"');
    expect(html).toMatch(/Breaks at about 3(\.\d)?× your traffic/);
    expect(html).toMatch(/About 3\d0 requests a second/);
    expect(html).toMatch(/data-shape-id="db"[^>]*>.*Postgres runs out of room first/);
    expect(html).not.toContain('<h3');
  });
});

describe('LoadTimeline smoke', () => {
  it('draws the last minute, marks what was done, and reads out where it is now', () => {
    const history = createLoadHistory();
    for (let second = 1; second <= 50; second++) {
      history.record(second * STEPS_PER_POINT, {
        offered: 100,
        availability: second > 10 ? 0.6 : 1,
        latencyMs: 40,
        p95Ms: second > 10 ? 900 : 120,
        bottleneck: null,
      });
    }
    history.mark({ step: 10 * STEPS_PER_POINT, kind: 'spike' });
    // Too close to the spike for both names: its line shows, its name not.
    history.mark({ step: 14 * STEPS_PER_POINT, kind: 'fault' });
    history.mark({ step: 35 * STEPS_PER_POINT, kind: 'traffic', traffic: 2 });
    const html = renderToString(<LoadTimeline history={history} />);
    expect(html).toMatch(/data-testid="load-answered"/);
    expect(html).toMatch(/data-testid="load-slowest"/);
    expect(html).toMatch(/data-testid="load-answered-value"[^>]*>60%/);
    expect(html).toMatch(/data-testid="load-slowest-value"[^>]*>900 ms/);
    expect(html.match(/data-mark="spike"/g)).toHaveLength(2);
    expect(html.match(/data-mark="fault"/g)).toHaveLength(2);
    expect(html.match(/data-testid="load-mark-name"[^>]*>[^<]*</g)).toEqual([
      expect.stringContaining('>Spike<'),
      expect.stringContaining('>Traffic 2×<'),
    ]);
    expect(html).toContain('60 s ago');
    expect(html).toContain('as few as 60% were answered');
  });
});
