import type * as Y from 'yjs';
import { FAULT_KINDS, type FaultKind } from '@canvasflow/canvas-engine';
import type { ScenarioResult, ScenarioSetup, ScenarioVerdict } from './flow-scenarios';
import { FLOW_ORIGIN, putBack } from './flow-settings-store';
import { LOAD_TRAFFIC } from './useLoadTest';

/**
 * The board's saved scenarios, kept on it beside the boxes' settings so
 * everyone on the board can run them, and what each found the last time it
 * was run, kept apart from it so a rename and a run at the same moment both
 * stay.
 *
 * Only someone who may change the board saves, renames, changes or deletes a
 * scenario, or keeps what a run found; anyone can run one, which changes only
 * their own screen.
 *
 * Everything read back is checked: the maps are written by every client on
 * the board, and what does not hold up is left out rather than trusted.
 */

/** The most scenarios a board keeps. */
export const MOST_SCENARIOS = 20;

/** The longest a scenario's name can be. */
export const SCENARIO_NAME_MAX = 60;

export interface FlowScenario extends ScenarioSetup {
  readonly id: string;
  readonly name: string;
  /** When it was saved, in milliseconds since 1970. */
  readonly createdAt: number;
  /** What its last run found; null if it has not been run since it was saved or changed. */
  readonly result: ScenarioResult | null;
}

const VERDICTS: readonly ScenarioVerdict[] = ['breaks', 'holds', 'already', 'no-traffic'];

