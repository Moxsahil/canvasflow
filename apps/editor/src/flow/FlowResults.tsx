import { Copy, LoaderCircle } from 'lucide-react';
import type { BreakingPoint, Shape } from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';
import { formatLocale, useT } from '../i18n';
import { FlowExplain } from './FlowExplain';
import { flowPanelStyle, type FlowBarPlace } from './flow-place';
import type { LoadHistoryStore } from './load-history';
import { LoadTimeline } from './LoadTimeline';
import { resultsText, verdictOf } from './results-text';
import { useBreakingPoints } from './useBreakingPoints';
import type { Explain } from './useExplain';
import type { LoadStore, LoadSystem } from './useLoadTest';

interface FlowResultsProps {
  designed: LoadSystem;
  tried: LoadSystem | null;
  store: LoadStore;
  history: LoadHistoryStore;
  traffic: number;
  /** The name of the scenario being run, if one is and nothing has been changed since. */
  scenario: string | null;
  shapesById: ReadonlyMap<string, Shape>;
  /** Open a box's settings, to give it more room. */
  onOpen: (shapeId: string) => void;
  /** Put the results, as text, where they can be pasted. */
  onCopy: (text: string) => void;
  /** The AI's explanation of the results. */
  explain: Explain;
  /** Whether this person may change the board, which applying a suggested change does. */
  canEdit: boolean;
  belowTopRow: boolean;
  /** Where the flow's bar stands, to keep under it wherever the two would meet. */
  place: FlowBarPlace | null;
  boardWidth: number;
  phone: boolean;
}

/** How wide the panel is, but on a phone: `w-80`. */
const PANEL_WIDTH = 320;

interface VerdictViewProps {
  point: BreakingPoint;
  shapesById: ReadonlyMap<string, Shape>;
  onOpen: (shapeId: string) => void;
  /** What it is of, where there is more than one. */
  heading: string | null;
  /** Only the box that gives way first, for a second breaking point under the first. */
  brief?: boolean;
  testId: string;
}

/**
 * One breaking point: how much traffic the system takes, in multiples and in
 * requests a second, then the box that gives way first and the ones after
 * it — each opening its settings, to give it more room.
 */
export function VerdictView({
  point,
  shapesById,
  onOpen,
  heading,
  brief = false,
  testId,
}: VerdictViewProps) {
  const t = useT();
  const verdict = verdictOf(point, shapesById, t, formatLocale());
  const { headline, detail } = verdict;
  const boxes = brief ? verdict.boxes.slice(0, 1) : verdict.boxes;
  return (
    <section data-testid={testId} data-kind={point.kind} className="flex flex-col gap-0.5">
      {heading && (
        <h3 className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
          {heading}
        </h3>
      )}
      <p className="text-sm font-semibold" data-testid={`${testId}-headline`}>
        {headline}
      </p>
      {detail && <p className="text-xs text-neutral-500 dark:text-neutral-400">{detail}</p>}
      {boxes.length > 0 && (
        <ul className="mt-1 flex flex-col">
          {boxes.map((box, index) => (
            <li key={box.shapeId}>
              <button
                type="button"
                onClick={() => onOpen(box.shapeId)}
                data-testid="flow-results-box"
                data-shape-id={box.shapeId}
                className={cn(
                  '-mx-1.5 flex w-[calc(100%+0.75rem)] cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-left text-xs hover:bg-(--button-hover-bg)',
                  index > 0 && 'text-neutral-500 dark:text-neutral-400',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-1.5 shrink-0 rounded-full',
                    index === 0 ? 'bg-(--color-primary)' : 'bg-neutral-400 dark:bg-neutral-500',
                  )}
                />
                {box.words}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * What the load test found: how much traffic the system takes before fewer
 * than 99 in 100 requests come back, and what runs out of room first and
 * after it — as it is designed and, with anything made to fail, as it is
 * now — then its last minute, and a way to copy it all as text.
 */
export function FlowResults({
  designed,
  tried,
  store,
  history,
  traffic,
  scenario,
  shapesById,
  onOpen,
  onCopy,
  explain,
  canEdit,
  belowTopRow,
  place,
  boardWidth,
  phone,
}: FlowResultsProps) {
  const t = useT();
  const locale = formatLocale();
  const found = useBreakingPoints(designed, tried);

  const copy = () => {
    if (!found.designed) return;
    onCopy(
      resultsText({
        designed: found.designed,
        tried: found.tried,
        now: store.get()?.totals ?? null,
        traffic,
        scenario,
        shapesById,
        t,
        locale,
      }),
    );
  };

  return (
    <aside
      aria-label={t('flow.results')}
      aria-busy={found.working}
      data-testid="flow-results"
      data-flow-controls=""
      className={cn(
        'absolute z-(--zIndex-layerUI) flex flex-col gap-3 overflow-y-auto rounded-card border border-(--dock-border-color) bg-(--dock-bg-color) px-3 pt-2 pb-2.5 text-neutral-950 backdrop-blur-xl backdrop-saturate-150 dark:text-neutral-50',
        phone ? 'right-2 left-2' : 'right-4 w-80',
      )}
      style={flowPanelStyle({ place, boardWidth, panelWidth: PANEL_WIDTH, phone, belowTopRow })}
    >
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold">{t('flow.results')}</h2>
        {found.working && (
          <span
            data-testid="flow-results-working"
            className="flex items-center gap-1 text-[11px] text-neutral-500 dark:text-neutral-400"
          >
            <LoaderCircle
              aria-hidden="true"
              className="size-3 animate-spin motion-reduce:animate-none"
            />
            {t('flow.results.working')}
          </span>
        )}
      </div>

      {found.designed && (
        <div className={cn('flex flex-col gap-3', found.working && 'opacity-60')}>
          <VerdictView
            point={found.designed}
            shapesById={shapesById}
            onOpen={onOpen}
            heading={found.tried ? t('flow.results.designed') : null}
            testId="flow-results-designed"
          />
          {found.tried && (
            <VerdictView
              point={found.tried}
              shapesById={shapesById}
              onOpen={onOpen}
              heading={t('flow.results.tried')}
              brief
              testId="flow-results-tried"
            />
          )}
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
            {t('flow.results.line')}
          </p>
        </div>
      )}

      <FlowExplain explain={explain} shapesById={shapesById} canEdit={canEdit} />

      <LoadTimeline history={history} />

      <button
        type="button"
        onClick={copy}
        disabled={!found.designed}
        data-testid="flow-results-copy"
        className="flex items-center justify-center gap-1.5 rounded-lg border border-(--dock-border-color) px-2 py-1.5 text-xs font-medium enabled:cursor-pointer enabled:hover:bg-(--button-hover-bg) disabled:opacity-50"
      >
        <Copy aria-hidden="true" className="size-3.5" />
        {t('flow.results.copy')}
      </button>
    </aside>
  );
}
