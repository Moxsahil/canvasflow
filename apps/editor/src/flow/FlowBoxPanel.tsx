import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  Bug,
  Check,
  CopyMinus,
  Eraser,
  Power,
  RotateCcw,
  Snail,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  COMPONENT_KINDS,
  FLAKY_ERROR_RATE,
  faultsFor,
  SLOW_FACTOR,
  type ComponentKind,
  type ComponentSettings,
  type FaultKind,
  type Shape,
  type SimFaults,
  type SimModel,
} from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';
import { formatLocale, useT, type TranslationKey } from '../i18n';
import { flowShapeName } from './flow-names';
import { FlowSelect } from './FlowSelect';
import type { BoxSettings } from './flow-settings-store';
import { HEALTH_WORDS } from './LoadBadges';
import type { LoadStore } from './useLoadTest';
import { flowPanelStyle, type FlowBarPlace } from './flow-place';

interface FlowBoxPanelProps {
  shapeId: string;
  shapesById: ReadonlyMap<string, Shape>;
  model: SimModel;
  store: LoadStore;
  /** False for someone who can only look at the board: the settings show, unchangeable. */
  canEdit: boolean;
  onChange: (shapeId: string, change: BoxSettings) => void;
  onReset: (shapeId: string) => void;
  /** The faults being tried, box by box. */
  faults: SimFaults;
  onToggleFault: (shapeId: string, kind: FaultKind) => void;
  onClose: () => void;
  belowTopRow: boolean;
  /** Where the flow's bar stands, to keep under it wherever the two would meet. */
  place: FlowBarPlace | null;
  boardWidth: number;
  phone: boolean;
}

/** How wide the panel is, but on a phone: `w-72`. */
const PANEL_WIDTH = 288;

/** What each kind is called. */
export const KIND_WORDS: Record<ComponentKind, TranslationKey> = {
  client: 'flow.kind.client',
  gateway: 'flow.kind.gateway',
  service: 'flow.kind.service',
  cache: 'flow.kind.cache',
  queue: 'flow.kind.queue',
  database: 'flow.kind.database',
  external: 'flow.kind.external',
};

/** How each fault is marked. */
const FAULT_ICONS: Record<FaultKind, LucideIcon> = {
  off: Power,
  slow: Snail,
  fewerCopies: CopyMinus,
  coldCache: Eraser,
  flaky: Bug,
};

type Field = keyof ComponentSettings;

/** What each setting is called, and whether it is shown as a percentage. */
const FIELDS: Record<Field, { readonly word: TranslationKey; readonly percent?: boolean }> = {
  rate: { word: 'flow.setting.rate' },
  capacity: { word: 'flow.setting.capacity' },
  replicas: { word: 'flow.setting.replicas' },
  latencyMs: { word: 'flow.setting.latency' },
  timeoutMs: { word: 'flow.setting.timeout' },
  retries: { word: 'flow.setting.retries' },
  hitRate: { word: 'flow.setting.hitRate', percent: true },
  queueLimit: { word: 'flow.setting.queueLimit' },
  errorRate: { word: 'flow.setting.errorRate', percent: true },
};

/**
 * The settings that mean something for a box: where traffic starts, how much
 * it sends; anything else, how much it can do and how long it takes; a cache,
 * how much it answers itself; and only a box that calls on something, how
 * long it waits and how often it tries again.
 */
export function fieldsFor(kind: ComponentKind, isSource: boolean, callsOut: boolean): Field[] {
  const fields: Field[] = [];
  if (isSource) fields.push('rate');
  if (kind !== 'client') fields.push('capacity', 'replicas', 'latencyMs');
  if (kind === 'cache') fields.push('hitRate');
  if (kind !== 'client') fields.push('queueLimit', 'errorRate');
  if (callsOut) fields.push('timeoutMs', 'retries');
  return fields;
}

/**
 * One number, typed in: written to the board as soon as it is a number, and
 * following the board while it is not being typed in.
 */
function NumberField({
  label,
  value,
  disabled,
  onCommit,
}: {
  label: string;
  value: number;
  disabled: boolean;
  onCommit: (value: number) => void;
}) {
  const shown = String(Math.round(value * 100) / 100);
  const [text, setText] = useState(shown);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (document.activeElement !== inputRef.current) setText(shown);
  }, [shown]);
  return (
    <label className="flex items-center justify-between gap-3 py-1 text-xs">
      <span className="text-neutral-600 dark:text-neutral-300">{label}</span>
      <input
        ref={inputRef}
        type="number"
        inputMode="decimal"
        min={0}
        value={text}
        disabled={disabled}
        onChange={(event) => {
          setText(event.target.value);
          const read = Number(event.target.value);
          if (event.target.value.trim() !== '' && Number.isFinite(read) && read >= 0)
            onCommit(read);
        }}
        onBlur={() => setText(shown)}
        className="w-20 rounded-md border border-(--dock-border-color) bg-transparent px-1.5 py-0.5 text-right tabular-nums disabled:opacity-60"
      />
    </label>
  );
}

/**
 * One box's part in the load test: how it is coping now, what kind of
 * component it is — guessed from its words until someone says otherwise —
 * and the numbers that kind runs on, kept on the board for everyone. Under
 * them, what can be made to go wrong with it: tried only on this screen, by
 * anyone, whether they can change the board or not.
 */
