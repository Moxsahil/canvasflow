import { useSyncExternalStore } from 'react';
import { Zap } from 'lucide-react';
import { shapeBounds, type SimHealth, type Shape } from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';
import { formatLocale, useT, type TranslationKey } from '../i18n';
import type { Camera } from '../machine/tool-machine.types';
import type { LoadStore } from './useLoadTest';

interface LoadBadgesProps {
  store: LoadStore;
  shapesById: ReadonlyMap<string, Shape>;
  camera: Camera;
  board: { readonly width: number; readonly height: number };
  /** Open a box's settings. */
  onOpen: (shapeId: string) => void;
}

/** Below this zoom the boxes are too small to carry numbers under them. */
const MIN_ZOOM = 0.35;
/** How far under its box a box's numbers sit, on screen. */
const GAP = 6;

/** How each health is said, for whoever cannot see the dot. */
export const HEALTH_WORDS: Record<SimHealth, TranslationKey> = {
  ok: 'flow.health.ok',
  busy: 'flow.health.busy',
  overloaded: 'flow.health.overloaded',
  down: 'flow.health.down',
};

/**
 * How a source is coping: by how much of what it sends comes back answered,
 * since it never fails anything itself.
 */
function sourceHealth(failure: number): SimHealth {
  return failure >= 0.1 ? 'overloaded' : failure >= 0.01 ? 'busy' : 'ok';
}

/** How each health is marked: the dot beside the numbers. */
const DOT: Record<SimHealth, string> = {
  ok: 'bg-emerald-500',
  busy: 'bg-amber-500',
  overloaded: 'bg-red-500',
  down: 'bg-neutral-400',
};

/**
 * The numbers under each box while a load test runs: how much it is sent
 * and how long it takes, what it fails once it fails any, and a dot for how
 * it is coping — or for where traffic starts, how much it sends and how much
 * of that comes back answered. A box being made to fail on purpose carries a
 * bolt, so what is broken by hand reads apart from what broke under the load.
 * A click opens the box's settings.
 */
export function LoadBadges({ store, shapesById, camera, board, onOpen }: LoadBadgesProps) {
  const t = useT();
  const frame = useSyncExternalStore(store.subscribe, store.get, store.get);
  if (!frame || camera.zoom < MIN_ZOOM) return null;
  const count = new Intl.NumberFormat(formatLocale(), { maximumFractionDigits: 0 });
  const percent = new Intl.NumberFormat(formatLocale(), {
    style: 'percent',
    maximumFractionDigits: 1,
  });

  const badges = [];
  for (const node of frame.model.nodes.values()) {
    if (!node.shapeId || node.role !== 'component') continue;
    const shape = shapesById.get(node.shapeId);
    const now = frame.state.nodes.get(node.key);
    if (!shape || !now) continue;
    const health = node.isSource ? sourceHealth(now.failure) : now.health;
    const faulted = frame.faulted.has(node.shapeId);
    const bounds = shapeBounds(shape);
    const left = (bounds.x + bounds.width / 2 - camera.x) * camera.zoom;
    const top = (bounds.y + bounds.height - camera.y) * camera.zoom + GAP;
    if (left < -200 || left > board.width + 200 || top < -40 || top > board.height) continue;

    const words = node.isSource
      ? [
          t('flow.badge.sends', { rate: count.format(now.arriving) }),
          t('flow.badge.answered', { percent: percent.format(1 - now.failure) }),
        ]
      : [
          t('flow.badge.load', {
            rate: count.format(now.arriving),
            ms: count.format(Number.isFinite(now.latencyMs) ? now.latencyMs : 0),
          }),
          ...(now.ownFailure >= 0.005
            ? [t('flow.badge.fails', { percent: percent.format(now.ownFailure) })]
            : []),
        ];
    badges.push(
      <button
        key={node.key}
        type="button"
        onClick={() => onOpen(node.shapeId!)}
        title={
          faulted
            ? `${t(HEALTH_WORDS[health])} · ${t('flow.badge.faulted')}`
            : t(HEALTH_WORDS[health])
        }
        data-testid="load-badge"
        data-shape-id={node.shapeId}
        data-health={health}
        data-faulted={faulted ? '' : undefined}
        style={{ left, top }}
        className={cn(
          'pointer-events-auto absolute flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full border border-(--dock-border-color) bg-(--dock-bg-color) px-2 py-0.5 text-[11px] whitespace-nowrap tabular-nums text-neutral-950 backdrop-blur-xl dark:text-neutral-50',
          health === 'overloaded' && 'border-red-500/60',
        )}
      >
        <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', DOT[health])} />
        {faulted && (
          <Zap aria-hidden="true" className="-mx-0.5 size-3 shrink-0 text-(--color-danger)" />
        )}
        {words.join(' · ')}
      </button>,
    );
  }

  return (
    <div
      className="pointer-events-none absolute inset-0 z-(--zIndex-wysiwyg) overflow-hidden"
      data-testid="load-badges"
    >
      {badges}
    </div>
  );
}
