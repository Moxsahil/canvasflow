import { renderToString } from 'react-dom/server';
import { afterAll, describe, expect, it } from 'vitest';
import {
  buildFlowGraph,
  choicesForRound,
  createArrow,
  createDiamond,
  createRectangle,
  stageFlow,
  type ArrowShape,
  type FlowChoices,
  type Shape,
} from '@canvasflow/canvas-engine';
import { flowArrows } from './flow-arrows';
import { FlowSteps } from './FlowSteps';
import type { FlowPlayheadStore } from './useFlowMode';

// An arrow's words are measured on a canvas, which this environment does not
// have: a stand-in that makes every character half as wide as the font is tall.
const realOffscreenCanvas = globalThis.OffscreenCanvas;
globalThis.OffscreenCanvas = class {
  getContext() {
    return {
      font: '10px sans-serif',
      measureText(this: { font: string }, text: string) {
        return { width: text.length * parseFloat(this.font) * 0.5 };
      },
    };
  }
} as never;
afterAll(() => {
  globalThis.OffscreenCanvas = realOffscreenCanvas;
});

const noop = () => {};

const box = (id: string, label: string): Shape =>
  createRectangle({ id, x: 0, y: 0, width: 100, height: 50, seed: 1, label });

function arrow(id: string, from: string | null, to: string, label = ''): ArrowShape {
  return createArrow({
    id,
    x: 0,
    y: 0,
    points: [
      [0, 0],
      [100, 0],
    ],
    seed: 1,
    label,
    startBinding: from ? { shapeId: from, anchor: { x: 0.5, y: 0.5 }, precise: true } : null,
    endBinding: { shapeId: to, anchor: { x: 0.5, y: 0.5 }, precise: true },
  });
}

/**
 * Requests come in, a decision sends them to the cache and a log, or to the
 * database.
 */
const shapes: Shape[] = [
  box('api', 'API'),
  createDiamond({ id: 'hit', x: 0, y: 0, width: 80, height: 80, label: 'Cached?' }),
  box('cache', 'Cache'),
  box('log', 'Log'),
  box('db', 'Database'),
  arrow('in', null, 'api'),
  arrow('ask', 'api', 'hit'),
  arrow('yes', 'hit', 'cache', 'Yes'),
  arrow('yes-log', 'hit', 'log', 'yes'),
  arrow('no', 'hit', 'db', 'No'),
];

function steps({
  round = 0,
  stage = -1,
  kept = new Map(),
  broken = [],
}: { round?: number; stage?: number; kept?: FlowChoices; broken?: string[] } = {}) {
  const graph = buildFlowGraph(shapes);
  const byId = new Map(shapes.map((shape) => [shape.id, shape]));
  const playhead: FlowPlayheadStore = {
    get: () => ({ round, stage }),
    set: noop,
    subscribe: () => noop,
  };
  return renderToString(
    <FlowSteps
      graph={graph}
      waveFor={(each) => stageFlow(graph, new Set(broken), choicesForRound(graph, kept, each))}
      kept={kept}
      arrows={flowArrows(graph, byId)}
      shapesById={byId}
      playhead={playhead}
      onGoTo={noop}
      onNextAnswer={noop}
      belowTopRow={false}
      place={null}
      boardWidth={1440}
      phone={false}
    />,
  );
}

/** The words a rendering shows: what stands between its tags, run together. */
const text = (html: string) => [...html.matchAll(/>([^<]*)</g)].map((match) => match[1]).join('');

describe('FlowSteps smoke', () => {
  it('writes out each step in order, by the words on the shapes and arrows', () => {
    const html = text(steps());
    expect(html).toContain('1Outside → API');
    expect(html).toContain('2API → Cached?');
    expect(html).toContain('3Cached? → Cache · Yes');
    expect(html).not.toContain('Database');
  });

  it('goes down every arrow of the answer taken', () => {
    expect(text(steps())).toContain('Cached? → Log · yes');
  });

  it('takes the answers in turn, round by round', () => {
    const html = text(steps({ round: 1 }));
    expect(html).toContain('3Cached? → Database · No');
    expect(html).not.toContain('→ Cache ·');
    expect(text(steps({ round: 2 }))).toContain('Cached? → Cache · Yes');
  });

  it('says whether a decision takes turns or is kept, once a step', () => {
    const turns = steps();
    expect(turns.match(/data-testid="flow-next-answer"/g)).toHaveLength(1);
    expect(turns).toContain('aria-label="Next answer · Its answers take turns"');
    expect(turns).toContain('lucide-repeat');
    const kept = steps({ kept: new Map([['hit', 'no']]) });
    expect(text(kept)).toContain('Cached? → Database · No');
    expect(kept).toContain('aria-label="Next answer · Kept on “No”"');
    expect(kept).toContain('lucide-pin');
  });

  it('lights the step the flow is on', () => {
    expect(steps({ stage: 1 })).toMatch(/aria-current="step"[^>]*>.*API → Cached\?/);
    expect(steps()).not.toContain('aria-current');
  });

  it('marks a broken arrow’s step', () => {
    expect(text(steps({ broken: ['ask'] }))).toContain('API → Cached? · broken');
  });
});
