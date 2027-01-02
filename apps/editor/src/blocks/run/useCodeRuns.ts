import { useCallback, useEffect, useRef, useState } from 'react';
import type { BlockShape } from '@canvasflow/canvas-engine';
import { isRunnable, runCode, type CodeRun } from './run-code';

export interface CodeRuns {
  readonly of: ReadonlyMap<string, CodeRun>;
  run(shape: BlockShape<'code'>): void;
  stop(id: string): void;
  /** Put a block's output away. */
  close(id: string): void;
}

/**
 * The code blocks run on this screen, and what came of it, by shape. Kept here
 * and never on the board: only the person who ran the code sees its output.
 */
export function useCodeRuns(blocks: readonly BlockShape<'code'>[]): CodeRuns {
  const [runs, setRuns] = useState<ReadonlyMap<string, CodeRun>>(new Map());
  const stops = useRef(new Map<string, () => void>());

  const close = useCallback((id: string) => {
    stops.current.get(id)?.();
    stops.current.delete(id);
    setRuns((current) => {
      if (!current.has(id)) return current;
      const next = new Map(current);
      next.delete(id);
      return next;
    });
  }, []);

  const run = useCallback((shape: BlockShape<'code'>) => {
    const { language } = shape.block;
    if (!isRunnable(language)) return;
    stops.current.get(shape.id)?.();
    const stop = runCode(shape.text, language, (state) =>
      setRuns((current) => new Map(current).set(shape.id, state)),
    );
    stops.current.set(shape.id, stop);
  }, []);

  const stop = useCallback((id: string) => stops.current.get(id)?.(), []);

  // A block deleted, or set to a language that does not run, takes its output with it.
  useEffect(() => {
    for (const id of runs.keys()) {
      const block = blocks.find((shape) => shape.id === id);
      if (!block || !isRunnable(block.block.language)) close(id);
    }
  }, [blocks, runs, close]);

  useEffect(() => {
    const running = stops.current;
    return () => {
      for (const stop of running.values()) stop();
      running.clear();
    };
  }, []);

  return { of: runs, run, stop, close };
}
