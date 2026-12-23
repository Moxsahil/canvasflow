import { describe, expect, it } from 'vitest';
import type { SimTotals } from '@canvasflow/canvas-engine';
import { createLoadHistory, HISTORY_SECONDS, STEPS_PER_POINT } from './load-history';

const totals = (availability: number, p95Ms = 100): SimTotals => ({
  offered: 100,
  availability,
  latencyMs: p95Ms / 3,
  p95Ms,
  bottleneck: null,
});

describe('load history', () => {
  it('keeps a point a second of the system’s time', () => {
    const history = createLoadHistory();
    history.record(10, totals(1));
    history.record(15, totals(0.5));
    history.record(20, totals(0.9, 250));
    expect(history.get().points).toEqual([
      { step: 10, answered: 1, p95Ms: 100 },
      { step: 20, answered: 0.9, p95Ms: 250 },
    ]);
  });

  it('keeps only the last minute, marks and all', () => {
    const history = createLoadHistory();
    history.mark({ step: 5, kind: 'spike' });
    const last = (HISTORY_SECONDS + 10) * STEPS_PER_POINT;
    for (let step = STEPS_PER_POINT; step <= last; step += STEPS_PER_POINT) {
      history.record(step, totals(1));
    }
    const { points, marks } = history.get();
    expect(points).toHaveLength(HISTORY_SECONDS);
    expect(points[0]!.step).toBe(last - (HISTORY_SECONDS - 1) * STEPS_PER_POINT);
    expect(marks).toEqual([]);
  });

  it('marks what was done, once for each thing at a time', () => {
    const history = createLoadHistory();
    history.mark({ step: 30, kind: 'traffic', traffic: 2 });
    history.mark({ step: 30, kind: 'traffic', traffic: 3 });
    history.mark({ step: 30, kind: 'fault' });
    expect(history.get().marks).toEqual([
      { step: 30, kind: 'traffic', traffic: 3 },
      { step: 30, kind: 'fault' },
    ]);
  });

  it('tells whoever listens, and empties', () => {
    const history = createLoadHistory();
    let heard = 0;
    const stop = history.subscribe(() => heard++);
    history.record(10, totals(1));
    history.mark({ step: 10, kind: 'repair' });
    history.clear();
    expect(history.get()).toEqual({ points: [], marks: [] });
    expect(heard).toBe(3);
    stop();
    history.record(10, totals(1));
    expect(heard).toBe(3);
  });
});
