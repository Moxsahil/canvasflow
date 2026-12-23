import { useEffect, useRef, useState } from 'react';
import { findBreakingPoint, type BreakingPoint } from '@canvasflow/canvas-engine';
import type { LoadSystem } from './useLoadTest';

/**
 * Where the system breaks as it is designed, and with what is made to fail,
 * worked out a moment after either changes — so the panel shows it is at
 * work before the search starts, and a run of changes, a number typed a
 * figure at a time, is searched once.
 */

/** How long a change is left to settle before searching again, in milliseconds. */
const SETTLE_MS = 200;

export interface BreakingPoints {
  readonly designed: BreakingPoint | null;
  readonly tried: BreakingPoint | null;
  /** Still working out the latest: what is shown, if anything, is from before. */
  readonly working: boolean;
}

interface Found {
  readonly designedFor: LoadSystem;
  readonly triedFor: LoadSystem | null;
  readonly designed: BreakingPoint;
  readonly tried: BreakingPoint | null;
}

export function useBreakingPoints(designed: LoadSystem, tried: LoadSystem | null): BreakingPoints {
  const [found, setFound] = useState<Found | null>(null);
  const searchedRef = useRef(false);

  useEffect(() => {
    const timer = window.setTimeout(
      () => {
        searchedRef.current = true;
        setFound({
          designedFor: designed,
          triedFor: tried,
          designed: findBreakingPoint(designed.model, designed.inputs),
          tried: tried ? findBreakingPoint(tried.model, tried.inputs) : null,
        });
      },
      searchedRef.current ? SETTLE_MS : 0,
    );
    return () => window.clearTimeout(timer);
  }, [designed, tried]);

  return {
    designed: found?.designed ?? null,
    tried: found?.tried ?? null,
    working: !found || found.designedFor !== designed || found.triedFor !== tried,
  };
}