export function FlowBoxPanel({
  shapeId,
  shapesById,
  model,
  store,
  canEdit,
  onChange,
  onReset,
  faults,
  onToggleFault,
  onClose,
  belowTopRow,
  place,
  boardWidth,
  phone,
}: FlowBoxPanelProps) {
  const t = useT();
  const frame = useSyncExternalStore(store.subscribe, store.get, store.get);
  const node = model.nodes.get(shapeId);
  if (!node || node.role !== 'component' || !node.kind) return null;
  const now = frame?.state.nodes.get(shapeId);
  const count = new Intl.NumberFormat(formatLocale(), { maximumFractionDigits: 0 });
  const percent = new Intl.NumberFormat(formatLocale(), {
    style: 'percent',
    maximumFractionDigits: 1,
  });
  const kind = node.kind;
  const faultWords: Record<FaultKind, string> = {
    off: t('flow.fault.off'),
    slow: t('flow.fault.slow', { times: count.format(SLOW_FACTOR) }),
    fewerCopies: t('flow.fault.fewerCopies'),
    coldCache: t('flow.fault.coldCache'),
    flaky: t('flow.fault.flaky', { percent: percent.format(FLAKY_ERROR_RATE) }),
  };
  const offered = faultsFor(node);
  const tried = faults.get(shapeId);

  return (
    <aside
      aria-label={flowShapeName(shapesById.get(shapeId), t)}
      data-testid="flow-box-panel"
      data-shape-id={shapeId}
      data-flow-controls=""
      className={cn(
        'absolute z-(--zIndex-layerUI) overflow-y-auto rounded-card border border-(--dock-border-color) bg-(--dock-bg-color) p-3 text-neutral-950 backdrop-blur-xl backdrop-saturate-150 dark:text-neutral-50',
        phone ? 'right-2 left-2' : 'right-4 w-72',
      )}
      style={flowPanelStyle({ place, boardWidth, panelWidth: PANEL_WIDTH, phone, belowTopRow })}
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-sm font-semibold">{flowShapeName(shapesById.get(shapeId), t)}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('flow.setting.close')}
          className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-(--button-hover-bg)"
        >
          <X aria-hidden="true" className="size-3.5" />
        </button>
      </div>
      {now && (
        <p
          data-testid="flow-box-now"
          className="mt-1 text-xs text-neutral-600 dark:text-neutral-300"
        >
          {[
            t('flow.badge.load', {
              rate: count.format(now.arriving),
              ms: count.format(Number.isFinite(now.latencyMs) ? now.latencyMs : 0),
            }),
            t('flow.badge.fails', { percent: percent.format(now.ownFailure) }),
            t(HEALTH_WORDS[now.health]),
          ].join(' · ')}
        </p>
      )}

      <div className="mt-3 flex items-center justify-between gap-3 text-xs">
        <span aria-hidden="true" className="font-medium">
          {t('flow.setting.kind')}
        </span>
        <FlowSelect
          label={t('flow.setting.kind')}
          value={kind}
          options={COMPONENT_KINDS.map((each) => ({ value: each, label: t(KIND_WORDS[each]) }))}
          onChange={(next: ComponentKind) => onChange(shapeId, { kind: next })}
          disabled={!canEdit}
          testId="flow-box-kind"
        />
      </div>

      <div className="mt-2 border-t border-(--dock-border-color) pt-1">
        {fieldsFor(kind, node.isSource, node.outgoing.length > 0).map((field) => {
          const { word, percent: asPercent } = FIELDS[field];
          const value = node.settings[field];
          return (
            <NumberField
              key={field}
              label={t(word)}
              value={asPercent ? value * 100 : value}
              disabled={!canEdit}
              onCommit={(typed) => onChange(shapeId, { [field]: asPercent ? typed / 100 : typed })}
            />
          );
        })}
      </div>

      {canEdit && (
        <button
          type="button"
          onClick={() => onReset(shapeId)}
          data-testid="flow-box-reset"
          className="mt-2 flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 text-xs hover:bg-(--button-hover-bg)"
        >
          <RotateCcw aria-hidden="true" className="size-3.5" />
          {t('flow.setting.reset')}
        </button>
      )}

      {offered.length > 0 && (
        <section
          aria-label={t('flow.fault.title')}
          data-testid="flow-box-faults"
          className="mt-2 border-t border-(--dock-border-color) pt-2"
        >
          <h3 className="text-xs font-medium">{t('flow.fault.title')}</h3>
          <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
            {t('flow.fault.note')}
          </p>
          <div className="mt-1.5 flex flex-col">
            {offered.map((fault) => {
              const Icon = FAULT_ICONS[fault];
              const on = tried?.has(fault) ?? false;
              return (
                <button
                  key={fault}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onToggleFault(shapeId, fault)}
                  data-testid={`flow-fault-${fault}`}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-left text-xs hover:bg-(--button-hover-bg) aria-pressed:bg-red-500/10 aria-pressed:text-(--color-danger)"
                >
                  <Icon aria-hidden="true" className="size-3.5 shrink-0" />
                  <span className="flex-1">{faultWords[fault]}</span>
                  {on && <Check aria-hidden="true" className="size-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </section>
      )}
    </aside>
  );
}
