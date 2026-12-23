import { describe, expect, it } from 'vitest';
import {
  buildFlowGraph,
  buildSimModel,
  checkDesign,
  COMPONENT_DEFAULTS,
  guessComponentKind,
  resolveComponent,
  runSim,
  simTotals,
  type ComponentOverrides,
  type SimInputs,
  type SimState,
} from '../src/flow/index.js';
import { createArrow } from '../src/shapes/arrow.js';
import { createDiamond } from '../src/shapes/diamond.js';
import { createGeo } from '../src/shapes/geo.js';
import { createJunction } from '../src/shapes/junction.js';
import { createRectangle } from '../src/shapes/rectangle.js';
import type { ArrowShape, Shape } from '../src/shapes/shape.js';

const box = (id: string, label = ''): Shape =>
  createRectangle({ id, x: 0, y: 0, width: 100, height: 50, seed: 1, label });

const attach = (shapeId: string) => ({ shapeId, anchor: { x: 0.5, y: 0.5 }, precise: true });

/** An arrow from one box to another; null leaves that end loose. */
function link(
  id: string,
  from: string | null,
  to: string | null,
  extra: Partial<ArrowShape> = {},
): Shape {
  return {
    ...createArrow({
      id,
      x: 0,
      y: 0,
      points: [
        [0, 0],
        [100, 0],
      ],
      seed: 1,
      startBinding: from ? attach(from) : null,
      endBinding: to ? attach(to) : null,
    }),
    ...extra,
  };
}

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
  seed: 7,
  ...extra,
});

const at = (state: SimState, key: string) => state.nodes.get(key)!;

/** Users → API → DB, as most web apps begin. */
const webApp = () => [
  box('users', 'Users'),
  box('api', 'API'),
  box('db', 'Orders DB'),
  link('u-a', 'users', 'api'),
  link('a-d', 'api', 'db'),
];

describe('what a box is', () => {
  const kindOf = (label: string, isSource = false) =>
    guessComponentKind(box('x', label), { isSource });

  it('reads the kind from the words on it', () => {
    expect(kindOf('Users')).toBe('client');
    expect(kindOf('API Gateway')).toBe('gateway');
    expect(kindOf('Redis cache')).toBe('cache');
    expect(kindOf('Kafka')).toBe('queue');
    expect(kindOf('Orders DB')).toBe('database');
    expect(kindOf('Stripe')).toBe('external');
    expect(kindOf('Checkout')).toBe('service');
  });

  it('reads whole words only', () => {
    expect(kindOf('dbx worker')).toBe('service');
    expect(kindOf('Usersync')).toBe('service');
  });

  it('takes a cylinder for a database, and where traffic starts for its source', () => {
    const cylinder = createGeo({ id: 'c', x: 0, y: 0, width: 50, height: 70, geo: 'cylinder' });
    expect(guessComponentKind(cylinder, { isSource: false })).toBe('database');
    expect(kindOf('', true)).toBe('client');
    expect(guessComponentKind(undefined, { isSource: true })).toBe('client');
  });

  it('takes what was changed for it, and nothing that makes no sense', () => {
    const overrides: ComponentOverrides = new Map([
      [
        'x',
        { kind: 'cache', capacity: 900, replicas: 2.6, hitRate: 4, latencyMs: NaN, retries: -1 },
      ],
    ]);
    const { kind, settings } = resolveComponent(box('x', 'Anything'), overrides, {
      isSource: false,
    });
    expect(kind).toBe('cache');
    expect(settings).toMatchObject({
      capacity: 900,
      replicas: 3,
      hitRate: 1,
      latencyMs: COMPONENT_DEFAULTS.cache.latencyMs,
      retries: COMPONENT_DEFAULTS.cache.retries,
    });
  });
});

