import {
  runSim,
  simTotals,
  startSim,
  stepSim,
  SIM_STEP_S,
  type SimInputs,
  type SimModel,
  type SimNode,
} from './simulate.js';

/**
 * How much traffic the system takes before it breaks, and what gives way
 * first: the question a load test is run to answer.
 *
 * The system counts as broken once fewer than 99 in 100 of the requests sent
 * in come back answered. To find where that happens it is run again and
 * again, quickly and out of sight, at more traffic each time — doubling until
 * it breaks, then halving the gap between the last traffic it held and the
 * first it did not, until the two are within a couple of percent. Each run
 * starts from nothing and goes long enough for lines to fill and retries to
 * pile up, and is judged on its last few seconds, so the wobble in incoming
 * traffic evens out.
 *
 * What runs out of room is worked out from the lightest traffic the system
 * held, before retries pile on: each box's share of what it can do there,
 * scaled up to where it would be all of it. That is when the box would run
 * out if nothing in front of it had first — which is what is worth knowing
 * about the boxes past the one that breaks it: how far giving that one more
 * room would get.
 *
 * The same run, at the traffic it is sent, says how the system does there:
 * how much comes back and how long it takes, once it has settled.
 *
 * Like the run it comes from, it is the same every time for the same board,
 * settings and seed.
 */

/** The share answered under which the system counts as broken: fewer than 99 in 100. */
export const BREAKING_LINE = 0.99;

/** The most traffic tried, as a multiple of what is set to come in. */
export const MOST_TRAFFIC = 100;

/** The least traffic tried, as a multiple of what is set to come in. */
export const LEAST_TRAFFIC = 1 / 64;

/** How long each try is run, in seconds of the system's time. */
const RUN_S = 20;

/** Of that, how long at the end it is judged on. */
const JUDGED_S = 5;

/** How close the traffic it held and the traffic it broke at are, as a ratio, when the search stops. */
const CLOSE_ENOUGH = 1.02;

/** A box, and the traffic at which it would be asked for all it can do. */
export interface OutOfRoom {
  readonly shapeId: string;
  /** As a multiple of the traffic set to come in. */
  readonly at: number;
}

export type BreakingPoint =
  /** Nothing sends requests in, so nothing can break. */
  | { readonly kind: 'no-traffic' }
  /**
   * Fewer than the line come back even with the least traffic tried, so
   * something other than load — a box turned off, an arrow broken, a box
   * failing on its own — is what fails them.
   */
  | { readonly kind: 'already'; readonly answered: number }
  /** It breaks at this much traffic. */
  | {
      readonly kind: 'breaks';
      /** As a multiple of the traffic set to come in. */
      readonly at: number;
      /** Requests coming in per second at that traffic. */
      readonly offered: number;
      /** The box under most pressure as it breaks; null if none is nearly full. */
      readonly holdingUp: string | null;
      /** Boxes that run out of room by the most traffic tried, soonest first. */
      readonly outOfRoom: readonly OutOfRoom[];
    }
  /** It holds up to the most traffic tried. */
  | {
      readonly kind: 'holds';
      /** The most traffic tried, as a multiple of what is set. */
      readonly upTo: number;
      /** Requests coming in per second at that traffic. */
      readonly offered: number;
      readonly outOfRoom: readonly OutOfRoom[];
    };

/** Requests sent in per second at the traffic set: every source's rate together. */
function rateIn(model: SimModel): number {
  let rate = 0;
  for (const node of model.nodes.values()) {
    if (node.isSource && node.role === 'component') rate += node.settings.rate;
  }
  return rate;
}

function isWorker(node: SimNode): boolean {
  return node.role === 'component' && !node.isSource && node.shapeId !== null;
}

/** How the system does at the traffic it is sent, once it has settled. */
export interface LoadMeasure {
  /** The share of requests that come back answered, 0–1. */
  readonly answered: number;
  /** How long one takes to come back, on average and for the slowest 1 in 20. */
  readonly latencyMs: number;
  readonly p95Ms: number;
  /** The box under most pressure; null while none is nearly full. */
  readonly holdingUp: string | null;
}

interface Tried extends LoadMeasure {
  /** Each box's share of what it can do over the judged seconds, by its key. */
  readonly loads: ReadonlyMap<string, number>;
}

