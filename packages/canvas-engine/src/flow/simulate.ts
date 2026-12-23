import { isJunction, type Shape } from '../shapes/shape.js';
import {
  COMPONENT_DEFAULTS,
  resolveComponent,
  type ComponentKind,
  type ComponentOverrides,
  type ComponentSettings,
} from './components.js';
import type { FlowAnswer, FlowGraph, FlowHop } from './graph.js';

/**
 * The board run as a system under load: requests sent in where traffic
 * starts, handled by each box as fast as it can, waiting in line when it
 * cannot keep up, and turned away once the line is full.
 *
 * Every step is a tenth of a second of the system's time, worked out from
 * the step before: what each box was sent, what it got through, what is left
 * waiting, and how much of what it was asked failed. A call that failed or
 * took longer than its caller would wait is tried again as many times as the
 * caller retries — so an overloaded box is sent more, not less, which is how
 * real systems fall over. A box waits on everything it calls at once, and a
 * request it makes fails if any of those calls does; a queue answers its
 * callers as soon as it has taken a request, so nothing past it can fail them.
 *
 * Nothing here is random but the small wobble in how much traffic comes in,
 * and that is drawn from a seed: the same board, settings and seed always play
 * out the same way, which is what lets it be tested, and replayed.
 */

/** One step of the system's time, in seconds. */
export const SIM_STEP_S = 0.1;

/** How much the traffic coming in wobbles from step to step, either way. */
const JITTER = 0.03;

/** As fast as something that only passes requests on can, which is all of them. */
const PASS_THROUGH = 1e6;

/** How many times longer than its average a slow request (1 in 20) takes. */
const P95_FACTOR = Math.log(20);

/** What a spot on the board does with the traffic it is sent. */
export type SimRole =
  /** Does work, as its kind does. */
  | 'component'
  /** A diamond: sends each request down one of its answers. */
  | 'decision'
  /** A branch point: sends each request on down every branch. */
  | 'junction'
  /** The loose end of an arrow: the request leaves the system there. */
  | 'outside';

export interface SimNode {
  /** Its key in the flow graph: a shape's id, or a loose end's. */
  readonly key: string;
  readonly shapeId: string | null;
  readonly role: SimRole;
  /** What kind of component it is; null for a spot that only passes requests on. */
  readonly kind: ComponentKind | null;
  readonly settings: ComponentSettings;
  /** Nothing leads into it: traffic starts here. */
  readonly isSource: boolean;
  readonly incoming: readonly FlowHop[];
  readonly outgoing: readonly FlowHop[];
  /** A decision's answers. */
  readonly answers: readonly FlowAnswer[];
}

export interface SimModel {
  readonly nodes: ReadonlyMap<string, SimNode>;
  readonly hops: readonly FlowHop[];
}

/** What is being tried on the system. */
export interface SimInputs {
  /** How much traffic comes in, as a multiple of what each source sends; 1 as set. */
  readonly traffic: number;
  /** Arrows broken: every request sent along one fails. */
  readonly broken: ReadonlySet<string>;
  /** Boxes down: every request sent to one fails. */
  readonly down: ReadonlySet<string>;
  /**
   * How often each decision gives each answer, as weights by the answer's
   * key; an answer given none weighs 1, so a decision left alone splits its
   * traffic evenly.
   */
  readonly shares: ReadonlyMap<string, ReadonlyMap<string, number>>;
  /** Where the wobble in incoming traffic starts. */
  readonly seed: number;
}

export type SimHealth = 'ok' | 'busy' | 'overloaded' | 'down';

/** How one spot is doing, as of a step. */
export interface SimNodeState {
  /** Requests sent to it per second, retries and all. */
  readonly arriving: number;
  /** Requests it got through per second. */
  readonly served: number;
  /** Requests waiting for it. */
  readonly backlog: number;
  /** How much of what it can do it is asked for: 1 is exactly all of it. */
  readonly load: number;
  /** The share of requests it fails itself, turning them away or erring. */
  readonly ownFailure: number;
  /** The share of requests sent to it that fail, there or anywhere past it they wait on. */
  readonly failure: number;
  /**
   * How long it takes over a request, waiting in line included — for a queue,
   * how long a request waits in it to be read.
   */
  readonly latencyMs: number;
  /** How long a request sent to it takes to come back, everything past it included. */
  readonly totalLatencyMs: number;
  readonly health: SimHealth;
}

