import { useSyncExternalStore } from 'react';
import { Bookmark, Gauge, ListChecks, TrendingUp } from 'lucide-react';
import type { Shape, SimFinding } from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';
import { formatLocale, useT } from '../i18n';
import { flowShapeName } from './flow-names';
import { FlowSelect } from './FlowSelect';
import { LOAD_TRAFFIC, SPIKE_SECONDS, SPIKE_TRAFFIC, type LoadStore } from './useLoadTest';

interface LoadBarProps {
  store: LoadStore;
  shapesById: ReadonlyMap<string, Shape>;
  traffic: number;
  onTraffic: (traffic: number) => void;
  /** Start a spike, or end the one going early. */
  onToggleSpike: () => void;
  findings: readonly SimFinding[];
  checksOpen: boolean;
  onToggleChecks: () => void;
  resultsOpen: boolean;
  onToggleResults: () => void;
  scenariosOpen: boolean;
  onToggleScenarios: () => void;
}

/** The answered share under which it shows in red: one request in a hundred failing. */
const WORRYING = 0.99;

/**
 * The system as a whole while a load test runs: how much comes in, how much
 * comes back answered, how long it takes on average and for the slowest one
 * in twenty, and what is holding it up — with how much traffic to send in,
 * a sudden burst of it, the checks on how it is set up, the results — how
 * much it takes before it breaks — and the scenarios saved to run again.
 */
export function LoadBar({
  store,
  shapesById,
  traffic,
  onTraffic,
  onToggleSpike,
  findings,
  checksOpen,
  onToggleChecks,
  resultsOpen,
  onToggleResults,
  scenariosOpen,
  onToggleScenarios,
}: LoadBarProps) {
  const t = useT();
  const frame = useSyncExternalStore(store.subscribe, store.get, store.get);
  const count = new Intl.NumberFormat(formatLocale(), { maximumFractionDigits: 0 });
  const percent = new Intl.NumberFormat(formatLocale(), {
    style: 'percent',
    maximumFractionDigits: 1,
  });
  const totals = frame?.totals;
  const bottleneck = totals?.bottleneck
    ? flowShapeName(shapesById.get(totals.bottleneck), t)
    : t('flow.metrics.none');
  const problems = findings.filter((finding) => finding.severity === 'problem').length;
  const spikeLeft = frame?.spikeLeft ?? 0;

  const figure = (label: string, value: string, worrying = false) => (
    <span className="flex flex-col leading-tight">
      <span className={cn('font-semibold tabular-nums', worrying && 'text-(--color-danger)')}>
        {value}
      </span>
      <span className="text-[10px] text-neutral-500 dark:text-neutral-400">{label}</span>
    </span>
  );

  return (
    <div
      data-testid="load-bar"
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 rounded-card border border-(--dock-border-color) bg-(--dock-bg-color) px-3 py-1.5 text-xs text-neutral-950 backdrop-blur-xl backdrop-saturate-150 dark:text-neutral-50"
    >
      {figure(t('flow.metrics.in'), `${count.format(totals?.offered ?? 0)}/s`)}
      {figure(
        t('flow.metrics.answered'),
        percent.format(totals?.availability ?? 1),
        (totals?.availability ?? 1) < WORRYING,
      )}
      {figure(t('flow.metrics.average'), `${count.format(totals?.latencyMs ?? 0)} ms`)}
      {figure(t('flow.metrics.slowest'), `${count.format(totals?.p95Ms ?? 0)} ms`)}
      <span data-testid="load-bottleneck">
        {figure(t('flow.metrics.bottleneck'), bottleneck, Boolean(totals?.bottleneck))}
      </span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden="true" className="text-neutral-500 dark:text-neutral-400">
          {t('flow.traffic')}
        </span>
        <FlowSelect
          label={t('flow.traffic')}
          value={traffic}
          options={LOAD_TRAFFIC.map((each) => ({
            value: each,
            label: `${new Intl.NumberFormat(formatLocale()).format(each)}×`,
          }))}
          onChange={onTraffic}
          width="w-16"
          testId="load-traffic"
        />
      </span>
      <button
        type="button"
        onClick={onToggleSpike}
        aria-pressed={spikeLeft > 0}
        title={t('flow.spikeHint', {
          times: count.format(SPIKE_TRAFFIC),
          seconds: count.format(SPIKE_SECONDS),
        })}
        data-testid="load-spike"
        className="flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 tabular-nums hover:bg-(--button-hover-bg) aria-pressed:bg-red-500/10 aria-pressed:text-(--color-danger)"
      >
        <TrendingUp aria-hidden="true" className="size-3.5" />
        {spikeLeft > 0
          ? t('flow.spikeLeft', { seconds: count.format(Math.ceil(spikeLeft)) })
          : t('flow.spike')}
      </button>
      <button
        type="button"
        onClick={onToggleChecks}
        aria-pressed={checksOpen}
        data-testid="load-checks"
        className="flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-(--button-hover-bg) aria-pressed:bg-(--button-hover-bg)"
      >
        <ListChecks aria-hidden="true" className="size-3.5" />
        {t('flow.checks', { count: findings.length })}
        {problems > 0 && (
          <span aria-hidden="true" className="size-1.5 rounded-full bg-(--color-danger)" />
        )}
      </button>
      <button
        type="button"
        onClick={onToggleResults}
        aria-pressed={resultsOpen}
        data-testid="load-results"
        className="flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-(--button-hover-bg) aria-pressed:bg-(--button-hover-bg)"
      >
        <Gauge aria-hidden="true" className="size-3.5" />
        {t('flow.results')}
      </button>
      <button
        type="button"
        onClick={onToggleScenarios}
        aria-pressed={scenariosOpen}
        data-testid="load-scenarios"
        className="flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-(--button-hover-bg) aria-pressed:bg-(--button-hover-bg)"
      >
        <Bookmark aria-hidden="true" className="size-3.5" />
        {t('flow.scenarios')}
      </button>
    </div>
  );
}
