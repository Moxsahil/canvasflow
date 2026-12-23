import { decisionAnswer, type FlowChoices, type FlowGraph, type FlowHop } from './graph.js';

/**
 * The timing of a flow: one wave at a time, out from the sources.
 *
 * A packet leaves every source together, and a shape sends one down each of
 * its arrows as soon as the first packet lands on it. So a wave moves through
 * the board in stages — stage 0 is the hops leaving the sources, stage 1 the
 * hops leaving what those reach, and so on — and every hop takes the same time
 * however long its arrow is drawn, so stages land together and the eye can
 * follow which part of the drawing the wave has got to. When the last stage
 * lands there is a short rest, and the next wave sets off.
 *
 * A decision sends its packets down only the arrows of the answer chosen for
 * it, and its other answers are off the route: nothing travels them, or
 * whatever only they lead to.
 *
 * A broken arrow is where the flow stops: its packet is lost halfway along,
 * and nothing it would have reached is reached through it. Whatever is then
 * reached by no other way goes quiet, which is the point — breaking an arrow
 * shows everything downstream that depends on it.
 *
 * Time is one number, the clock, counted in stages. Everything about a moment
 * is worked out from it on the spot, so drawing the flow is a loop that moves
 * the clock and reads it, with nothing to keep in step.
 */

/** How long one stage takes at normal speed, in milliseconds. */
export const FLOW_STAGE_MS = 1250;

/** The rest between one wave landing and the next leaving, in stages. */
export const FLOW_REST = 0.8;

/**
 * The most one frame moves the clock, in milliseconds of normal speed. A tab
 * that comes back after a while in the background carries on from where it was
 * instead of leaping ahead.
 */
export const FLOW_MAX_FRAME_MS = 80;

/** How far along a broken arrow its packet gets before it is lost, 0–1. */
export const FLOW_BROKEN_REACH = 0.5;

/**
 * When a shape starts to show that a packet has landed on it, in stages after
 * the packet left — just before it arrives, so the glow meets the packet
 * rather than following it — and how long the glow takes to fade.
 */
const GLOW_START = 0.96;
const GLOW_FADE = 0.8;

/** A hop and when, in a wave, its packet sets off. */
export interface WaveHop extends FlowHop {
  /** The stage its packet sets off on, or -1 when no packet reaches it. */
  readonly stage: number;
  /** Whether its arrow is broken. */
  readonly broken: boolean;
  /**
   * Whether the route the decisions make runs along it, whatever is broken. A
   * hop off the route is one a decision turned away from, or one only such a
   * way leads to.
   */
  readonly taken: boolean;
}

export interface FlowWave {
  /** Every hop of the graph, in the graph's order. */
  readonly hops: readonly WaveHop[];
  /** How many stages one wave has; at least 1. */
  readonly stages: number;
  /** One wave and the rest after it, in stages: how often the clock comes round. */
  readonly period: number;
  /** How many of the graph's arrows are broken. */
  readonly brokenArrows: number;
  /** How many hops on the route no packet reaches, because the arrows into them are broken. */
  readonly quietHops: number;
}

/** One step of a wave: the hops whose packets set off together. */
export interface FlowStep {
  readonly stage: number;
  readonly hops: readonly WaveHop[];
}

const NO_CHOICES: FlowChoices = new Map();

/**
 * The stages of a wave through this graph, with these arrows broken and these
 * answers chosen at its decisions.
 *
 * A breadth-first walk from the sources, so each shape is reached at the
 * earliest stage any way to it allows, and sends its packets on from there —
 * down every way it has, or at a decision the arrows of the answer taken. A broken arrow's
 * hop still has its stage — its packet sets off and is lost — but the walk
 * does not go on past it.
 */
