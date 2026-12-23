import { describe, expect, it } from 'vitest';
import {
  buildFlowGraph,
  buildSimModel,
  FLAKY_ERROR_RATE,
  faultsFor,
  runSim,
  simTotals,
  SLOW_FACTOR,
  withFaults,
  type ComponentOverrides,
  type FaultKind,
  type SimFaults,
  type SimInputs,
} from '../src/flow/index.js';
import { createArrow } from '../src/shapes/arrow.js';
import { createDiamond } from '../src/shapes/diamond.js';
import { createRectangle } from '../src/shapes/rectangle.js';
import type { Shape } from '../src/shapes/shape.js';

const box = (id: string, label: string): Shape =>
  createRectangle({ id, x: 0, y: 0, width: 100, height: 50, seed: 1, label });

const attach = (shapeId: string) => ({ shapeId, anchor: { x: 0.5, y: 0.5 }, precise: true });

const link = (id: string, from: string, to: string): Shape =>
  createArrow({
    id,
    x: 0,
    y: 0,
    points: [
      [0, 0],
      [100, 0],
    ],
    seed: 1,
    startBinding: attach(from),
    endBinding: attach(to),
  });

function system(shapes: Shape[], overrides: ComponentOverrides = new Map()) {
  return buildSimModel(
    buildFlowGraph(shapes),
    new Map(shapes.map((shape) => [shape.id, shape])),
    overrides,
  );
}

const inputs = (extra: Partial<SimInputs> = {}): SimInputs => ({
  traffic: 1,
  broken: new Set(),
  down: new Set(),
  shares: new Map(),
  seed: 1,
  ...extra,
});

const faults = (entries: Array<[string, FaultKind[]]>): SimFaults =>
  new Map(entries.map(([id, kinds]) => [id, new Set(kinds)]));

/** Users → API → Postgres. */
const chain = () => [
  box('users', 'Users'),
  box('api', 'API'),
  box('db', 'Postgres'),
  link('u-a', 'users', 'api'),
  link('a-d', 'api', 'db'),
];

/** Users → Redis cache → Postgres. */
const cached = () => [
  box('users', 'Users'),
  box('cache', 'Redis cache'),
  box('db', 'Postgres'),
  link('u-c', 'users', 'cache'),
  link('c-d', 'cache', 'db'),
];

/** The system run for 20 s with these faults, as its users see it and as one box does. */
function runWith(
  shapes: Shape[],
  tried: SimFaults,
  extra: Partial<SimInputs> = {},
  overrides?: ComponentOverrides,
) {
  const { model, down } = withFaults(system(shapes, overrides), tried);
  const state = runSim(model, inputs({ ...extra, down }), 20);
  return { totals: simTotals(model, state), state };
}

describe('faultsFor', () => {
  it('offers only what would change something, and nothing where traffic starts', () => {
    const model = system(
      [
        ...cached(),
        box('pay', 'Payments'),
        link('d-p', 'db', 'pay'),
        box('svc', 'Orders'),
        link('p-s', 'pay', 'svc'),
      ],
      new Map([['pay', { kind: 'external' }]]),
    );
    expect(faultsFor(model.nodes.get('users')!)).toEqual([]);
    // A cache with one copy: no copies to lose, but a cache to empty.
    expect(faultsFor(model.nodes.get('cache')!)).toEqual(['off', 'slow', 'coldCache', 'flaky']);
    expect(faultsFor(model.nodes.get('db')!)).toEqual(['off', 'slow', 'flaky']);
    // A service runs two copies to begin with.
    expect(faultsFor(model.nodes.get('svc')!)).toEqual(['off', 'slow', 'fewerCopies', 'flaky']);
  });

  it('offers nothing on a diamond, and no flaky on a box already failing that often', () => {
    const shapes = [
      box('users', 'Users'),
      createDiamond({ id: 'ok', x: 0, y: 0, width: 80, height: 80, seed: 1, label: 'Valid?' }),
      box('api', 'API'),
      link('u-o', 'users', 'ok'),
      link('o-a', 'ok', 'api'),
    ];
    const model = system(shapes, new Map([['api', { errorRate: 0.5, latencyMs: 0 }]]));
    expect(faultsFor(model.nodes.get('ok')!)).toEqual([]);
    expect(faultsFor(model.nodes.get('api')!)).toEqual(['off', 'fewerCopies']);
  });
});

