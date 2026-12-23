import { useRef, useState, type ReactNode } from 'react';
import {
  BookmarkPlus,
  Ellipsis,
  LoaderCircle,
  Minus,
  Pencil,
  Play,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { FlowGraph, Shape } from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';
import {
  InlineDropdownMenu,
  InlineDropdownMenuContent,
  InlineDropdownMenuItem,
  InlineDropdownMenuSeparator,
  InlineDropdownMenuTrigger,
} from '@/components/ui/inline-dropdown-menu';
import { menuDangerRowClasses } from '@/components/ui/menu-look';
import { formatLocale, useT } from '../i18n';
import { flowPanelStyle, type FlowBarPlace } from './flow-place';
import {
  compareResults,
  describeSetup,
  goneFrom,
  ranOn,
  resultLine,
  type ScenarioChange,
  type ScenarioResult,
} from './flow-scenarios';
import { MOST_SCENARIOS, SCENARIO_NAME_MAX, type FlowScenario } from './flow-scenarios-store';
import type { Scenarios } from './useScenarios';

interface FlowScenariosProps {
  scenarios: Scenarios;
  shapesById: ReadonlyMap<string, Shape>;
  graph: FlowGraph;
  belowTopRow: boolean;
  /** Where the flow's bar stands, to keep under it wherever the two would meet. */
  place: FlowBarPlace | null;
  boardWidth: number;
  phone: boolean;
}

/** How wide the panel is, but on a phone: `w-80`. */
const PANEL_WIDTH = 320;

const muted = 'text-neutral-500 dark:text-neutral-400';

const fieldClasses =
  'h-7 w-full min-w-0 rounded-md border border-(--dock-border-color) bg-transparent px-2 text-xs outline-none focus-visible:shadow-[0_0_0_2px_var(--focus-highlight-color)]';

const quietButtonClasses =
  'flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 py-1 text-xs hover:bg-(--button-hover-bg) disabled:cursor-default disabled:opacity-50';

/**
 * The board's saved scenarios: load tests set up once to run again any time —
 * what each tries, and what it found the last time it was run. Running one
 * puts it in place on this screen and measures it on the system as it is
 * built; set beside the run before, that says whether a change to the design
 * made things better or worse.
 */
export function FlowScenarios({
  scenarios,
  shapesById,
  graph,
  belowTopRow,
  place,
  boardWidth,
  phone,
}: FlowScenariosProps) {
  const t = useT();
  const [naming, setNaming] = useState(false);
  const { list, canEdit, full } = scenarios;

  return (
    <aside
      aria-label={t('flow.scenarios')}
      data-testid="flow-scenarios"
      data-flow-controls=""
      className={cn(
        'absolute z-(--zIndex-layerUI) flex flex-col gap-2 overflow-y-auto rounded-card border border-(--dock-border-color) bg-(--dock-bg-color) px-3 pt-2 pb-2.5 text-neutral-950 backdrop-blur-xl backdrop-saturate-150 dark:text-neutral-50',
        phone ? 'right-2 left-2' : 'right-4 w-80',
      )}
      style={flowPanelStyle({ place, boardWidth, panelWidth: PANEL_WIDTH, phone, belowTopRow })}
    >
      <div className="flex flex-col gap-0.5">
        <h2 className="text-xs font-semibold">{t('flow.scenarios')}</h2>
        <p className={cn('text-[11px]', muted)}>{t('flow.scenarios.shared')}</p>
      </div>

      {canEdit ? (
        naming ? (
          <NameForm
            initial={t('flow.scenarios.defaultName', { number: list.length + 1 })}
            submitLabel={t('common.save')}
            onDone={(name) => {
              setNaming(false);
              if (name) scenarios.save(name);
            }}
          />
        ) : (
          <button
            type="button"
            onClick={() => setNaming(true)}
            disabled={full}
            data-testid="flow-scenario-save"
            className="flex items-center justify-center gap-1.5 rounded-lg border border-(--dock-border-color) px-2 py-1.5 text-xs font-medium enabled:cursor-pointer enabled:hover:bg-(--button-hover-bg) disabled:opacity-50"
          >
            <BookmarkPlus aria-hidden="true" className="size-3.5" />
            {t('flow.scenarios.saveNow')}
          </button>
        )
      ) : (
        <p className={cn('text-[11px]', muted)} data-testid="flow-scenarios-viewer">
          {t('flow.scenarios.viewerNote')}
        </p>
      )}
      {canEdit && full && (
        <p className={cn('text-[11px]', muted)}>
          {t('flow.scenarios.full', { most: MOST_SCENARIOS })}
        </p>
      )}

      {list.length === 0 ? (
        <p className={cn('text-xs', muted)} data-testid="flow-scenarios-none">
          {t('flow.scenarios.none')}
        </p>
      ) : (
        <ul className="-mx-1.5 flex flex-col gap-0.5">
          {list.map((scenario) => (
            <ScenarioRow
              key={scenario.id}
              scenario={scenario}
              scenarios={scenarios}
              shapesById={shapesById}
              graph={graph}
            />
          ))}
        </ul>
      )}
    </aside>
  );
}

interface ScenarioRowProps {
  scenario: FlowScenario;
  scenarios: Scenarios;
  shapesById: ReadonlyMap<string, Shape>;
  graph: FlowGraph;
}

function ScenarioRow({ scenario, scenarios, shapesById, graph }: ScenarioRowProps) {
  const t = useT();
  const locale = formatLocale();
  const [renaming, setRenaming] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const optionsRef = useRef<HTMLButtonElement>(null);
  const { changed, working, canEdit } = scenarios;
  const running = scenarios.running?.id === scenario.id ? scenarios.running : null;
  const active = running !== null;
  const gone = goneFrom(scenario, shapesById);
  const line = (result: ScenarioResult) => resultLine(result, scenario.traffic, t, locale);

  let outcome: ReactNode;
  if (running && changed) {
    outcome = <p className={cn('text-[11px]', muted)}>{t('flow.scenarios.changed')}</p>;
  } else if (running && (working || !running.now)) {
    outcome = (
      <p className={cn('flex items-center gap-1 text-[11px]', muted)}>
        <LoaderCircle
          aria-hidden="true"
          className="size-3 animate-spin motion-reduce:animate-none"
        />
        {t('flow.results.working')}
      </p>
    );
  } else if (running?.now) {
    const { now } = running;
    // Only once there is something else to set it beside.
    const before = running.before && running.before.ranAt !== now.ranAt ? running.before : null;
    outcome = (
      <div className="flex flex-col gap-0.5 text-[11px]" data-testid="flow-scenario-outcome">
        {before && (
          <p className={muted}>
            <span className="font-medium">{t('flow.scenarios.was')}</span> · {line(before)} ·{' '}
            {ranOn(before)}
          </p>
        )}
        <p>
          <span className="font-medium">{t('flow.scenarios.now')}</span> · {line(now)}
        </p>
        {before && <ChangeTag change={compareResults(before, now)} />}
      </div>
    );
  } else {
    outcome = (
      <p className={cn('text-[11px]', muted)} data-testid="flow-scenario-last">
        {scenario.result
          ? `${line(scenario.result)} · ${ranOn(scenario.result)}`
          : t('flow.scenarios.notRun')}
      </p>
    );
  }

  return (
    <li
      data-testid="flow-scenario"
      data-scenario-id={scenario.id}
      data-active={active ? '' : undefined}
      className={cn(
        'flex flex-col gap-1 rounded-lg px-1.5 py-1.5',
        active && 'bg-(--button-hover-bg)',
      )}
    >
      <div className="flex items-start gap-1">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {renaming ? (
            <NameForm
              initial={scenario.name}
              submitLabel={t('common.rename')}
              onDone={(name) => {
                setRenaming(false);
                if (name && name !== scenario.name) scenarios.rename(scenario.id, name);
              }}
            />
          ) : (
            <p className="truncate text-xs font-semibold" data-testid="flow-scenario-name">
              {scenario.name}
            </p>
          )}
          <p className={cn('text-[11px]', muted)} data-testid="flow-scenario-setup">
            {describeSetup(scenario, shapesById, graph, t, locale)}
          </p>
          {gone > 0 && (
            <p className={cn('text-[11px]', muted)}>{t('flow.scenarios.gone', { count: gone })}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => scenarios.run(scenario.id)}
          data-testid="flow-scenario-run"
          className={cn(quietButtonClasses, 'font-medium')}
        >
          <Play aria-hidden="true" className="size-3 text-(--color-primary)" />
          {active ? t('flow.scenarios.runAgain') : t('flow.scenarios.run')}
        </button>
        {canEdit && (
          <InlineDropdownMenu
            modal={false}
            open={menuOpen}
            onOpenChange={(open) => {
              setMenuOpen(open);
              if (!open) setConfirmingDelete(false);
            }}
          >
            <InlineDropdownMenuTrigger asChild>
              <button
                ref={optionsRef}
                type="button"
                aria-label={t('flow.scenarios.optionsFor', { name: scenario.name })}
                data-testid="flow-scenario-options"
                className={cn(quietButtonClasses, 'size-6 justify-center p-0')}
              >
                <Ellipsis aria-hidden="true" className="size-3.5" />
              </button>
            </InlineDropdownMenuTrigger>
            <InlineDropdownMenuContent
              container={optionsRef.current?.closest<HTMLElement>('.cf-editor')}
              align="end"
              sideOffset={4}
              className="min-w-44"
              // Escape closes the menu and goes no further: the board would
              // take it as leaving the flow.
              onEscapeKeyDown={(event) => event.stopPropagation()}
            >
              <InlineDropdownMenuItem
                icon={<Pencil aria-hidden="true" />}
                onSelect={() => setRenaming(true)}
                data-testid="flow-scenario-rename"
              >
                {t('common.rename')}
              </InlineDropdownMenuItem>
              <InlineDropdownMenuItem
                icon={<RefreshCw aria-hidden="true" />}
                onSelect={() => scenarios.update(scenario.id)}
                data-testid="flow-scenario-update"
              >
                {t('flow.scenarios.update')}
              </InlineDropdownMenuItem>
              <InlineDropdownMenuSeparator />
              <InlineDropdownMenuItem
                icon={<Trash2 aria-hidden="true" />}
                className={menuDangerRowClasses}
                // Asked twice, in place: a scenario deleted cannot be brought back.
                onSelect={(event) => {
                  if (!confirmingDelete) {
                    event.preventDefault();
                    setConfirmingDelete(true);
                    return;
                  }
                  scenarios.remove(scenario.id);
                }}
                data-testid="flow-scenario-delete"
              >
                {confirmingDelete ? t('library.clickAgainToDelete') : t('common.delete')}
              </InlineDropdownMenuItem>
            </InlineDropdownMenuContent>
          </InlineDropdownMenu>
        )}
      </div>
      {outcome}
    </li>
  );
}

/** Better, worse or the same as the run before, said with an icon as well as a colour. */
function ChangeTag({ change }: { change: ScenarioChange }) {
  const t = useT();
  const { Icon, words, tone } = {
    better: {
      Icon: TrendingUp,
      words: t('flow.scenarios.better'),
      tone: 'text-emerald-700 dark:text-emerald-400',
    },
    worse: { Icon: TrendingDown, words: t('flow.scenarios.worse'), tone: 'text-(--color-danger)' },
    same: { Icon: Minus, words: t('flow.scenarios.same'), tone: muted },
  }[change];
  return (
    <p
      className={cn('flex items-center gap-1 font-semibold', tone)}
      data-testid="flow-scenario-change"
      data-change={change}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {words}
    </p>
  );
}

interface NameFormProps {
  initial: string;
  submitLabel: string;
  /** The name given, or null if it was left. */
  onDone: (name: string | null) => void;
}

/** A name typed in place: Enter or the button keeps it, Escape or Cancel leaves it. */
function NameForm({ initial, submitLabel, onDone }: NameFormProps) {
  const t = useT();
  const [value, setValue] = useState(initial);
  const name = value.trim();
  return (
    <form
      className="flex items-center gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        onDone(name || null);
      }}
    >
      <input
        autoFocus
        value={value}
        maxLength={SCENARIO_NAME_MAX}
        aria-label={t('common.name')}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          // Leaves the name, and goes no further: the board would take it
          // as leaving the flow.
          event.stopPropagation();
          onDone(null);
        }}
        data-testid="flow-scenario-name-input"
        className={fieldClasses}
      />
      <button
        type="submit"
        disabled={!name}
        data-testid="flow-scenario-name-save"
        className={cn(quietButtonClasses, 'font-medium')}
      >
        {submitLabel}
      </button>
      <button type="button" onClick={() => onDone(null)} className={quietButtonClasses}>
        {t('common.cancel')}
      </button>
    </form>
  );
}