/** What one arrow is carrying, as of a step. */
export interface SimHopState {
  /** Requests sent along it per second, retries and all. */
  readonly sent: number;
  /** The share of them that fail, on it or past it. */
  readonly failure: number;
}

export interface SimState {
  /** Steps since the system started. */
  readonly step: number;
  readonly nodes: ReadonlyMap<string, SimNodeState>;
  readonly hops: ReadonlyMap<string, SimHopState>;
  /** Where the wobble's random numbers have got to. */
  readonly random: number;
}

/** The system as a whole, as of a step. */
export interface SimTotals {
  /** Requests coming in per second. */
  readonly offered: number;
  /** The share of them that come back answered, 0–1. */
  readonly availability: number;
  /** How long one takes to come back, on average and for the slowest 1 in 20. */
  readonly latencyMs: number;
  readonly p95Ms: number;
  /** The component under most pressure, once something is nearly full; null while nothing is. */
  readonly bottleneck: string | null;
}

const PASS_SETTINGS: ComponentSettings = {
  ...COMPONENT_DEFAULTS.gateway,
  capacity: PASS_THROUGH,
  latencyMs: 0,
  replicas: 1,
  retries: 0,
  queueLimit: 0,
  errorRate: 0,
};

/** The flow graph read as a system, each box a component of the kind it is. */
export function buildSimModel(
  graph: FlowGraph,
  shapesById: ReadonlyMap<string, Shape>,
  overrides: ComponentOverrides,
): SimModel {
  const incoming = new Map<string, FlowHop[]>();
  for (const hop of graph.hops) {
    const into = incoming.get(hop.to);
    if (into) into.push(hop);
    else incoming.set(hop.to, [hop]);
  }
  const keys = new Set<string>();
  for (const hop of graph.hops) keys.add(hop.from).add(hop.to);

  const nodes = new Map<string, SimNode>();
  for (const key of keys) {
    const into = incoming.get(key) ?? [];
    const out = graph.outgoing.get(key) ?? [];
    const shapeId = shapesById.has(key) ? key : null;
    const shape = shapeId ? shapesById.get(shapeId) : undefined;
    const isSource = into.length === 0;
    let role: SimRole = 'component';
    if (shape && isJunction(shape)) role = 'junction';
    else if (shape?.kind === 'diamond') role = 'decision';
    else if (!shape && !isSource) role = 'outside';
    const component =
      role === 'component' ? resolveComponent(shape, overrides, { isSource }) : null;
    nodes.set(key, {
      key,
      shapeId,
      role,
      kind: component?.kind ?? null,
      settings: component?.settings ?? PASS_SETTINGS,
      isSource,
      incoming: into,
      outgoing: out,
      answers: graph.decisions.get(key) ?? [],
    });
  }
  return { nodes, hops: graph.hops };
}

/** The system before anything has come in. */
export function startSim(model: SimModel, seed = 1): SimState {
  const nodes = new Map<string, SimNodeState>();
  for (const node of model.nodes.values()) {
    nodes.set(node.key, {
      arriving: 0,
      served: 0,
      backlog: 0,
      load: 0,
      ownFailure: 0,
      failure: 0,
      latencyMs: node.settings.latencyMs,
      totalLatencyMs: node.settings.latencyMs,
      health: 'ok',
    });
  }
  const hops = new Map<string, SimHopState>();
  for (const hop of model.hops) hops.set(hop.id, { sent: 0, failure: 0 });
  return { step: 0, nodes, hops, random: seed >>> 0 || 1 };
}