/** The system run from nothing at what it is sent, judged on its last few seconds. */
function settle(model: SimModel, inputs: SimInputs): Tried {
  const judged = Math.round(JUDGED_S / SIM_STEP_S);
  let state = runSim(model, inputs, RUN_S - JUDGED_S, startSim(model, inputs.seed));
  let offered = 0;
  let answered = 0;
  let waited = 0;
  let slowest = 0;
  let holdingUp: string | null = null;
  const loads = new Map<string, number>();
  for (let i = 0; i < judged; i++) {
    state = stepSim(model, state, inputs);
    const totals = simTotals(model, state);
    offered += totals.offered;
    answered += totals.offered * totals.availability;
    waited += totals.offered * totals.latencyMs;
    slowest += totals.offered * totals.p95Ms;
    holdingUp = totals.bottleneck;
    for (const node of model.nodes.values()) {
      const now = state.nodes.get(node.key);
      if (isWorker(node) && now) {
        loads.set(node.key, (loads.get(node.key) ?? 0) + now.load / judged);
      }
    }
  }
  return {
    answered: offered > 0 ? answered / offered : 1,
    latencyMs: offered > 0 ? waited / offered : 0,
    p95Ms: offered > 0 ? slowest / offered : 0,
    loads,
    holdingUp,
  };
}

/** How the system does at the traffic in `inputs`, once it has settled. */
export function measureLoad(model: SimModel, inputs: SimInputs): LoadMeasure {
  const { answered, latencyMs, p95Ms, holdingUp } = settle(model, inputs);
  return { answered, latencyMs, p95Ms, holdingUp };
}

/**
 * Where each box would run out of room, from how loaded it is at traffic the
 * system holds: soonest first, up to the most traffic tried.
 */
function outOfRoomFrom(
  model: SimModel,
  inputs: SimInputs,
  held: Tried,
  traffic: number,
): OutOfRoom[] {
  const out: OutOfRoom[] = [];
  for (const [key, load] of held.loads) {
    const node = model.nodes.get(key)!;
    if (!(load > 0) || !Number.isFinite(load) || inputs.down.has(node.shapeId!)) continue;
    const at = traffic / load;
    if (at <= MOST_TRAFFIC) out.push({ shapeId: node.shapeId!, at });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** How much traffic this system takes before it breaks, and what runs out of room. */
export function findBreakingPoint(model: SimModel, inputs: SimInputs): BreakingPoint {
  const rate = rateIn(model);
  if (!(rate > 0)) return { kind: 'no-traffic' };

  const tries = new Map<number, Tried>();
  const tried = (traffic: number) => {
    let result = tries.get(traffic);
    if (!result) {
      result = settle(model, { ...inputs, traffic });
      tries.set(traffic, result);
    }
    return result;
  };
  const holds = (traffic: number) => tried(traffic).answered >= BREAKING_LINE;

  // The traffic it held, and the traffic it broke at, as far as is known.
  let held: number | null = null;
  let broke: number | null = null;
  if (holds(1)) {
    held = 1;
    while (held < MOST_TRAFFIC) {
      const next = Math.min(held * 2, MOST_TRAFFIC);
      if (!holds(next)) {
        broke = next;
        break;
      }
      held = next;
    }
  } else {
    broke = 1;
    while (broke > LEAST_TRAFFIC) {
      const next = Math.max(broke / 2, LEAST_TRAFFIC);
      if (holds(next)) {
        held = next;
        break;
      }
      broke = next;
    }
  }

  if (held === null) return { kind: 'already', answered: tried(LEAST_TRAFFIC).answered };
  // How loaded each box is where the traffic is lightest and the system held,
  // before retries pile on, says best where each would run out of room.
  const lightest = Math.min(...[...tries.keys()].filter(holds));
  const outOfRoom = outOfRoomFrom(model, inputs, tried(lightest), lightest);
  if (broke === null) {
    return {
      kind: 'holds',
      upTo: held,
      offered: rate * held,
      outOfRoom,
    };
  }

  while (broke / held > CLOSE_ENOUGH) {
    const middle = Math.sqrt(held * broke);
    if (holds(middle)) held = middle;
    else broke = middle;
  }
  return {
    kind: 'breaks',
    at: broke,
    offered: rate * broke,
    holdingUp: tried(broke).holdingUp,
    outOfRoom,
  };
}
