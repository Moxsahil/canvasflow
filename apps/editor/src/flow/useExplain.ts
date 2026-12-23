import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  findBreakingPoint,
  type BreakingPoint,
  type ComponentOverrides,
  type FlowGraph,
  type Shape,
  type SimFaults,
} from '@canvasflow/canvas-engine';
import { DIAGRAM_LIMIT_REACHED, type DiagramUsage, type FlowExplainEnd } from '@canvasflow/types';
import type { TranslationKey } from '../i18n';
import { streamExplain } from './explain-client';
import {
  explainRequest,
  fixOf,
  testFixes,
  withFixes,
  type FixTest,
  type SuggestedFix,
} from './explain-request';
import type { LoadStore, LoadSystem } from './useLoadTest';

/**
 * A load test's results explained by the AI, kept for as long as the test
 * runs so closing the results and opening them again does not lose it.
 *
 * What comes back is shown as it arrives. Once it has, every change the AI
 * suggested is run on the system — on its own, and all that help together —
 * so what the panel says a change does is what the simulation found, never
 * what the AI expected.
 */

export type ExplainFailure = 'limit' | 'busy' | 'unavailable' | 'cut' | 'empty';

export interface Explanation {
  readonly why: readonly string[];
  readonly fixes: readonly SuggestedFix[];
  readonly ideas: readonly string[];
}

export type ExplainState =
  | { readonly status: 'idle' }
  | ({ readonly status: 'working' } & Explanation)
  | ({
      readonly status: 'done';
      /** What each change does, once tested; null while the tests run. */
      readonly tests: {
        readonly each: readonly FixTest[];
        readonly together: BreakingPoint | null;
      } | null;
      readonly usage: DiagramUsage;
    } & Explanation)
  | { readonly status: 'failed'; readonly failure: ExplainFailure };

export interface Explain {
  readonly state: ExplainState;
  /** The system has changed since it was explained. */
  readonly stale: boolean;
  /** The changes applied from this explanation, by their place in it. */
  readonly applied: ReadonlySet<number>;
  ask: () => void;
  /** Apply some of the changes suggested, by their place in the list. */
  apply: (indexes: readonly number[]) => void;
}

interface ExplainOptions {
  /** Whether a load test is running, which the explanation belongs to. */
  readonly on: boolean;
  readonly boardId: string;
  readonly token: string | null;
  /** Signed in to an account on a board kept on the server, which the AI needs. */
  readonly signedIn: boolean;
  readonly onNeedAccount: () => void;
  readonly locale: string;
  readonly t: (key: TranslationKey) => string;
  readonly designed: LoadSystem;
  readonly tried: LoadSystem | null;
  readonly graph: FlowGraph;
  readonly shapesById: ReadonlyMap<string, Shape>;
  readonly overrides: ComponentOverrides;
  readonly store: LoadStore;
  readonly traffic: number;
  readonly faults: SimFaults;
  readonly broken: ReadonlySet<string>;
  /** Put a change on the board's settings for a box. */
  readonly onApply: (fix: SuggestedFix) => void;
}

const IDLE: ExplainState = { status: 'idle' };

/** What was asked about: to tell when the system has moved on since. */
interface Asked {
  /** The arrows and settings, written out, as they were. */
  readonly graph: string;
  readonly overrides: ComponentOverrides;
  readonly inputs: LoadSystem['inputs'];
  readonly baseline: BreakingPoint;
}

/** The arrows a system runs along, written out: what moving a box leaves alone. */
function graphKey(graph: FlowGraph): string {
  return graph.hops.map((hop) => `${hop.from}>${hop.to}`).join(' ');
}

