import { describe, expect, it } from 'vitest';
import {
  buildFlowGraph,
  buildSimModel,
  createArrow,
  createDiamond,
  createRectangle,
  type FaultKind,
  type Shape,
  type SimFaults,
} from '@canvasflow/canvas-engine';
import { t } from '../i18n';
import {
  compareResults,
  describeSetup,
  goneFrom,
  measureScenario,
  resultLine,
  sameSetup,
  type ScenarioResult,
  type ScenarioSetup,
} from './flow-scenarios';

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

/** Users → API → Postgres, as each kind starts: Postgres gives way at about 3×. */
const shapes = [
  box('users', 'Users'),
  box('api', 'API'),
  box('db', 'Postgres'),
  link('u-a', 'users', 'api'),
  link('a-d', 'api', 'db'),
];
const shapesById = new Map(shapes.map((shape) => [shape.id, shape]));
const graph = buildFlowGraph(shapes);
const model = buildSimModel(graph, shapesById, new Map());

const faults = (entries: Array<[string, FaultKind[]]>): SimFaults =>
  new Map(entries.map(([id, kinds]) => [id, new Set(kinds)]));

const setup = (extra: Partial<ScenarioSetup> = {}): ScenarioSetup => ({
  traffic: 1,
  faults: new Map(),
  broken: new Set(),
  kept: new Map(),
  ...extra,
});

const found = (extra: Partial<ScenarioResult> = {}): ScenarioResult => ({
  answered: 1,
  p95Ms: 200,
  verdict: 'breaks',
  at: 3,
  firstOut: 'db',
  ranAt: 1,
  ...extra,
});

describe('measureScenario', () => {
  it('says how the system does at the scenario’s traffic, and where it breaks', () => {
    const calm = measureScenario(model, graph, setup(), 42);
    expect(calm.answered).toBeGreaterThan(0.999);
    expect(calm.verdict).toBe('breaks');
    expect(calm.at).toBeGreaterThan(2.9);
    expect(calm.at).toBeLessThan(3.3);
    expect(calm.firstOut).toBe('db');
    expect(calm.ranAt).toBe(42);

    expect(measureScenario(model, graph, setup({ traffic: 5 }), 42).answered).toBeLessThan(0.8);
  });

  it('runs what the scenario makes fail', () => {
    const off = measureScenario(model, graph, setup({ faults: faults([['db', ['off']]]) }), 42);
    expect(off.answered).toBeLessThan(0.01);
    expect(off.verdict).toBe('already');
    expect(off.at).toBeNull();
  });
});

describe('compareResults', () => {
  it('goes by how much is answered first, then by where it breaks', () => {
    expect(compareResults(found({ answered: 0.56 }), found())).toBe('better');
    expect(compareResults(found(), found({ answered: 0.9 }))).toBe('worse');
    expect(compareResults(found(), found({ at: 9.2 }))).toBe('better');
    expect(compareResults(found({ at: 9.2 }), found())).toBe('worse');
    expect(compareResults(found(), found({ at: 3.05 }))).toBe('same');
    expect(compareResults(found({ verdict: 'already', at: null }), found())).toBe('better');
    expect(compareResults(found(), found({ verdict: 'holds', at: 100 }))).toBe('better');
  });
});

describe('sameSetup', () => {
  it('is the same setup whatever order it was put together in', () => {
    const one = setup({
      faults: faults([
        ['db', ['slow', 'off']],
        ['api', ['flaky']],
      ]),
      broken: new Set(['u-a', 'a-d']),
    });
    const other = setup({
      faults: faults([
        ['api', ['flaky']],
        ['db', ['off', 'slow']],
        ['users', []],
      ]),
      broken: new Set(['a-d', 'u-a']),
    });
    expect(sameSetup(one, other)).toBe(true);
    expect(sameSetup(one, { ...other, traffic: 2 })).toBe(false);
  });
});

describe('describeSetup', () => {
  it('says the traffic, what fails, what is broken and what is kept', () => {
    const decided = [
      ...shapes,
      createDiamond({ id: 'paid', x: 0, y: 0, width: 80, height: 80, seed: 1, label: 'Paid?' }),
      link('p-a', 'paid', 'api', 'Yes'),
      link('p-d', 'paid', 'db', 'No'),
    ];
    const byId = new Map(decided.map((shape) => [shape.id, shape]));
    expect(
      describeSetup(
        setup({
          traffic: 5,
          faults: faults([
            ['db', ['off']],
            ['gone', ['slow']],
          ]),
          broken: new Set(['u-a']),
          kept: new Map([['paid', 'yes']]),
        }),
        byId,
        buildFlowGraph(decided),
        t,
        'en',
      ),
    ).toBe('5× · Postgres: Turn it off · 1 arrow broken · Paid?: always “Yes”');
    expect(describeSetup(setup(), shapesById, graph, t, 'en')).toBe('1× · nothing made to fail');
  });

  it('counts what it names that is no longer on the board', () => {
    expect(
      goneFrom(
        setup({
          faults: faults([['gone', ['off']]]),
          broken: new Set(['u-a', 'old-arrow']),
        }),
        shapesById,
      ),
    ).toBe(2);
  });
});

describe('resultLine', () => {
  it('says how it did at its traffic, and where it breaks', () => {
    expect(resultLine(found({ answered: 0.564, at: 3.1 }), 5, t, 'en')).toBe(
      'At 5×: 56.4% answered · breaks at about 3.1×',
    );
    expect(resultLine(found({ verdict: 'holds', at: 100 }), 1, t, 'en')).toBe(
      'At 1×: 100% answered · holds up to 100×',
    );
    expect(resultLine(found({ verdict: 'already', at: null, answered: 0 }), 1, t, 'en')).toBe(
      'At 1×: 0% answered · fails at any traffic',
    );
  });
});