/** A name as kept: spaces tidied, no longer than the most; null with nothing left. */
export function tidyName(name: string): string | null {
  const tidy = name.trim().replace(/\s+/g, ' ').slice(0, SCENARIO_NAME_MAX).trim();
  return tidy.length > 0 ? tidy : null;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((each): each is string => typeof each === 'string') : [];

const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** A setup as kept: plain lists and objects, nothing that has to be rebuilt. */
export function storedSetup(setup: ScenarioSetup): Record<string, unknown> {
  const faults: Record<string, FaultKind[]> = {};
  for (const [shapeId, kinds] of setup.faults) {
    if (kinds.size > 0) faults[shapeId] = [...kinds];
  }
  return {
    traffic: setup.traffic,
    faults,
    broken: [...setup.broken],
    kept: Object.fromEntries(setup.kept),
  };
}

/** A scenario read back, or null if it does not hold up as one. */
export function readScenario(
  id: string,
  value: unknown,
  result: ScenarioResult | null = null,
): FlowScenario | null {
  if (!isRecord(value) || typeof value.name !== 'string') return null;
  const name = tidyName(value.name);
  if (!name) return null;
  const traffic = (LOAD_TRAFFIC as readonly number[]).includes(value.traffic as number)
    ? (value.traffic as number)
    : 1;
  const faults = new Map<string, Set<FaultKind>>();
  if (isRecord(value.faults)) {
    for (const [shapeId, kinds] of Object.entries(value.faults)) {
      const known = strings(kinds).filter((kind): kind is FaultKind =>
        (FAULT_KINDS as readonly string[]).includes(kind),
      );
      if (known.length > 0) faults.set(shapeId, new Set(known));
    }
  }
  const kept = new Map<string, string>();
  if (isRecord(value.kept)) {
    for (const [decisionId, answer] of Object.entries(value.kept)) {
      if (typeof answer === 'string') kept.set(decisionId, answer);
    }
  }
  return {
    id,
    name,
    createdAt: finite(value.createdAt) ? value.createdAt : 0,
    traffic,
    faults,
    broken: new Set(strings(value.broken)),
    kept,
    result,
  };
}

/** What a run found, read back, or null if it does not hold up. */
export function readResult(value: unknown): ScenarioResult | null {
  if (!isRecord(value)) return null;
  const { answered, p95Ms, verdict, at, firstOut, ranAt } = value;
  if (!finite(answered) || !finite(p95Ms) || !finite(ranAt)) return null;
  if (!VERDICTS.includes(verdict as ScenarioVerdict)) return null;
  return {
    answered: Math.min(1, Math.max(0, answered)),
    p95Ms: Math.max(0, p95Ms),
    verdict: verdict as ScenarioVerdict,
    at: finite(at) && at > 0 ? at : null,
    firstOut: typeof firstOut === 'string' ? firstOut : null,
    ranAt,
  };
}

/** A stored scenario without its name, to tell a rename from another setup. */
function setupOf(value: unknown): string | null {
  return isRecord(value) ? JSON.stringify({ ...value, name: null }) : null;
}

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export class FlowScenariosStore {
  private readonly scenarios: Y.Map<unknown>;
  private readonly results: Y.Map<unknown>;
  private list: readonly FlowScenario[] = [];
  private readonly listeners = new Set<() => void>();

  constructor(
    yDoc: Y.Doc,
    /** Whether this person may change the board. */
    readonly canEdit: () => boolean,
    private readonly now: () => number = Date.now,
  ) {
    this.scenarios = yDoc.getMap<unknown>('flowScenarios');
    this.results = yDoc.getMap<unknown>('flowScenarioResults');
    this.list = this.readAll();
    const changed = () => {
      this.list = this.readAll();
      for (const listener of this.listeners) listener();
    };
    this.scenarios.observe(changed);
    this.results.observe(changed);
  }

  private readAll(): readonly FlowScenario[] {
    const all: FlowScenario[] = [];
    this.scenarios.forEach((value, id) => {
      const scenario = readScenario(id, value, readResult(this.results.get(id)));
      if (scenario) all.push(scenario);
    });
    // Newest first.
    return all.sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
  }

  /** Every scenario, newest first: the same list until something changes. */
  get = (): readonly FlowScenario[] => this.list;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** What a board edit may change in passing, and so has to be undone with it. */
  get undoScope(): Y.Map<unknown>[] {
    return [this.scenarios, this.results];
  }

  /**
   * The scenarios as an earlier version kept them, inside the edit that
   * restores it. What one found stays with it only while it asks the same.
   */
  restore(kept: Readonly<Record<string, unknown>>): void {
    if (!this.canEdit()) return;
    for (const id of [...this.results.keys()]) {
      if (setupOf(this.scenarios.get(id)) !== setupOf(kept[id])) this.results.delete(id);
    }
    putBack(this.scenarios, kept);
  }

  private write(edit: () => void): void {
    this.scenarios.doc?.transact(edit, FLOW_ORIGIN);
  }

  /** Whether another can be saved. */
  get full(): boolean {
    return this.list.length >= MOST_SCENARIOS;
  }

  /** Save a setup under a name; its id, or null if it could not be. */
  save(name: string, setup: ScenarioSetup): string | null {
    const tidy = tidyName(name);
    if (!this.canEdit() || !tidy || this.full) return null;
    const id = newId();
    this.write(() =>
      this.scenarios.set(id, { name: tidy, createdAt: this.now(), ...storedSetup(setup) }),
    );
    return id;
  }

  rename(id: string, name: string): void {
    const tidy = tidyName(name);
    const was = this.scenarios.get(id);
    if (!this.canEdit() || !tidy || !isRecord(was)) return;
    this.write(() => this.scenarios.set(id, { ...was, name: tidy }));
  }

  /** Put another setup in its place; what it found before no longer holds. */
  update(id: string, setup: ScenarioSetup): void {
    const was = this.scenarios.get(id);
    if (!this.canEdit() || !isRecord(was)) return;
    this.write(() => {
      this.scenarios.set(id, { name: was.name, createdAt: was.createdAt, ...storedSetup(setup) });
      this.results.delete(id);
    });
  }

  /** Keep what a run found, for the next to be set beside. */
  record(id: string, result: ScenarioResult): void {
    if (!this.canEdit() || !this.scenarios.has(id)) return;
    this.write(() => this.results.set(id, { ...result }));
  }

  remove(id: string): void {
    if (!this.canEdit()) return;
    this.write(() => {
      this.scenarios.delete(id);
      this.results.delete(id);
    });
  }
}
