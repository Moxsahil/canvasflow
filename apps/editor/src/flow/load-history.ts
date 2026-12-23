import { SIM_STEP_S, type SimTotals } from '@canvasflow/canvas-engine';

/**
 * The last minute of a load test, for the results to draw: how much came
 * back answered and how slow the slowest one in twenty was, once a second of
 * the system's time, and marks where something was done to it — a spike
 * sent, a box made to fail, things repaired, the traffic changed.
 *
 * Kept in the system's time, not the clock on the wall, so a paused test
 * keeps its minute and a fast one fills it sooner.
 */

/** How far back it keeps, in seconds of the system's time. */
export const HISTORY_SECONDS = 60;

/** Steps of the system between one point and the next: a second's worth. */
export const STEPS_PER_POINT = Math.round(1 / SIM_STEP_S);

const KEPT_STEPS = HISTORY_SECONDS * STEPS_PER_POINT;

export interface LoadPoint {
  /** The system's step it was taken at. */
  readonly step: number;
  /** The share answered, 0–1. */
  readonly answered: number;
  /** How long the slowest one in twenty took, in milliseconds. */
  readonly p95Ms: number;
}

export type LoadMarkKind = 'spike' | 'fault' | 'repair' | 'traffic';

export interface LoadMark {
  readonly step: number;
  readonly kind: LoadMarkKind;
  /** For a change of traffic, what it was changed to. */
  readonly traffic?: number;
}

export interface LoadHistory {
  readonly points: readonly LoadPoint[];
  readonly marks: readonly LoadMark[];
}

export interface LoadHistoryStore {
  get: () => LoadHistory;
  subscribe: (listener: () => void) => () => void;
}

export interface WritableLoadHistory extends LoadHistoryStore {
  /** A point for this step, if a second has passed since the last one. */
  record: (step: number, totals: SimTotals) => void;
  mark: (mark: LoadMark) => void;
  clear: () => void;
}

const EMPTY: LoadHistory = { points: [], marks: [] };

export function createLoadHistory(): WritableLoadHistory {
  let history = EMPTY;
  const listeners = new Set<() => void>();
  const set = (next: LoadHistory) => {
    history = next;
    for (const listener of listeners) listener();
  };
  /** Only what is still inside the minute before `step`. */
  const since = (step: number) => step - KEPT_STEPS;

  return {
    get: () => history,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    record: (step, totals) => {
      const last = history.points.at(-1);
      if (last && step - last.step < STEPS_PER_POINT) return;
      const from = since(step);
      set({
        points: [
          ...history.points.filter((point) => point.step > from),
          { step, answered: totals.availability, p95Ms: totals.p95Ms },
        ],
        marks: history.marks.filter((mark) => mark.step > from),
      });
    },
    mark: (mark) => {
      // Two of a kind at once are one thing done.
      if (history.marks.some((each) => each.step === mark.step && each.kind === mark.kind)) {
        set({
          ...history,
          marks: history.marks.map((each) =>
            each.step === mark.step && each.kind === mark.kind ? mark : each,
          ),
        });
        return;
      }
      set({ ...history, marks: [...history.marks, mark] });
    },
    clear: () => {
      if (history !== EMPTY) set(EMPTY);
    },
  };
}