/** The boxes' settings, written out the same whatever order they were set in. */
function overridesKey(overrides: ComponentOverrides): string {
  return JSON.stringify(
    [...overrides]
      .map(([id, settings]) => [id, Object.entries(settings).sort()] as const)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
}

function failureOf(end: FlowExplainEnd): ExplainFailure {
  if (end.reason === 'busy') return 'busy';
  if (end.reason === 'empty' || end.reason === 'refused') return 'empty';
  return 'unavailable';
}

export function useExplain(options: ExplainOptions): Explain {
  const [state, setState] = useState<ExplainState>(IDLE);
  const [applied, setApplied] = useState<ReadonlySet<number>>(new Set());
  const [asked, setAsked] = useState<Asked | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  // The explanation belongs to the load test it was asked in.
  const { on } = options;
  useEffect(() => {
    if (on) return;
    abortRef.current?.abort();
    abortRef.current = null;
    setState(IDLE);
    setAsked(null);
    setApplied(new Set());
  }, [on]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const ask = useCallback(() => {
    const now = optionsRef.current;
    if (!now.signedIn || !now.token) {
      now.onNeedAccount();
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const designed = findBreakingPoint(now.designed.model, now.designed.inputs);
    const tried = now.tried ? findBreakingPoint(now.tried.model, now.tried.inputs) : null;
    const built = explainRequest({
      boardId: now.boardId,
      locale: now.locale,
      model: now.designed.model,
      graph: now.graph,
      shapesById: now.shapesById,
      traffic: now.traffic,
      now: now.store.get()?.totals ?? null,
      designed,
      tried,
      faults: now.faults,
      broken: now.broken,
      t: now.t,
    });
    if (!built) return;
    const thisAsk: Asked = {
      graph: graphKey(now.graph),
      overrides: now.overrides,
      inputs: now.designed.inputs,
      baseline: designed,
    };
    setAsked(thisAsk);
    setApplied(new Set());

    const explanation = { why: [] as string[], fixes: [] as SuggestedFix[], ideas: [] as string[] };
    const show = () =>
      setState({
        status: 'working',
        why: [...explanation.why],
        fixes: [...explanation.fixes],
        ideas: [...explanation.ideas],
      });
    show();

    const live = () => abortRef.current === controller;
    streamExplain(
      now.token,
      built.request,
      (line) => {
        if (!live()) return;
        if (line.t === 'why') explanation.why.push(line.text);
        else if (line.t === 'idea') explanation.ideas.push(line.text);
        else {
          const fix = fixOf(line, built);
          if (fix) explanation.fixes.push(fix);
        }
        show();
      },
      controller.signal,
    )
      .then((outcome) => {
        if (!live()) return;
        if (outcome.kind === 'refused') {
          const { code, status } = outcome.refusal;
          if (code === 'sign-in-required') {
            setState(IDLE);
            optionsRef.current.onNeedAccount();
            return;
          }
          setState({
            status: 'failed',
            failure:
              code === DIAGRAM_LIMIT_REACHED ? 'limit' : status === 429 ? 'busy' : 'unavailable',
          });
          return;
        }
        if (outcome.kind === 'cut') {
          setState({ status: 'failed', failure: 'cut' });
          return;
        }
        if (!outcome.end.ok || explanation.why.length === 0) {
          setState({ status: 'failed', failure: failureOf(outcome.end) });
          return;
        }
        const done = { ...explanation, usage: outcome.end.usage };
        setState({ status: 'done', ...done, tests: null });
        // Each change put to the test on the system as it was when asked
        // about, a moment later so the words show first.
        window.setTimeout(() => {
          if (!live()) return;
          const { graph, shapesById } = optionsRef.current;
          const tests = testFixes({
            graph,
            shapesById,
            overrides: thisAsk.overrides,
            inputs: thisAsk.inputs,
            baseline: thisAsk.baseline,
            fixes: done.fixes,
          });
          setState({ status: 'done', ...done, tests });
        }, 0);
      })
      .catch(() => {
        if (!live() || controller.signal.aborted) return;
        setState({ status: 'failed', failure: 'unavailable' });
      });
  }, []);

  const apply = useCallback(
    (indexes: readonly number[]) => {
      if (state.status !== 'done') return;
      const { onApply } = optionsRef.current;
      for (const index of indexes) {
        const fix = state.fixes[index];
        if (fix) onApply(fix);
      }
      setApplied((was) => new Set([...was, ...indexes]));
    },
    [state],
  );

  // Changed since, other than by the changes applied from it: arrows drawn
  // or taken away, or settings changed by hand or by somebody else.
  const nowKey = useMemo(
    () => `${graphKey(options.graph)}|${overridesKey(options.overrides)}`,
    [options.graph, options.overrides],
  );
  const expectedKey = useMemo(() => {
    if (!asked || state.status !== 'done') return null;
    const fixes = state.fixes.filter((_, index) => applied.has(index));
    return `${asked.graph}|${overridesKey(withFixes(asked.overrides, fixes))}`;
  }, [asked, state, applied]);
  const stale = expectedKey !== null && expectedKey !== nowKey;

  return { state, stale, applied, ask, apply };
}
