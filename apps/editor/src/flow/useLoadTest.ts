import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildSimModel,
  checkDesign,
  SIM_STEP_S,
  simTotals,
  startSim,
  stepSim,
  withFaults,
  type ComponentOverrides,
  type FlowChoices,
  type FlowGraph,
  type Shape,
  type SimFaults,
  type SimFinding,
  type SimInputs,
  type SimModel,
  type SimState,
  type SimTotals,
} from '@canvasflow/canvas-engine';
import { createLoadHistory, STEPS_PER_POINT, type LoadHistoryStore } from './load-history';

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
 *
 * Things can be made to go wrong while it runs, to see what the rest does
 * about it: faults tried on boxes — see the engine's `faults.ts` — and a
 * spike, a burst of several times the traffic that dies down on its own.
 *
 * Its last minute is kept for the results to draw, with marks where any of
 * that was done.
 */

/** What the load test shows, as of its latest step. */
export interface LoadFrame {
  /** What the system is run on: the board's model with its faults in place. */
  readonly model: SimModel;
  readonly state: SimState;
  readonly totals: SimTotals;
  /** The boxes with a fault being tried on them, by shape id. */
  readonly faulted: ReadonlySet<string>;
  /** How long the spike has to go, in seconds of the system's time; 0 with none. */
  readonly spikeLeft: number;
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

/** How many times the traffic a spike sends in. */
export const SPIKE_TRAFFIC = 5;

/** How long a spike lasts, in seconds of the system's time. */
export const SPIKE_SECONDS = 10;

const SPIKE_STEPS = Math.round(SPIKE_SECONDS / SIM_STEP_S);

const NONE: ReadonlySet<string> = new Set();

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
  readonly faults: SimFaults;
  readonly playing: boolean;
  readonly speed: number;
  readonly traffic: number;
}

/** A system and what it is run with: enough to try it at any traffic. */
export interface LoadSystem {
  readonly model: SimModel;
  readonly inputs: SimInputs;
}

export interface LoadTest {
  /** The board's model as it is set up, faults left out: what its settings say. */
  readonly model: SimModel;
  readonly store: LoadStore;
  /** Its last minute, for the results. */
  readonly history: LoadHistoryStore;
  /** The system as it is designed: nothing made to fail, no arrow broken. */
  readonly designed: LoadSystem;
  /** The system with what is made to fail and the arrows broken; null with none of either. */
  readonly tried: LoadSystem | null;
  /** What the design check finds, for the system as it is set up now. */
  readonly findings: readonly SimFinding[];
  /** The boxes with a fault being tried on them, by shape id. */
  readonly faulted: ReadonlySet<string>;
  /** Start a spike, or end the one going early. */
  readonly toggleSpike: () => void;
}

export function useLoadTest({
  on,
  graph,
  shapesById,
  overrides,
  broken,
  kept,
  faults,
  playing,
  speed,
  traffic,
}: LoadTestOptions): LoadTest {
  const model = useMemo(
    () => buildSimModel(graph, shapesById, overrides),
    [graph, shapesById, overrides],
  );
  const shares = useMemo(() => sharesFromKept(graph, kept), [graph, kept]);
  const inputs: SimInputs = useMemo(
    () => ({ traffic, broken, down: NONE, shares, seed: 1 }),
    [traffic, broken, shares],
  );
  // The check runs the system a while to see where its load settles, so only
  // while a load test is on. It checks the design, so the faults stay out of it.
  const findings = useMemo(() => (on ? checkDesign(model, inputs) : []), [on, model, inputs]);

  const faulted = useMemo(() => withFaults(model, faults), [model, faults]);
  const running: SimInputs = useMemo(
    () => ({ ...inputs, down: faulted.down }),
    [inputs, faulted.down],
  );
  const spiking: SimInputs = useMemo(
    () => ({ ...running, traffic: running.traffic * SPIKE_TRAFFIC }),
    [running],
  );
  // What the breaking point is searched on: the search sets its own traffic,
  // so a change of traffic leaves these, and the search, alone.
  const designed: LoadSystem = useMemo(
    () => ({ model, inputs: { traffic: 1, broken: NONE, down: NONE, shares, seed: 1 } }),
    [model, shares],
  );
  const tried: LoadSystem | null = useMemo(
    () =>
      faulted.faulted.size > 0 || broken.size > 0
        ? {
            model: faulted.model,
            inputs: { traffic: 1, broken, down: faulted.down, shares, seed: 1 },
          }
        : null,
    [faulted, broken, shares],
  );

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
  const [history] = useState(createLoadHistory);
  const stateRef = useRef<SimState | null>(null);
  /** Steps of the spike still to go. */
  const spikeRef = useRef(0);

  const show = useCallback(
    (state: SimState) =>
      store.set({
        model: faulted.model,
        state,
        totals: simTotals(faulted.model, state),
        faulted: faulted.faulted,
        // Rounded off, so whole seconds read as whole.
        spikeLeft: Math.round(spikeRef.current * SIM_STEP_S * 1000) / 1000,
      }),
    [store, faulted],
  );

  // Started afresh each time a load test is turned on, and put away when off.
  useEffect(() => {
    if (!on) {
      stateRef.current = null;
      spikeRef.current = 0;
      store.set(null);
      history.clear();
    }
  }, [on, store, history]);

  // What is done to the system while it runs is marked where it happened:
  // more made to fail or broken, some of it mended, the traffic changed.
  const tries = useMemo(() => {
    let count = 0;
    for (const kinds of faults.values()) count += kinds.size;
    return count + broken.size;
  }, [faults, broken]);
  const seenRef = useRef<{ traffic: number; tries: number } | null>(null);
  useEffect(() => {
    if (!on) {
      seenRef.current = null;
      return;
    }
    const was = seenRef.current;
    seenRef.current = { traffic, tries };
    if (!was) return;
    const step = stateRef.current?.step ?? 0;
    if (traffic !== was.traffic) history.mark({ step, kind: 'traffic', traffic });
    if (tries > was.tries) history.mark({ step, kind: 'fault' });
    else if (tries < was.tries) history.mark({ step, kind: 'repair' });
  }, [on, traffic, tries, history]);

  useEffect(() => {
    if (!on) return;
    const { model: runOn } = faulted;
    const begin = stateRef.current
      ? carryOver(runOn, stateRef.current)
      : startSim(runOn, running.seed);
    stateRef.current = begin;
    show(begin);
    if (!playing) return;

    let owed = 0;
    let shown = 0;
    const timer = window.setInterval(() => {
      let state = stateRef.current!;
      owed += speed;
      while (owed >= 1) {
        const spike = spikeRef.current > 0;
        state = stepSim(runOn, state, spike ? spiking : running);
        if (spike) spikeRef.current -= 1;
        if (state.step % STEPS_PER_POINT === 0) history.record(state.step, simTotals(runOn, state));
        owed -= 1;
      }
      stateRef.current = state;
      if (++shown % SHOW_EVERY === 0) show(state);
    }, STEP_MS);
    return () => window.clearInterval(timer);
  }, [on, playing, speed, faulted, running, spiking, show, history]);

  const toggleSpike = useCallback(() => {
    spikeRef.current = spikeRef.current > 0 ? 0 : SPIKE_STEPS;
    if (spikeRef.current > 0) history.mark({ step: stateRef.current?.step ?? 0, kind: 'spike' });
    if (stateRef.current) show(stateRef.current);
  }, [show, history]);

  return {
    model,
    store,
    history,
    designed,
    tried,
    findings,
    faulted: faulted.faulted,
    toggleSpike,
  };
}
