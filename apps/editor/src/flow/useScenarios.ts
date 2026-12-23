import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { FlowGraph, SimModel } from '@canvasflow/canvas-engine';
import { MOST_SCENARIOS, type FlowScenario, type FlowScenariosStore } from './flow-scenarios-store';
import {
  measureScenario,
  sameSetup,
  setupKey,
  type ScenarioResult,
  type ScenarioSetup,
} from './flow-scenarios';

/**
 * The board's scenarios, and the one this screen is running: put in place
 * with a click, and measured on the system as it is built — again each time
 * a box's settings change while it runs, so a change to the design shows
 * straight away as better or worse than the run before.
 *
 * What a run finds is kept on the board for the next run to be set beside,
 * by anyone who may change the board; for anyone else it stays on screen.
 */

/** How long a change is left to settle before measuring again, in milliseconds. */
const SETTLE_MS = 200;

/** The scenario this screen is running. */
export interface ScenarioRun {
  readonly id: string;
  /**
   * What to set this run beside: what the scenario found when it was last
   * run, or with nothing found before, this run's first measure.
   */
  readonly before: ScenarioResult | null;
  /** What this run found, as of the latest measure; null until the first. */
  readonly now: ScenarioResult | null;
  /** What the latest measure was taken on, to tell when it no longer holds. */
  readonly measuredOn: { readonly model: SimModel; readonly setup: string } | null;
}

interface ScenariosOptions {
  readonly store: FlowScenariosStore;
  /** Whether a load test is running, which scenarios belong to. */
  readonly on: boolean;
  readonly model: SimModel;
  readonly graph: FlowGraph;
  /** What is tried on the system now. */
  readonly setup: ScenarioSetup;
  readonly apply: (setup: ScenarioSetup) => void;
}

export interface Scenarios {
  readonly list: readonly FlowScenario[];
  readonly canEdit: boolean;
  readonly full: boolean;
  readonly running: ScenarioRun | null;
  /** The setup has been changed since the running scenario was put in place. */
  readonly changed: boolean;
  /** A measure of the running scenario is on its way. */
  readonly working: boolean;
  run: (id: string) => void;
  /** Save what is tried now under a name, and run it. */
  save: (name: string) => void;
  rename: (id: string, name: string) => void;
  /** Put what is tried now in place of a scenario's setup, and run it. */
  update: (id: string) => void;
  remove: (id: string) => void;
}

export function useScenarios({
  store,
  on,
  model,
  graph,
  setup,
  apply,
}: ScenariosOptions): Scenarios {
  const list = useSyncExternalStore(store.subscribe, store.get, store.get);
  const [run, setRun] = useState<ScenarioRun | null>(null);
  const measuredRef = useRef(false);

  // The running scenario belongs to the load test it was run in.
  const [wasOn, setWasOn] = useState(on);
  if (wasOn !== on) {
    setWasOn(on);
    if (!on) setRun(null);
  }

  const scenario = run ? list.find((each) => each.id === run.id) : undefined;
  const running = scenario ? run : null;
  const changed = Boolean(scenario && !sameSetup(scenario, setup));
  const scenarioId = scenario?.id ?? null;
  const scenarioKey = scenario ? setupKey(scenario) : null;
  // The scenario as it stands, for the measure below to read without being
  // run again each time what a run found is kept, which changes it too.
  const scenarioRef = useRef(scenario);
  useEffect(() => {
    scenarioRef.current = scenario;
  });

  useEffect(() => {
    if (!scenarioId || changed || !scenarioKey) return;
    const id = scenarioId;
    const timer = window.setTimeout(
      () => {
        const measured = scenarioRef.current;
        if (measured?.id !== id) return;
        measuredRef.current = true;
        const found = measureScenario(model, graph, measured, Date.now());
        // A scenario with nothing found before has its first measure to be
        // set beside: what changes to the design make of it after that.
        setRun((was) =>
          was?.id === id
            ? {
                ...was,
                before: was.before ?? found,
                now: found,
                measuredOn: { model, setup: scenarioKey },
              }
            : was,
        );
        store.record(id, found);
      },
      measuredRef.current ? SETTLE_MS : 0,
    );
    return () => window.clearTimeout(timer);
  }, [scenarioId, scenarioKey, changed, model, graph, store]);

  const working = Boolean(
    running &&
    !changed &&
    (running.measuredOn?.model !== model || running.measuredOn.setup !== scenarioKey),
  );

  const start = useCallback((id: string, before: ScenarioResult | null) => {
    measuredRef.current = false;
    setRun({ id, before, now: null, measuredOn: null });
  }, []);

  const runOne = useCallback(
    (id: string) => {
      const chosen = store.get().find((each) => each.id === id);
      if (!chosen) return;
      apply(chosen);
      start(id, chosen.result);
    },
    [store, apply, start],
  );

  const save = useCallback(
    (name: string) => {
      const id = store.save(name, setup);
      if (id) start(id, null);
    },
    [store, setup, start],
  );

  const update = useCallback(
    (id: string) => {
      store.update(id, setup);
      start(id, null);
    },
    [store, setup, start],
  );

  const rename = useCallback((id: string, name: string) => store.rename(id, name), [store]);

  const remove = useCallback(
    (id: string) => {
      store.remove(id);
      setRun((was) => (was?.id === id ? null : was));
    },
    [store],
  );

  const canEdit = store.canEdit();
  return useMemo(
    () => ({
      list,
      canEdit,
      full: list.length >= MOST_SCENARIOS,
      running,
      changed,
      working,
      run: runOne,
      save,
      rename,
      update,
      remove,
    }),
    [list, canEdit, running, changed, working, runOne, save, rename, update, remove],
  );
}
