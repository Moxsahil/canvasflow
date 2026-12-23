import { Check, CircleAlert, PencilRuler } from 'lucide-react';
import type { BreakingPoint, Shape } from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';
import { Orb } from '@/components/ui/thinking-orbs';
import { DiagramMark } from '../diagrams/DiagramMark';
import { formatLocale, useT } from '../i18n';
import type { FlowExplainSetting } from '@canvasflow/types';
import { flowShapeName } from './flow-names';
import { formatTimes } from './results-text';
import type { SuggestedFix } from './explain-request';
import type { Explain, ExplainFailure } from './useExplain';

const muted = 'text-neutral-500 dark:text-neutral-400';

const heading = `text-[11px] font-semibold ${muted}`;

const quietButtonClasses =
  'flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium hover:bg-(--button-hover-bg)';

/** Each setting as the box's own panel names it, and whether it is shown as a percentage. */
const SETTING_WORDS = {
  capacity: { word: 'flow.setting.capacity', percent: false },
  replicas: { word: 'flow.setting.replicas', percent: false },
  latencyMs: { word: 'flow.setting.latency', percent: false },
  timeoutMs: { word: 'flow.setting.timeout', percent: false },
  retries: { word: 'flow.setting.retries', percent: false },
  hitRate: { word: 'flow.setting.hitRate', percent: true },
  queueLimit: { word: 'flow.setting.queueLimit', percent: false },
  errorRate: { word: 'flow.setting.errorRate', percent: true },
} as const satisfies Record<FlowExplainSetting, { word: string; percent: boolean }>;

const FAILURE_WORDS = {
  limit: 'flow.explain.limit',
  busy: 'flow.explain.busy',
  unavailable: 'flow.explain.failed',
  cut: 'flow.explain.cut',
  empty: 'flow.explain.empty',
} as const satisfies Record<ExplainFailure, string>;

interface FlowExplainProps {
  explain: Explain;
  shapesById: ReadonlyMap<string, Shape>;
  /** Whether this person may change the board, which applying a change does. */
  canEdit: boolean;
}

/**
 * The AI's explanation of the results, under them: why the system breaks
 * where it does, the changes it suggests — each run on the system, with what
 * it really did and a way to apply it — and ideas that need drawing. The AI
 * explains and suggests; every number shown comes from the simulation.
 */