describe('withFaults', () => {
  it('hands the model back as it was when nothing is tried', () => {
    const model = system(chain());
    const none = withFaults(model, new Map());
    expect(none.model).toBe(model);
    expect(none.down.size).toBe(0);
    expect(none.faulted.size).toBe(0);
  });

  it('turns a box off by telling the run it is down, its settings untouched', () => {
    const model = system(chain());
    const tried = withFaults(model, faults([['db', ['off', 'slow']]]));
    expect([...tried.down]).toEqual(['db']);
    expect([...tried.faulted]).toEqual(['db']);
    expect(tried.model).toBe(model);
  });

  it('puts each fault in a copy of the box, leaving the model it came from alone', () => {
    const model = system(cached(), new Map([['db', { replicas: 5 }]]));
    const tried = withFaults(
      model,
      faults([
        ['cache', ['coldCache', 'slow']],
        ['db', ['fewerCopies', 'flaky']],
      ]),
    );
    const cache = tried.model.nodes.get('cache')!.settings;
    const db = tried.model.nodes.get('db')!.settings;
    const was = model.nodes.get('cache')!.settings;
    expect(cache.hitRate).toBe(0);
    expect(cache.latencyMs).toBe(was.latencyMs * SLOW_FACTOR);
    expect(db.replicas).toBe(2);
    expect(db.errorRate).toBe(FLAKY_ERROR_RATE);
    expect(model.nodes.get('cache')!.settings).toBe(was);
    expect(model.nodes.get('db')!.settings.replicas).toBe(5);
    expect(tried.down.size).toBe(0);
  });

  it('leaves out faults on boxes gone or changed so they would do nothing', () => {
    const model = system(chain(), new Map([['api', { replicas: 1 }]]));
    const tried = withFaults(
      model,
      faults([
        ['gone', ['off']],
        ['api', ['fewerCopies']],
        ['users', ['off']],
      ]),
    );
    expect(tried.model).toBe(model);
    expect(tried.faulted.size).toBe(0);
    expect(tried.down.size).toBe(0);
  });
});

describe('faults in a running system', () => {
  it('fails every request once the database is off', () => {
    expect(runWith(chain(), new Map()).totals.availability).toBeGreaterThan(0.99);
    expect(runWith(chain(), faults([['db', ['off']]])).totals.availability).toBeLessThan(0.01);
  });

  it('sends everything on to the database once the cache is empty', () => {
    const warm = runWith(cached(), new Map(), { traffic: 2 }).state.nodes.get('db')!;
    const cold = runWith(cached(), faults([['cache', ['coldCache']]]), {
      traffic: 2,
    }).state.nodes.get('db')!;
    // Users send 200 a second, a little more or less from moment to moment.
    expect(warm.arriving).toBeGreaterThan(36);
    expect(warm.arriving).toBeLessThan(44);
    expect(cold.arriving).toBeGreaterThan(190);
    expect(cold.arriving).toBeLessThan(210);
    expect(cold.load).toBeGreaterThan(warm.load * 4);
  });

  it('runs a slowed outside service past its caller’s timeout', () => {
    const shapes = [
      box('users', 'Users'),
      box('api', 'API'),
      box('pay', 'Payments'),
      link('u-a', 'users', 'api'),
      link('a-p', 'api', 'pay'),
    ];
    const overrides: ComponentOverrides = new Map([['pay', { kind: 'external', errorRate: 0 }]]);
    const fine = runWith(shapes, new Map(), {}, overrides).totals;
    const slow = runWith(shapes, faults([['pay', ['slow']]]), {}, overrides).totals;
    expect(fine.availability).toBeGreaterThan(0.99);
    expect(slow.latencyMs).toBeGreaterThan(fine.latencyMs * 3);
    expect(slow.availability).toBeLessThan(0.9);
  });

  it('halves what a box can get through when it loses half its copies', () => {
    const overrides: ComponentOverrides = new Map([['api', { replicas: 4, capacity: 100 }]]);
    const whole = runWith(chain(), new Map(), { traffic: 3 }, overrides).totals;
    const half = runWith(
      chain(),
      faults([['api', ['fewerCopies']]]),
      { traffic: 3 },
      overrides,
    ).totals;
    expect(whole.availability).toBeGreaterThan(0.99);
    expect(half.bottleneck).toBe('api');
    expect(half.availability).toBeLessThan(0.8);
  });
});