describe('the system under load', () => {
  it('handles light traffic with nothing failing and nothing waiting', () => {
    const model = system(webApp());
    const state = runSim(model, inputs(), 20);
    const totals = simTotals(model, state);
    expect(totals.offered).toBeGreaterThan(95);
    expect(totals.offered).toBeLessThan(105);
    expect(totals.availability).toBeGreaterThan(0.999);
    expect(at(state, 'db').arriving).toBeCloseTo(100, -1);
    expect(at(state, 'db').backlog).toBe(0);
    expect(at(state, 'db').health).toBe('ok');
    // Users wait for the API, which waits for the database.
    expect(totals.latencyMs).toBeCloseTo(70, 0);
    expect(totals.p95Ms).toBeGreaterThan(totals.latencyMs);
    expect(totals.bottleneck).toBeNull();
  });

  it('overloads what cannot keep up, fails requests and names it', () => {
    const model = system(webApp(), new Map([['api', { capacity: 5000 }]]));
    const state = runSim(model, inputs({ traffic: 10 }), 20);
    const totals = simTotals(model, state);
    expect(at(state, 'db').health).toBe('overloaded');
    expect(at(state, 'db').backlog).toBeCloseTo(COMPONENT_DEFAULTS.database.queueLimit, 0);
    expect(totals.bottleneck).toBe('db');
    expect(totals.availability).toBeLessThan(0.6);
    expect(at(state, 'api').health).not.toBe('overloaded');
  });

  it('sends more to an overloaded box the more its callers retry', () => {
    const load = (retries: number) => {
      // The users try once, so only the API's retries add to the load.
      const model = system(
        webApp(),
        new Map([
          ['users', { retries: 0 }],
          ['api', { capacity: 5000, retries }],
        ]),
      );
      return at(runSim(model, inputs({ traffic: 5 }), 20), 'db').arriving;
    };
    expect(load(3)).toBeGreaterThan(load(0) * 1.2);
  });

  it('answers most requests from a cache, sparing what is behind it', () => {
    const model = system([
      box('users', 'Users'),
      box('api', 'API'),
      box('cache', 'Redis'),
      box('db', 'Postgres'),
      link('u-a', 'users', 'api'),
      link('a-c', 'api', 'cache'),
      link('c-d', 'cache', 'db'),
    ]);
    const state = runSim(model, inputs(), 20);
    expect(at(state, 'cache').arriving).toBeCloseTo(100, -1);
    expect(at(state, 'db').arriving).toBeCloseTo(20, -0.5);
  });

  it('lets a queue take a burst its readers cannot keep up with, without failing callers', () => {
    const model = system(
      [
        box('users', 'Users'),
        box('queue', 'Kafka'),
        box('worker', 'Worker'),
        link('u-q', 'users', 'queue'),
        link('q-w', 'queue', 'worker'),
      ],
      new Map([['worker', { capacity: 50, replicas: 1 }]]),
    );
    const state = runSim(model, inputs(), 10);
    expect(simTotals(model, state).availability).toBeGreaterThan(0.999);
    expect(at(state, 'worker').served).toBeCloseTo(50, 0);
    expect(at(state, 'queue').backlog).toBeGreaterThan(400);
    expect(at(state, 'queue').health).toBe('overloaded');
  });

  it('splits a decision’s traffic between its answers, evenly or by their weights', () => {
    const shapes = [
      box('users', 'Users'),
      createDiamond({ id: 'd', x: 0, y: 0, width: 80, height: 80, label: 'Paid?' }) as Shape,
      box('ship', 'Ship'),
      box('remind', 'Remind'),
      link('u-d', 'users', 'd'),
      link('yes', 'd', 'ship', { label: 'yes' }),
      link('no', 'd', 'remind', { label: 'no' }),
    ];
    const even = runSim(system(shapes), inputs(), 10);
    expect(at(even, 'ship').arriving).toBeCloseTo(50, -1);
    expect(at(even, 'remind').arriving).toBeCloseTo(50, -1);
    const weighted = runSim(
      system(shapes),
      inputs({ shares: new Map([['d', new Map([['yes', 3]])]]) }),
      10,
    );
    expect(at(weighted, 'ship').arriving).toBeCloseTo(75, -1);
    expect(at(weighted, 'remind').arriving).toBeCloseTo(25, -1);
  });

  it('sends everything on down every branch of a fork', () => {
    const model = system([
      box('users', 'Users'),
      createJunction({ id: 'j', centre: { x: 0, y: 0 } }),
      box('a', 'Access'),
      box('b', 'Audit log'),
      link('trunk', 'users', 'j', { endArrowhead: 'none' }),
      link('j-a', 'j', 'a'),
      link('j-b', 'j', 'b'),
    ]);
    const state = runSim(model, inputs(), 10);
    expect(at(state, 'a').arriving).toBeCloseTo(100, -1);
    expect(at(state, 'b').arriving).toBeCloseTo(100, -1);
  });

  it('fails every request past a broken arrow or a box that is down', () => {
    const broken = system(webApp());
    const cut = runSim(broken, inputs({ broken: new Set(['a-d']) }), 10);
    expect(at(cut, 'db').arriving).toBe(0);
    expect(simTotals(broken, cut).availability).toBeLessThan(0.01);

    const down = runSim(system(webApp()), inputs({ down: new Set(['db']) }), 10);
    expect(at(down, 'db').health).toBe('down');
    expect(simTotals(system(webApp()), down).availability).toBeLessThan(0.01);
  });

  it('keeps a loop of calls within what its boxes can take', () => {
    const model = system([
      box('users', 'Users'),
      box('a', 'Orders'),
      box('b', 'Billing'),
      link('u-a', 'users', 'a'),
      link('a-b', 'a', 'b'),
      link('b-a', 'b', 'a'),
    ]);
    const state = runSim(model, inputs(), 30);
    for (const key of ['a', 'b']) {
      expect(Number.isFinite(at(state, key).arriving)).toBe(true);
      expect(at(state, key).served).toBeLessThanOrEqual(400.0001);
    }
  });

  it('plays out the same way from the same seed, and a little differently from another', () => {
    const model = system(webApp());
    const once = runSim(model, inputs(), 5);
    const again = runSim(model, inputs(), 5);
    const other = runSim(model, inputs({ seed: 99 }), 5);
    expect(at(again, 'users').arriving).toBe(at(once, 'users').arriving);
    expect(at(other, 'users').arriving).not.toBe(at(once, 'users').arriving);
  });
});

