import { describe, expect, it } from 'vitest';
import {
  buildFlowGraph,
  buildSimModel,
  findBreakingPoint,
  measureLoad,
  MOST_TRAFFIC,
  withFaults,
  type BreakingPoint,
  type ComponentOverrides,
  type SimInputs,
} from '../src/flow/index.js';
import { createArrow } from '../src/shapes/arrow.js';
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

/**
 * Users → API → Postgres, as each kind starts: 100 requests a second in, the
 * API handling 400 (two copies of 200) and Postgres 300 — so Postgres runs
 * out at 3× and the API, had Postgres room, at 4×.
 */
const chain = () => [
  box('users', 'Users'),
  box('api', 'API'),
  box('db', 'Postgres'),
  link('u-a', 'users', 'api'),
  link('a-d', 'api', 'db'),
];

/** Users → API → Redis cache → Postgres. */
const cached = () => [
  box('users', 'Users'),
  box('api', 'API'),
  box('cache', 'Redis cache'),
  box('db', 'Postgres'),
  link('u-a', 'users', 'api'),
  link('a-c', 'api', 'cache'),
  link('c-d', 'cache', 'db'),
];

function breaks(point: BreakingPoint) {
  if (point.kind !== 'breaks') throw new Error(`expected it to break, got ${point.kind}`);
  return point;
}

describe('findBreakingPoint', () => {
  it('finds the traffic where fewer than 99 in 100 come back, and what holds it up', () => {
    const point = breaks(findBreakingPoint(system(chain()), inputs()));
    expect(point.at).toBeGreaterThan(2.9);
    expect(point.at).toBeLessThan(3.3);
    expect(point.offered).toBeCloseTo(point.at * 100, 6);
    expect(point.holdingUp).toBe('db');
  });

  it('puts the boxes in the order they run out of room, each where it would', () => {
    const { outOfRoom } = breaks(findBreakingPoint(system(chain()), inputs()));
    expect(outOfRoom.map((box) => box.shapeId)).toEqual(['db', 'api']);
    expect(outOfRoom[0]!.at).toBeGreaterThan(2.8);
    expect(outOfRoom[0]!.at).toBeLessThan(3.2);
    expect(outOfRoom[1]!.at).toBeGreaterThan(3.7);
    expect(outOfRoom[1]!.at).toBeLessThan(4.3);
  });

  it('moves the breaking point on to the next box once the first is given room', () => {
    const roomier = system(chain(), new Map([['db', { replicas: 2 }]]));
    const point = breaks(findBreakingPoint(roomier, inputs()));
    expect(point.at).toBeGreaterThan(3.7);
    expect(point.at).toBeLessThan(4.4);
    expect(point.holdingUp).toBe('api');
    expect(point.outOfRoom[0]!.shapeId).toBe('api');
  });

  it('finds a breaking point under the traffic set, when that is already too much', () => {
    const point = breaks(
      findBreakingPoint(system(chain(), new Map([['db', { capacity: 30 }]])), inputs()),
    );
    expect(point.at).toBeGreaterThan(0.27);
    expect(point.at).toBeLessThan(0.33);
  });

  it('says a system that holds all the way holds, and up to how much', () => {
    const point = findBreakingPoint(system(chain(), new Map([['users', { rate: 1 }]])), inputs());
    expect(point).toMatchObject({ kind: 'holds', upTo: MOST_TRAFFIC, offered: MOST_TRAFFIC });
    if (point.kind !== 'holds') return;
    expect(point.outOfRoom).toEqual([]);
  });

  it('says when nothing sends requests in', () => {
    const point = findBreakingPoint(system(chain(), new Map([['users', { rate: 0 }]])), inputs());
    expect(point).toEqual({ kind: 'no-traffic' });
  });

  it('says when it fails even with very little traffic, so load is not what breaks it', () => {
    const point = findBreakingPoint(system(chain()), inputs({ down: new Set(['db']) }));
    expect(point.kind).toBe('already');
    if (point.kind !== 'already') return;
    expect(point.answered).toBeLessThan(0.01);
  });

  it('breaks far sooner with the cache emptied, as Postgres is sent everything', () => {
    // An API with room to spare, so the cache is what keeps Postgres going:
    // it answers 4 in 5, and Postgres runs out only at 15×.
    const model = system(cached(), new Map([['api', { replicas: 10 }]]));
    const warm = breaks(findBreakingPoint(model, inputs()));
    const db = warm.outOfRoom.find((box) => box.shapeId === 'db')!;
    expect(db.at).toBeGreaterThan(14);
    expect(db.at).toBeLessThan(16);
    // The API's retries cover Postgres's first turned-away requests a while.
    expect(warm.at).toBeGreaterThanOrEqual(db.at);
    const cold = withFaults(model, new Map([['cache', new Set(['coldCache'] as const)]]));
    const emptied = breaks(findBreakingPoint(cold.model, inputs({ down: cold.down })));
    expect(emptied.at).toBeGreaterThan(2.9);
    expect(emptied.at).toBeLessThan(3.3);
    expect(emptied.holdingUp).toBe('db');
  });

  it('comes out the same every time', () => {
    const model = system(chain());
    expect(findBreakingPoint(model, inputs())).toEqual(findBreakingPoint(model, inputs()));
  });
});

describe('measureLoad', () => {
  it('says how the system does at the traffic sent, once it has settled', () => {
    const calm = measureLoad(system(chain()), inputs({ traffic: 1 }));
    expect(calm.answered).toBeGreaterThan(0.999);
    // The API's 50 ms and Postgres's 20 ms, one after the other.
    expect(calm.latencyMs).toBeGreaterThan(65);
    expect(calm.latencyMs).toBeLessThan(75);
    expect(calm.p95Ms).toBeCloseTo(calm.latencyMs * Math.log(20), 0);
    expect(calm.holdingUp).toBeNull();

    const busy = measureLoad(system(chain()), inputs({ traffic: 5 }));
    expect(busy.answered).toBeLessThan(0.8);
    expect(busy.holdingUp).not.toBeNull();
  });

  it('comes out the same every time', () => {
    const model = system(chain());
    expect(measureLoad(model, inputs({ traffic: 2 }))).toEqual(
      measureLoad(model, inputs({ traffic: 2 })),
    );
  });
});
