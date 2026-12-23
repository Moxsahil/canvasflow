import { useMemo, useSyncExternalStore } from 'react';
import { Pin, Repeat } from 'lucide-react';
import {
  waveSteps,
  type FlowChoices,
  type FlowGraph,
  type FlowWave,
  type Shape,
} from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';
import { useT } from '../i18n';
import type { FlowArrow } from './flow-arrows';
import { flowShapeName } from './flow-names';
import type { FlowPlayheadStore } from './useFlowMode';
import { flowPanelStyle, type FlowBarPlace } from './flow-place';

interface FlowStepsProps {
  graph: FlowGraph;
  /** Each round's wave: the list is the round the flow is on. */
  waveFor: (round: number) => FlowWave;
  /** The answers decisions are kept on; the rest take turns. */
  kept: FlowChoices;
  arrows: ReadonlyMap<string, FlowArrow>;
  shapesById: ReadonlyMap<string, Shape>;
  playhead: FlowPlayheadStore;
  onGoTo: (stage: number) => void;
  onNextAnswer: (decisionId: string) => void;
  /** Lower down, clear of the flow's controls where they run below the top row. */
  belowTopRow: boolean;
  /** Where the flow's bar stands, to keep under it wherever the two would meet. */
  place: FlowBarPlace | null;
  boardWidth: number;
  /** Across the whole width of a phone. */
  phone: boolean;
}

/** How wide the list is, but on a phone: `w-72`. */
const PANEL_WIDTH = 288;

/**
 * The flow written out: each step of the round's wave in order, with what
 * goes from where to where on it and the words on the arrow it goes along. The
 * step the flow is on is lit as it plays; a click on a step pauses there. A
 * step leaving a decision says whether its answers take turns or it is kept on
 * one, and moves it on to its next.
 */
export function FlowSteps({
  graph,
  waveFor,
  kept,
  arrows,
  shapesById,
  playhead,
  onGoTo,
  onNextAnswer,
  belowTopRow,
  place,
  boardWidth,
  phone,
}: FlowStepsProps) {
  const t = useT();
  // Only this list follows the flow from step to step; the editor does not.
  const { round, stage } = useSyncExternalStore(playhead.subscribe, playhead.get, playhead.get);
  const wave = waveFor(round);
  const steps = useMemo(() => waveSteps(wave), [wave]);
  const name = (shapeId: string | null) =>
    flowShapeName(shapeId ? shapesById.get(shapeId) : undefined, t);
  /** Whether a decision's answers take turns, or what it is kept on. */
  const answerState = (decisionId: string): AnswerState => {
    const keptOn = graph.decisions
      .get(decisionId)
      ?.find((answer) => answer.key === kept.get(decisionId));
    if (!keptOn) return { kept: false, words: t('flow.takingTurns') };
    return {
      kept: true,
      words: keptOn.label ? t('flow.keptOn', { answer: keptOn.label }) : t('flow.keptOnThisWay'),
    };
  };

  return (
    <aside
      aria-label={t('flow.steps')}
      data-testid="flow-steps"
      data-flow-controls=""
      className={cn(
        'absolute z-(--zIndex-layerUI) overflow-y-auto rounded-card border border-(--dock-border-color) bg-(--dock-bg-color) p-1.5 text-neutral-950 backdrop-blur-xl backdrop-saturate-150 dark:text-neutral-50',
        phone ? 'right-2 left-2' : 'right-4 w-72',
      )}
      style={flowPanelStyle({ place, boardWidth, panelWidth: PANEL_WIDTH, phone, belowTopRow })}
    >
      <h2 className="px-2 pt-1 pb-1.5 text-xs font-semibold">{t('flow.steps')}</h2>
      <ol className="flex flex-col gap-0.5">
        {steps.map((step) => (
          <li
            key={step.stage}
            aria-current={step.stage === stage ? 'step' : undefined}
            data-testid="flow-step"
            className="flex gap-2 rounded-lg px-2 py-1.5 aria-[current=step]:bg-(--button-hover-bg)"
          >
            <span
              aria-hidden="true"
              className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full border border-(--dock-border-color) text-[11px] tabular-nums"
            >
              {step.stage + 1}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              {step.hops.map((hop, index) => {
                const label = arrows.get(hop.arrowId)?.shape.label;
                const words = typeof label === 'string' ? label.replace(/\s+/g, ' ').trim() : '';
                // Once a step for each decision, on the first of its arrows.
                const decision =
                  hop.fromShapeId !== null &&
                  graph.decisions.has(hop.fromShapeId) &&
                  !step.hops
                    .slice(0, index)
                    .some((earlier) => earlier.fromShapeId === hop.fromShapeId)
                    ? hop.fromShapeId
                    : null;
                const line = `${name(hop.fromShapeId)} → ${name(hop.toShapeId)}`;
                return (
                  <div key={hop.id} className="flex min-h-5 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onGoTo(step.stage)}
                      title={t('flow.stepNumber', { number: step.stage + 1 })}
                      className="min-w-0 flex-1 cursor-pointer truncate text-left text-xs outline-none hover:underline focus-visible:underline"
                    >
                      {line}
                      {words && (
                        <span className="text-neutral-500 dark:text-neutral-400"> · {words}</span>
                      )}
                      {hop.broken && (
                        <span className="text-(--color-danger)"> · {t('flow.brokenTag')}</span>
                      )}
                    </button>
                    {decision && (
                      <AnswerButton
                        state={answerState(decision)}
                        onClick={() => onNextAnswer(decision)}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </li>
        ))}
      </ol>
    </aside>
  );
}

/** Whether a decision is kept on an answer, and that said in words. */
interface AnswerState {
  readonly kept: boolean;
  readonly words: string;
}

/**
 * What moves a decision on to its next answer, marked with what it does now:
 * a loop while its answers take turns, a pin while it is kept on one.
 */
function AnswerButton({
  state: { kept, words },
  onClick,
}: {
  state: AnswerState;
  onClick: () => void;
}) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${t('flow.nextAnswer')} · ${words}`}
      title={`${words} · ${t('flow.nextAnswer')}`}
      data-testid="flow-next-answer"
      data-kept={kept ? '' : undefined}
      className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-md text-(--color-primary) hover:bg-(--button-hover-bg) focus-visible:shadow-[0_0_0_2px_var(--focus-highlight-color)] focus-visible:outline-none"
    >
      {kept ? (
        <Pin aria-hidden="true" className="size-3.5" />
      ) : (
        <Repeat aria-hidden="true" className="size-3.5" />
      )}
    </button>
  );
}