export function stageFlow(
  graph: FlowGraph,
  broken: ReadonlySet<string>,
  choices: FlowChoices = NO_CHOICES,
): FlowWave {
  const waysOut = (key: string): readonly FlowHop[] =>
    decisionAnswer(graph, choices, key)?.hops ?? graph.outgoing.get(key) ?? [];

  // The route: everything the decisions lead along, as if nothing were broken.
  const route = new Set<string>();
  const seen = new Set<string>();
  const stack = [...graph.sources];
  while (stack.length > 0) {
    const key = stack.pop()!;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const hop of waysOut(key)) {
      route.add(hop.id);
      stack.push(hop.to);
    }
  }

  const stageOf = new Map<string, number>();
  const visited = new Set<string>();
  const queue: Array<readonly [string, number]> = graph.sources.map((key) => [key, 0] as const);
  for (let i = 0; i < queue.length; i++) {
    const [key, stage] = queue[i]!;
    if (visited.has(key)) continue;
    visited.add(key);
    for (const hop of waysOut(key)) {
      stageOf.set(hop.id, stage);
      if (!broken.has(hop.arrowId)) queue.push([hop.to, stage + 1]);
    }
  }

  let last = 0;
  let quietHops = 0;
  const brokenArrows = new Set<string>();
  const hops = graph.hops.map((hop): WaveHop => {
    const stage = stageOf.get(hop.id) ?? -1;
    const isBroken = broken.has(hop.arrowId);
    const taken = route.has(hop.id);
    if (stage >= 0) last = Math.max(last, stage);
    else if (taken) quietHops += 1;
    if (isBroken) brokenArrows.add(hop.arrowId);
    return { ...hop, stage, broken: isBroken, taken };
  });

  const stages = last + 1;
  return {
    hops,
    stages,
    period: stages + FLOW_REST,
    brokenArrows: brokenArrows.size,
    quietHops,
  };
}

/**
 * The clock after `elapsedMs` of real time at `speed` (1 is normal speed),
 * moved by no more than `FLOW_MAX_FRAME_MS` of normal speed at a time.
 */
export function advanceFlowClock(clock: number, elapsedMs: number, speed: number): number {
  const step = Math.min(FLOW_MAX_FRAME_MS, Math.max(0, elapsedMs));
  return clock + (step * Math.max(0, speed)) / FLOW_STAGE_MS;
}

/**
 * How far along its hop a packet is at this moment, 0 at the end it leaves
 * and 1 at the end it lands on; null when the hop has no packet on it.
 */
export function packetProgress(wave: FlowWave, hop: WaveHop, clock: number): number | null {
  if (hop.stage < 0) return null;
  const along = wavePhase(wave, clock) - hop.stage;
  const reach = hop.broken ? FLOW_BROKEN_REACH : 1;
  return along >= 0 && along <= reach ? along : null;
}

/**
 * How strongly the end a hop lands on shows its packet landing at this moment,
 * 0–1: full as the packet arrives, fading to nothing over the next stage.
 * Always 0 on a broken arrow, whose packet never arrives.
 */
export function landingGlow(wave: FlowWave, hop: WaveHop, clock: number): number {
  if (hop.stage < 0 || hop.broken) return 0;
  const since = wavePhase(wave, clock) - hop.stage - GLOW_START;
  return since > 0 && since < GLOW_FADE ? 1 - since / GLOW_FADE : 0;
}

/**
 * How strongly each shape shows a packet landing on it at this moment, for the
 * shapes that are showing one: the strongest of the hops landing on it.
 */
export function landingGlows(wave: FlowWave, clock: number): Map<string, number> {
  const glows = new Map<string, number>();
  for (const hop of wave.hops) {
    if (hop.toShapeId === null) continue;
    const glow = landingGlow(wave, hop, clock);
    if (glow > (glows.get(hop.toShapeId) ?? 0)) glows.set(hop.toShapeId, glow);
  }
  return glows;
}

/** The steps of a wave in order, each with the hops that set off on it. */
export function waveSteps(wave: FlowWave): FlowStep[] {
  const steps: FlowStep[] = [];
  for (let stage = 0; stage < wave.stages; stage++) {
    const hops = wave.hops.filter((hop) => hop.stage === stage);
    if (hops.length > 0) steps.push({ stage, hops });
  }
  return steps;
}

/** The stage a wave is on at this moment, or -1 while it rests before the next. */
export function waveStageAt(wave: FlowWave, clock: number): number {
  const stage = Math.floor(wavePhase(wave, clock));
  return stage < wave.stages ? stage : -1;
}

/** Where in the current wave the clock is, in stages from its start. */
function wavePhase(wave: FlowWave, clock: number): number {
  const phase = clock % wave.period;
  return phase < 0 ? phase + wave.period : phase;
}
