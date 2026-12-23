import { describe, expect, it } from 'vitest';
import {
  buildFlowGraph,
  buildSimModel,
  createArrow,
  createRectangle,
  findBreakingPoint,
  type Shape,
  type SimInputs,
} from '@canvasflow/canvas-engine';
import { t } from '../i18n';
import { explainRequest, fixOf, testFixes, withFixes } from './explain-request';

const box = (id: string, label: string): Shape =>
  createRectangle({ id, x: 0, y: 0, width: 100, height: 50, seed: 1, label });

const link = (id: string, from: string, to: string, label?: string): Shape =>
  createArrow({
    id,
    x: 0,
    y: 0,
    points: [
      [0, 0],
      [100, 0],
    ],
    seed: 1,
    label,
    startBinding: { shapeId: from, anchor: { x: 1, y: 0.5 }, precise: true },
    endBinding: { shapeId: to, anchor: { x: 0, y: 0.5 }, precise: true },
  });

/** Users → API → Postgres: Postgres gives way at about 3×, the API after it at about 4×. */
const shapes = [
  box('users', 'Users'),
  box('api', 'API'),
  box('db', 'Postgres'),
  link('u-a', 'users', 'api'),
  link('a-d', 'api', 'db', 'reads'),
];
const shapesById = new Map(shapes.map((shape) => [shape.id, shape]));
const graph = buildFlowGraph(shapes);
const model = buildSimModel(graph, shapesById, new Map());
const inputs: SimInputs = {
  traffic: 1,
  broken: new Set(),
  down: new Set(),
  shares: new Map(),
  seed: 1,
};
const designed = findBreakingPoint(model, inputs);

const built = () =>
  explainRequest({
    boardId: 'board',
    locale: 'en',
    model,
    graph,
    shapesById,
    traffic: 2,
    now: { offered: 200, availability: 1, latencyMs: 70, p95Ms: 210, bottleneck: null },
    designed,
    tried: null,
    faults: new Map(),
    broken: new Set(),
    t,
  })!;

describe('explainRequest', () => {
  it('sends the boxes by short keys, with their kinds and settings, and the arrows between them', () => {
    const { request, shapeOf } = built();
    expect(request.boxes.map((each) => [each.key, each.name, each.kind])).toEqual([
      ['b1', 'Users', 'client'],
      ['b2', 'API', 'service'],
      ['b3', 'Postgres', 'database'],
    ]);
    expect(request.boxes[2]!.settings).toMatchObject({ capacity: 300, replicas: 1 });
    expect(request.arrows).toEqual([
      { from: 'b1', to: 'b2' },
      { from: 'b2', to: 'b3', label: 'reads' },
    ]);
    expect(shapeOf.get('b3')).toBe('db');
    expect(request.traffic).toBe(2);
    expect(request.now).toEqual({ answered: 1, averageMs: 70, p95Ms: 210 });
    expect(request.designed).toMatchObject({ kind: 'breaks', first: 'b3' });
    expect(request.tried).toBeUndefined();
  });

  it('sends what is made to fail by the same keys', () => {
    const { request } = explainRequest({
      boardId: 'board',
      locale: 'en',
      model,
      graph,
      shapesById,
      traffic: 1,
      now: null,
      designed,
      tried: { kind: 'already', answered: 0 },
      faults: new Map([['db', new Set(['off'] as const)]]),
      broken: new Set(['u-a']),
      t,
    })!;
    expect(request.tried).toEqual({
      breaking: { kind: 'already', answered: 0 },
      faults: [{ box: 'b3', faults: ['off'] }],
      brokenArrows: 1,
    });
  });
});

describe('fixOf', () => {
  it('maps a change back to its box, with what the setting is now', () => {
    expect(
      fixOf({ t: 'fix', box: 'b3', setting: 'replicas', value: 2, text: 'A second copy' }, built()),
    ).toEqual({ shapeId: 'db', setting: 'replicas', from: 1, value: 2, text: 'A second copy' });
    expect(
      fixOf({ t: 'fix', box: 'b9', setting: 'replicas', value: 2, text: 'A copy' }, built()),
    ).toBeNull();
    expect(fixOf({ t: 'why', text: 'Postgres is full.' }, built())).toBeNull();
  });
});

describe('testFixes', () => {
  const fix = (shapeId: string, value: number) =>
    ({ shapeId, setting: 'replicas', from: null, value, text: '' }) as const;

  it('runs each change on its own and all together, and says which help', () => {
    const { each, together } = testFixes({
      graph,
      shapesById,
      overrides: new Map(),
      inputs,
      baseline: designed,
      fixes: [fix('db', 2), fix('api', 3)],
    });
    // A second Postgres moves the limit on to the API, at about 4×.
    expect(each[0]!.helps).toBe(true);
    expect(each[0]!.point).toMatchObject({ kind: 'breaks' });
    // More API alone does nothing while Postgres is full.
    expect(each[1]!.helps).toBe(false);
    // Both: the API's 600 and Postgres's 600, about 6×.
    expect(together?.kind).toBe('breaks');
    if (together?.kind === 'breaks' && each[0]!.point.kind === 'breaks') {
      expect(together.at).toBeGreaterThan(each[0]!.point.at * 1.2);
    }
  });

  it('leaves out a together that goes no further than one alone', () => {
    const { together } = testFixes({
      graph,
      shapesById,
      overrides: new Map(),
      inputs,
      baseline: designed,
      fixes: [fix('db', 2), fix('users', 1)],
    });
    expect(together).toBeNull();
  });

  it('puts changes on top of the board’s own settings', () => {
    expect(withFixes(new Map([['db', { capacity: 500 }]]), [fix('db', 2), fix('api', 3)])).toEqual(
      new Map([
        ['db', { capacity: 500, replicas: 2 }],
        ['api', { replicas: 3 }],
      ]),
    );
  });
});
