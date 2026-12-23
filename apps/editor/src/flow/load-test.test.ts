import { describe, expect, it } from 'vitest';
import {
  buildFlowGraph,
  buildSimModel,
  createArrow,
  createDiamond,
  createRectangle,
  startSim,
  stepSim,
  type Shape,
} from '@canvasflow/canvas-engine';
import { fieldsFor } from './FlowBoxPanel';
import { carryOver, sharesFromKept } from './useLoadTest';

const box = (id: string, label: string): Shape =>
  createRectangle({ id, x: 0, y: 0, width: 100, height: 50, seed: 1, label });
const link = (id: string, from: string, to: string, label = ''): Shape =>
  createArrow({
    id,
    x: 0,
    y: 0,
    points: [
      [0, 0],
      [100, 0],
    ],
    label,
    startBinding: { shapeId: from, anchor: { x: 0.5, y: 0.5 }, precise: true },
    endBinding: { shapeId: to, anchor: { x: 0.5, y: 0.5 }, precise: true },
  });

describe('sharesFromKept', () => {
  const graph = buildFlowGraph([
    box('users', 'Users'),
    createDiamond({ id: 'd', x: 0, y: 0, width: 80, height: 80, label: 'Paid?' }),
    box('ship', 'Ship'),
    box('remind', 'Remind'),
    link('u-d', 'users', 'd'),
    link('yes', 'd', 'ship', 'yes'),
    link('no', 'd', 'remind', 'no'),
  ]);

  it('sends everything down the answer a decision is kept on', () => {
    expect(sharesFromKept(graph, new Map([['d', 'no']])).get('d')).toEqual(
      new Map([
        ['yes', 0],
        ['no', 1],
      ]),
    );
  });

  it('leaves a decision taking turns to split its traffic evenly', () => {
    expect(sharesFromKept(graph, new Map()).size).toBe(0);
    expect(sharesFromKept(graph, new Map([['d', 'maybe']])).size).toBe(0);
  });
});

describe('carryOver', () => {
  it('keeps what was running, and starts anything new from nothing', () => {
    const shapes = [box('users', 'Users'), box('api', 'API'), link('u-a', 'users', 'api')];
    const byId = (all: Shape[]) => new Map(all.map((shape) => [shape.id, shape]));
    const before = buildSimModel(buildFlowGraph(shapes), byId(shapes), new Map());
    let state = startSim(before);
    const inputs = {
      traffic: 1,
      broken: new Set<string>(),
      down: new Set<string>(),
      shares: new Map(),
      seed: 1,
    };
    for (let i = 0; i < 20; i++) state = stepSim(before, state, inputs);

    const grown = [...shapes, box('db', 'Postgres'), link('a-d', 'api', 'db')];
    const after = buildSimModel(buildFlowGraph(grown), byId(grown), new Map());
    const carried = carryOver(after, state);
    expect(carried.nodes.get('api')).toBe(state.nodes.get('api'));
    expect(carried.nodes.get('db')).toMatchObject({ arriving: 0, backlog: 0 });
    expect(carried.hops.get('a-d')).toEqual({ sent: 0, failure: 0 });
    // And the next step runs on it.
    expect(() => stepSim(after, carried, inputs)).not.toThrow();
  });
});

describe('fieldsFor', () => {
  it('asks where traffic starts how much it sends, and anything that calls out how long it waits', () => {
    expect(fieldsFor('client', true, true)).toEqual(['rate', 'timeoutMs', 'retries']);
  });

  it('asks a cache how much it answers itself, and the last stop nothing about waiting', () => {
    expect(fieldsFor('cache', false, true)).toContain('hitRate');
    expect(fieldsFor('database', false, false)).toEqual([
      'capacity',
      'replicas',
      'latencyMs',
      'queueLimit',
      'errorRate',
    ]);
  });
});
