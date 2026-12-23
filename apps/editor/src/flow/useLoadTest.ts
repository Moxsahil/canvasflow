import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildSimModel,
  checkDesign,
  simTotals,
  startSim,
  stepSim,
  type ComponentOverrides,
  type FlowChoices,
  type FlowGraph,
  type Shape,
  type SimFinding,
  type SimInputs,
  type SimModel,
  type SimState,
  type SimTotals,
} from '@canvasflow/canvas-engine';

/**
 * A load test: the board run as a system, with requests coming in where
 * traffic starts and every box doing what its kind and settings say — see the
 * engine's `simulate.ts` — so what overloads first, and what that does to
 * everything else, can be watched as it happens.
 *
 * It keeps time with the flow it runs in: it plays and pauses with it, and
 * goes as fast as it goes. Arrows broken in the flow are broken here too, and
 * a decision kept on one answer sends all its traffic that way; one taking
 * turns splits its traffic evenly between its answers.
 */

/** What the load test shows, as of its latest step. */
export interface LoadFrame {
  readonly model: SimModel;
  readonly state: SimState;
  readonly totals: SimTotals;
}

/**
 * The latest frame, for the numbers on the boxes and the line of totals to
 * follow without the editor around them drawing again at every step.
 */
export interface LoadStore {
  get: () => LoadFrame | null;
  subscribe: (listener: () => void) => () => void;
}

/** The traffic multipliers offered, lightest first. */
export const LOAD_TRAFFIC = [0.5, 1, 2, 3, 5, 10] as const;

/** How often the system takes a step, in real milliseconds at normal speed: its own step's length. */
const STEP_MS = 100;

/** How often what is shown catches up with the system, in steps. */
const SHOW_EVERY = 2;

const NO_DOWN: ReadonlySet<string> = new Set();

/**
 * The shares a decision gives its answers: all to the answer it is kept on,
 * where it is kept on one, and evenly otherwise.
 */
export function sharesFromKept(
  graph: FlowGraph,
  kept: FlowChoices,
): Map<string, Map<string, number>> {
  const shares = new Map<string, Map<string, number>>();
  for (const [decisionId, answers] of graph.decisions) {
    const keptOn = kept.get(decisionId);
    if (!keptOn || !answers.some((answer) => answer.key === keptOn)) continue;
    shares.set(
      decisionId,
      new Map(answers.map((answer) => [answer.key, answer.key === keptOn ? 1 : 0])),
    );
  }
  return shares;
}

/**
 * A running system carried over to a board that changed under it: what was
 * there keeps where it had got to, and anything new starts from nothing.
 */
export function carryOver(model: SimModel, state: SimState): SimState {
  const fresh = startSim(model, state.random);
  const nodes = new Map(fresh.nodes);
  for (const key of nodes.keys()) {
    const was = state.nodes.get(key);
    if (was) nodes.set(key, was);
  }
  const hops = new Map(fresh.hops);
  for (const id of hops.keys()) {
    const was = state.hops.get(id);
    if (was) hops.set(id, was);
  }
  return { ...state, nodes, hops };
}

interface LoadTestOptions {
  readonly on: boolean;
  readonly graph: FlowGraph;
  readonly shapesById: ReadonlyMap<string, Shape>;
  readonly overrides: ComponentOverrides;
  readonly broken: ReadonlySet<string>;
  readonly kept: FlowChoices;
  readonly playing: boolean;
  readonly speed: number;
  readonly traffic: number;
}

export interface LoadTest {
  readonly model: SimModel;
  readonly store: LoadStore;
  /** What the design check finds, for the system as it is set up now. */
  readonly findings: readonly SimFinding[];
}

export function useLoadTest({
  on,
  graph,
  shapesById,
  overrides,
  broken,
  kept,
  playing,
  speed,
  traffic,
}: LoadTestOptions): LoadTest {
  const model = useMemo(
    () => buildSimModel(graph, shapesById, overrides),
    [graph, shapesById, overrides],
  );
  const inputs: SimInputs = useMemo(
    () => ({
      traffic,
      broken,
      down: NO_DOWN,
      shares: sharesFromKept(graph, kept),
      seed: 1,
    }),
    [traffic, broken, graph, kept],
  );
  // The check runs the system a while to see where its load settles, so only
  // while a load test is on.
  const findings = useMemo(() => (on ? checkDesign(model, inputs) : []), [on, model, inputs]);

  const [store] = useState(() => {
    let frame: LoadFrame | null = null;
    const listeners = new Set<() => void>();
    return {
      get: () => frame,
      set: (next: LoadFrame | null) => {
        frame = next;
        for (const listener of listeners) listener();
      },
      subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    };
  });
  const stateRef = useRef<SimState | null>(null);

  // Started afresh each time a load test is turned on, and put away when off.
  useEffect(() => {
    if (!on) {
      stateRef.current = null;
      store.set(null);
    }
  }, [on, store]);

  useEffect(() => {
    if (!on) return;
    const begin = stateRef.current
      ? carryOver(model, stateRef.current)
      : startSim(model, inputs.seed);
    stateRef.current = begin;
    store.set({ model, state: begin, totals: simTotals(model, begin) });
    if (!playing) return;

    let owed = 0;
    let shown = 0;
    const timer = window.setInterval(() => {
      let state = stateRef.current!;
      owed += speed;
      while (owed >= 1) {
        state = stepSim(model, state, inputs);
        owed -= 1;
      }
      stateRef.current = state;
      if (++shown % SHOW_EVERY === 0) store.set({ model, state, totals: simTotals(model, state) });
    }, STEP_MS);
    return () => window.clearInterval(timer);
  }, [on, playing, speed, model, inputs, store]);

  return { model, store, findings };
}