describe('checkDesign', () => {
  const codes = (findings: ReturnType<typeof checkDesign>) =>
    findings.map((finding) => [finding.code, finding.shapeId]);

  it('says when nothing sends requests in', () => {
    const model = system([box('db', 'Postgres'), box('copy', 'Backup'), link('d-c', 'db', 'copy')]);
    expect(codes(checkDesign(model, inputs()))).toEqual([['no-traffic', null]]);
  });

  it('finds what more is sent to than it can take, with both figures', () => {
    const model = system(webApp(), new Map([['api', { capacity: 5000 }]]));
    const over = checkDesign(model, inputs({ traffic: 10 })).find(
      (finding) => finding.code === 'over-capacity',
    )!;
    expect(over).toMatchObject({ severity: 'problem', shapeId: 'db', limit: 300 });
    expect(over.value).toBeGreaterThan(300);
  });

  it('finds the one copy everything goes through, until there is a second', () => {
    expect(codes(checkDesign(system(webApp()), inputs()))).toEqual([
      ['single-point-of-failure', 'db'],
    ]);
    const twice = system(webApp(), new Map([['db', { replicas: 2 }]]));
    expect(checkDesign(twice, inputs())).toEqual([]);
  });

  it('finds a call its caller gives up on before it can answer', () => {
    const model = system(
      [
        box('users', 'Users'),
        box('api', 'API'),
        box('pay', 'Stripe'),
        link('u-a', 'users', 'api'),
        link('a-p', 'api', 'pay'),
      ],
      new Map([['pay', { latencyMs: 1500 }]]),
    );
    expect(checkDesign(model, inputs())).toContainEqual({
      code: 'timeout-too-short',
      severity: 'warning',
      shapeId: 'pay',
      otherShapeId: 'api',
      value: 1500,
      limit: 1000,
    });
  });

  it('finds a queue nothing reads from, and lists problems before warnings', () => {
    const model = system(
      [box('users', 'Users'), box('q', 'Kafka'), link('u-q', 'users', 'q')],
      new Map([['q', { capacity: 10 }]]),
    );
    const findings = checkDesign(model, inputs());
    expect(findings.map((finding) => finding.code)).toEqual([
      'over-capacity',
      'single-point-of-failure',
      'unread-queue',
    ]);
  });
});