/** The next number from a seeded sequence, 0–1, and where the sequence has got to. */
function nextRandom(state: number): [number, number] {
  let t = (state + 0x6d2b79f5) >>> 0;
  const next = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

/** How many requests per second a node can get through, all its copies together. */
function capacityOf(node: SimNode, inputs: SimInputs, model: SimModel): number {
  if (node.shapeId && inputs.down.has(node.shapeId)) return 0;
  if (node.role !== 'component') return PASS_THROUGH;
  const own = node.settings.capacity * Math.max(0, node.settings.replicas);
  if (node.kind !== 'queue') return own;
  // A queue is emptied as fast as what reads from it can take requests.
  let readers = 0;
  for (const hop of node.outgoing) {
    const reader = model.nodes.get(hop.to);
    if (!reader || inputs.broken.has(hop.arrowId)) continue;
    readers += reader.role === 'component' ? capacityOf(reader, inputs, model) : PASS_THROUGH;
  }
  return node.outgoing.length === 0 ? own : Math.min(own, readers);
}

/**
 * The share of a node's requests each of its arrows is sent: all of them down
 * every arrow, as a box sends to everything it calls, but at a decision only
 * down the arrows of the answer each request gets, by the answers' weights.
 */
function sharesOf(node: SimNode, inputs: SimInputs): Map<string, number> {
  const shares = new Map<string, number>();
  if (node.role !== 'decision' || node.answers.length === 0) {
    for (const hop of node.outgoing) shares.set(hop.id, 1);
    return shares;
  }
  const weights = inputs.shares.get(node.key);
  const weightOf = (answer: FlowAnswer) => {
    const weight = weights?.get(answer.key);
    return typeof weight === 'number' && Number.isFinite(weight) && weight >= 0 ? weight : 1;
  };
  const total = node.answers.reduce((sum, answer) => sum + weightOf(answer), 0);
  for (const answer of node.answers) {
    const share = total > 0 ? weightOf(answer) / total : 0;
    for (const hop of answer.hops) shares.set(hop.id, share);
  }
  return shares;
}

/** Of what reaches a cache, the share it has to pass on. */
function passedOn(node: SimNode): number {
  return node.kind === 'cache' ? 1 - node.settings.hitRate : 1;
}

/** One step on: a tenth of a second more of the system's time. */
export function stepSim(model: SimModel, state: SimState, inputs: SimInputs): SimState {
  const dt = SIM_STEP_S;
  let random = state.random;
  const traffic = Math.max(0, inputs.traffic);

  // Each arrow's chance of failing a single try, and the timeout its caller
  // gives it, from where things stood a step ago.
  const tryFailure = new Map<string, number>();
  for (const hop of model.hops) {
    const caller = model.nodes.get(hop.from)!;
    const callee = state.nodes.get(hop.to);
    if (inputs.broken.has(hop.arrowId) || !callee) {
      tryFailure.set(hop.id, inputs.broken.has(hop.arrowId) ? 1 : 0);
      continue;
    }
    // Most requests take about as long as the average; the odd one much
    // longer. The share past the caller's timeout gives up.
    const timesOut =
      caller.role === 'component' && callee.totalLatencyMs > 0
        ? Math.exp(-caller.settings.timeoutMs / callee.totalLatencyMs)
        : 0;
    tryFailure.set(hop.id, 1 - (1 - timesOut) * (1 - callee.failure));
  }

  const nodes = new Map<string, SimNodeState>();
  const hops = new Map<string, SimHopState>();

  for (const node of model.nodes.values()) {
    const before = state.nodes.get(node.key)!;
    const isDown = node.shapeId !== null && inputs.down.has(node.shapeId);

    let sentIn = 0;
    if (node.isSource && node.role === 'component') {
      const [roll, next] = nextRandom(random);
      random = next;
      sentIn = node.settings.rate * traffic * (1 + (roll * 2 - 1) * JITTER);
    }
    for (const hop of node.incoming) {
      if (!inputs.broken.has(hop.arrowId)) sentIn += state.hops.get(hop.id)?.sent ?? 0;
    }

    const capacity = capacityOf(node, inputs, model);
    const work = before.backlog + sentIn * dt;
    const done = Math.min(work, capacity * dt);
    const left = work - done;
    const limit = node.role === 'component' ? node.settings.queueLimit : 0;
    const backlog = isDown ? 0 : Math.min(left, limit);
    const turnedAway = isDown ? work : left - backlog;
    const served = isDown ? 0 : done / dt;
    // What was turned away, out of what came in: the line itself is still to
    // be got through, and counts against nothing until it is turned away.
    const cameIn = sentIn * dt;
    const turnedAwayShare = cameIn > 0 ? Math.min(1, turnedAway / cameIn) : turnedAway > 0 ? 1 : 0;
    const ownFailure = isDown ? 1 : 1 - (1 - node.settings.errorRate) * (1 - turnedAwayShare);

    const wait = capacity > 0 ? (backlog / capacity) * 1000 : backlog > 0 ? Infinity : 0;
    const latencyMs = (node.role === 'component' ? node.settings.latencyMs : 0) + wait;
    // A queue answers its caller once it has taken the request: the wait in
    // line is the request's, not the caller's.
    const answersInMs = node.kind === 'queue' ? node.settings.latencyMs : latencyMs;
    const load = capacity > 0 ? sentIn / capacity : sentIn > 0 ? Infinity : 0;

    // What this node waits on, and how much of it comes back.
    const shares = sharesOf(node, inputs);
    const retries = node.role === 'component' ? node.settings.retries : 0;
    const async = node.kind === 'queue';
    const downstream = (calls: readonly FlowHop[]) => {
      let succeeds = 1;
      let slowest = 0;
      for (const hop of calls) {
        const fails = Math.pow(tryFailure.get(hop.id) ?? 0, retries + 1);
        succeeds *= 1 - fails;
        const callee = state.nodes.get(hop.to);
        if (callee && !inputs.broken.has(hop.arrowId)) {
          // A caller waits no longer than its timeout.
          const waited =
            node.role === 'component'
              ? Math.min(callee.totalLatencyMs, node.settings.timeoutMs)
              : callee.totalLatencyMs;
          slowest = Math.max(slowest, waited);
        }
      }
      return { succeeds, slowest };
    };

    let succeedsPast = 1;
    let waitsPast = 0;
    if (!async && node.outgoing.length > 0) {
      if (node.role === 'decision' && node.answers.length > 0) {
        succeedsPast = 0;
        for (const answer of node.answers) {
          const share = shares.get(answer.hops[0]!.id) ?? 0;
          const { succeeds, slowest } = downstream(answer.hops);
          succeedsPast += share * succeeds;
          waitsPast += share * slowest;
        }
      } else {
        const { succeeds, slowest } = downstream(node.outgoing);
        const passes = passedOn(node);
        succeedsPast = 1 - passes + passes * succeeds;
        waitsPast = passes * slowest;
      }
    }

    const failure = 1 - (1 - ownFailure) * succeedsPast;
    const totalLatencyMs = answersInMs + waitsPast;

    // Sent on down each arrow: its share of what got through, and again for
    // every retry of the tries that failed.
    for (const hop of node.outgoing) {
      const fails = tryFailure.get(hop.id) ?? 0;
      let tries = 1;
      for (let k = 1, chance = fails; k <= retries; k++, chance *= fails) tries += chance;
      const sent = served * (shares.get(hop.id) ?? 0) * passedOn(node) * tries;
      hops.set(hop.id, { sent, failure: Math.pow(fails, retries + 1) });
    }

    let health: SimHealth = 'ok';
    if (isDown) health = 'down';
    else if (node.role === 'component') {
      if (ownFailure >= 0.05 || (load >= 1 && backlog > before.backlog)) health = 'overloaded';
      else if (load >= 0.75) health = 'busy';
    }

    nodes.set(node.key, {
      arriving: sentIn,
      served,
      backlog,
      load,
      ownFailure,
      failure,
      latencyMs,
      totalLatencyMs,
      health,
    });
  }

  return { step: state.step + 1, nodes, hops, random };
}

/** The system after `seconds` of its time from the start. */
export function runSim(
  model: SimModel,
  inputs: SimInputs,
  seconds: number,
  from: SimState = startSim(model, inputs.seed),
): SimState {
  let state = from;
  const steps = Math.round(seconds / SIM_STEP_S);
  for (let i = 0; i < steps; i++) state = stepSim(model, state, inputs);
  return state;
}

/** The system as a whole, as its users see it. */
export function simTotals(model: SimModel, state: SimState): SimTotals {
  let offered = 0;
  let answered = 0;
  let waited = 0;
  let bottleneck: string | null = null;
  let mostLoad = 0.85;
  for (const node of model.nodes.values()) {
    const now = state.nodes.get(node.key);
    if (!now) continue;
    if (node.isSource && node.role === 'component') {
      offered += now.arriving;
      answered += now.arriving * (1 - now.failure);
      waited += now.arriving * now.totalLatencyMs;
    }
    if (node.role === 'component' && !node.isSource && now.load >= mostLoad) {
      mostLoad = now.load;
      bottleneck = node.key;
    }
  }
  const latencyMs = offered > 0 ? waited / offered : 0;
  return {
    offered,
    availability: offered > 0 ? answered / offered : 1,
    latencyMs,
    p95Ms: latencyMs * P95_FACTOR,
    bottleneck,
  };
}