export function FlowExplain({ explain, shapesById, canEdit }: FlowExplainProps) {
  const t = useT();
  const locale = formatLocale();
  const { state, stale, applied } = explain;
  const working = state.status === 'working';
  const shown = state.status === 'working' || state.status === 'done' ? state : null;
  const tests = state.status === 'done' ? state.tests : null;

  const outcome = (point: BreakingPoint) => {
    switch (point.kind) {
      case 'breaks':
        return t('flow.scenarios.breaksAt', { times: formatTimes(point.at, locale) });
      case 'holds':
        return t('flow.scenarios.holdsUpTo', { times: formatTimes(point.upTo, locale) });
      case 'already':
        return t('flow.scenarios.failsAnyway');
      case 'no-traffic':
        return t('flow.scenarios.noTraffic');
    }
  };

  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  /** The change itself, as the box's panel would show it: "Postgres · Copies 1 → 2". */
  const change = (fix: SuggestedFix) => {
    const { word, percent } = SETTING_WORDS[fix.setting];
    const shown = (value: number) => number.format(percent ? value * 100 : value);
    const to = shown(fix.value);
    return `${flowShapeName(shapesById.get(fix.shapeId), t)} · ${t(word)}: ${
      fix.from === null ? to : `${shown(fix.from)} → ${to}`
    }`;
  };

  /** What is left to apply: every change, all at once, when together they go further. */
  const unapplied = shown
    ? shown.fixes.flatMap((_, index) => (applied.has(index) ? [] : [index]))
    : [];

  return (
    <section data-testid="flow-explain" data-status={state.status} className="flex flex-col gap-2">
      {!working && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <button
            type="button"
            onClick={explain.ask}
            data-testid="flow-explain-ask"
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-(--dock-border-color) px-2 py-1 text-xs font-medium hover:bg-(--button-hover-bg)"
          >
            <DiagramMark className="size-3.5 text-(--color-primary)" />
            {state.status === 'idle' ? t('flow.explain.ask') : t('flow.explain.again')}
          </button>
          <span className={cn('text-[11px]', muted)} data-testid="flow-explain-uses">
            {state.status === 'done'
              ? t('flow.explain.left', {
                  left: Math.max(0, state.usage.limit - state.usage.used),
                  limit: state.usage.limit,
                })
              : t('flow.explain.cost')}
          </span>
        </div>
      )}

      {state.status === 'failed' && (
        <p
          className="flex items-start gap-1.5 text-[11px] text-(--color-danger)"
          data-testid="flow-explain-failed"
          data-failure={state.failure}
        >
          <CircleAlert aria-hidden="true" className="mt-px size-3.5 shrink-0" />
          {t(FAILURE_WORDS[state.failure])}
        </p>
      )}

      {state.status === 'working' && state.why.length === 0 && (
        <p
          className={cn('flex items-center gap-2 text-xs', muted)}
          data-testid="flow-explain-working"
        >
          <Orb state="reasoning" size={16} className="text-(--color-primary)" />
          {t('flow.explain.working')}
        </p>
      )}

      {shown && shown.why.length > 0 && (
        <div className="flex flex-col gap-1" data-testid="flow-explain-why">
          <h3 className={heading}>{t('flow.explain.why')}</h3>
          {shown.why.map((sentence, index) => (
            <p key={index} className="text-xs leading-snug">
              {sentence}
            </p>
          ))}
        </div>
      )}

      {shown && shown.fixes.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className={heading}>{t('flow.explain.fixes')}</h3>
          <ul className="flex flex-col gap-1">
            {shown.fixes.map((fix, index) => {
              const test = tests?.each[index];
              const done = applied.has(index);
              return (
                <li
                  key={`${fix.shapeId}-${fix.setting}`}
                  data-testid="flow-explain-fix"
                  data-helps={test ? String(test.helps) : undefined}
                  className="flex items-start gap-2 text-xs"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'mt-1.5 size-1.5 shrink-0 rounded-full',
                      test?.helps === false
                        ? 'bg-neutral-400 dark:bg-neutral-500'
                        : 'bg-(--color-primary)',
                    )}
                  />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={cn(test?.helps === false && muted)}>{fix.text}</span>
                    <span className={cn('text-[11px]', muted)} data-testid="flow-explain-change">
                      {change(fix)}
                    </span>
                    <span className={cn('text-[11px]', muted)} data-testid="flow-explain-tested">
                      {!test
                        ? t('flow.explain.testing')
                        : test.helps
                          ? t('flow.explain.tested', { result: outcome(test.point) })
                          : t('flow.explain.noHelp')}
                    </span>
                  </span>
                  {done ? (
                    <span className={cn('flex items-center gap-1 text-[11px]', muted)}>
                      <Check aria-hidden="true" className="size-3" />
                      {t('flow.explain.applied')}
                    </span>
                  ) : (
                    canEdit &&
                    test?.helps && (
                      <button
                        type="button"
                        onClick={() => explain.apply([index])}
                        data-testid="flow-explain-apply"
                        className={quietButtonClasses}
                      >
                        {t('flow.explain.apply')}
                      </button>
                    )
                  )}
                </li>
              );
            })}
          </ul>
          {tests?.together && unapplied.length > 0 && (
            <div
              className="flex items-center gap-2 text-[11px]"
              data-testid="flow-explain-together"
            >
              <span className="min-w-0 flex-1">
                {t('flow.explain.together', { result: outcome(tests.together) })}
              </span>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => explain.apply(unapplied)}
                  data-testid="flow-explain-apply-all"
                  className={quietButtonClasses}
                >
                  {t('flow.explain.applyAll')}
                </button>
              )}
            </div>
          )}
          {!canEdit && tests && tests.each.some((test) => test.helps) && (
            <p className={cn('text-[11px]', muted)}>{t('flow.explain.viewerApply')}</p>
          )}
        </div>
      )}

      {shown && shown.ideas.length > 0 && (
        <div className="flex flex-col gap-1" data-testid="flow-explain-ideas">
          <h3 className={heading}>{t('flow.explain.ideas')}</h3>
          {shown.ideas.map((idea, index) => (
            <p key={index} className="flex items-start gap-2 text-xs">
              <PencilRuler aria-hidden="true" className={cn('mt-0.5 size-3 shrink-0', muted)} />
              {idea}
            </p>
          ))}
        </div>
      )}

      {stale && (
        <p className={cn('text-[11px]', muted)} data-testid="flow-explain-stale">
          {t('flow.explain.stale')}
        </p>
      )}
      {shown && <p className={cn('text-[11px]', muted)}>{t('flow.explain.note')}</p>}
    </section>
  );
}
