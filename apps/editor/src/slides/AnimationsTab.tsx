import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Play,
} from 'lucide-react';
import {
  frameLabel,
  readAppear,
  type AppearEffect,
  type FrameShape,
  type Shape,
  type SlideEntrance,
} from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';
import { menuChipClasses } from '@/components/ui/menu-look';
import { useT } from '../i18n';
import { SCROLLBAR } from '../settings/settings-ui';
import { EFFECT_CHOICES, EFFECT_KEYS, shapeLabel } from './entrance';

const muted = 'text-neutral-500 dark:text-neutral-400';
const heading = 'mb-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400';

/** A dot: nothing happens, the shape is there from the start. */
function NoneMark(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <circle cx="12" cy="12" r="3.5" fill="currentColor" />
    </svg>
  );
}

/** A circle half filled: fading up. */
function FadeMark(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} {...props}>
      <circle cx="12" cy="12" r="7" />
      <path d="M12 5a7 7 0 0 1 0 14z" fill="currentColor" />
    </svg>
  );
}

const EFFECT_ICONS: Readonly<
  Record<AppearEffect | 'none', React.ComponentType<React.SVGProps<SVGSVGElement>>>
> = {
  none: NoneMark,
  fade: FadeMark,
  up: ArrowUp,
  down: ArrowDown,
  left: ArrowLeft,
  right: ArrowRight,
};

export interface AnimationsTabProps {
  /** The slide being put together: the one the selection is on, or picked last. */
  slide: FrameShape | null;
  /** Its shapes that come in by steps, first to last. */
  entrances: readonly SlideEntrance[];
  /** The selected shapes on that slide: what an effect is given to. */
  targets: readonly Shape[];
  selectedIds: readonly string[];
  canEdit: boolean;
  onEffect: (effect: AppearEffect | 'none') => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onSelect: (id: string) => void;
  onPreview: () => void;
}

/**
 * How the shapes on a slide come in while it is presented: pick shapes on the
 * slide, then an effect, and they come in together at a step of their own.
 * The order lists every step, and moves a shape to the step before or after.
 */
export function AnimationsTab({
  slide,
  entrances,
  targets,
  selectedIds,
  canEdit,
  onEffect,
  onMove,
  onSelect,
  onPreview,
}: AnimationsTabProps) {
  const t = useT();
  if (!slide) {
    return <p className={cn('px-3 pb-3', muted)}>{t('animate.pickSlide')}</p>;
  }

  // The effect the selection shares, if it shares one.
  const effects = new Set(targets.map((shape) => readAppear(shape.appear)?.effect ?? 'none'));
  const shared = effects.size === 1 ? [...effects][0]! : null;
  const selected = new Set(selectedIds);

  return (
    <div className={cn('flex min-h-0 flex-1 flex-col gap-4 overflow-auto px-3 pb-3', SCROLLBAR)}>
      <div>
        <p className="truncate text-sm font-medium">{frameLabel(slide)}</p>
        <p className={muted}>
          {targets.length > 0
            ? t('animate.selected', { count: targets.length })
            : t('animate.selectShapes')}
        </p>
      </div>

      <section>
        <h3 className={heading}>{t('animate.effect')}</h3>
        <div className="grid grid-cols-3 gap-1.5">
          {EFFECT_CHOICES.map((effect) => {
            const Icon = EFFECT_ICONS[effect];
            return (
              <button
                key={effect}
                type="button"
                disabled={!canEdit || targets.length === 0}
                aria-pressed={targets.length > 0 && shared === effect}
                onClick={() => onEffect(effect)}
                data-testid={`animate-${effect}`}
                className="grid justify-items-center gap-1 rounded-md border border-neutral-300 px-1 pt-2 pb-1.5 text-[11px] outline-none hover:bg-neutral-950/5 focus-visible:outline-2 focus-visible:outline-(--focus-highlight-color) disabled:pointer-events-none disabled:opacity-40 aria-pressed:border-(--color-primary) aria-pressed:bg-(--color-primary)/8 aria-pressed:text-(--color-primary) dark:border-neutral-700 dark:hover:bg-neutral-50/7"
              >
                <Icon className="size-4" aria-hidden="true" />
                {t(EFFECT_KEYS[effect])}
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <h3 className={heading}>{t('animate.order')}</h3>
        {entrances.length === 0 ? (
          <p className={muted}>{t('animate.empty')}</p>
        ) : (
          <>
            <ol className="flex flex-col gap-1" data-testid="animate-order">
              {entrances.map(({ shape, appear, rank }) => (
                <li
                  key={shape.id}
                  className={cn(
                    'flex items-center gap-1 rounded-md border border-transparent pr-0.5',
                    selected.has(shape.id) && 'border-(--color-primary) bg-(--color-primary)/8',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(shape.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1 text-left outline-none hover:bg-neutral-950/5 focus-visible:outline-2 focus-visible:outline-(--focus-highlight-color) dark:hover:bg-neutral-50/7"
                  >
                    <span className="grid size-5 shrink-0 place-items-center rounded-full bg-(--color-primary) text-[10px] font-semibold text-white tabular-nums">
                      {rank}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{shapeLabel(shape, t)}</span>
                    <span className={cn('shrink-0', muted)}>{t(EFFECT_KEYS[appear.effect])}</span>
                  </button>
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        className={menuChipClasses}
                        onClick={() => onMove(shape.id, -1)}
                        aria-label={t('animate.earlier')}
                        title={t('animate.earlier')}
                      >
                        <ChevronUp aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className={menuChipClasses}
                        onClick={() => onMove(shape.id, 1)}
                        aria-label={t('animate.later')}
                        title={t('animate.later')}
                      >
                        <ChevronDown aria-hidden="true" />
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ol>
            <p className={cn('mt-1.5', muted)}>{t('animate.together')}</p>
          </>
        )}
      </section>

      <button
        type="button"
        onClick={onPreview}
        data-testid="animate-preview"
        className="flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-neutral-300 text-xs font-medium outline-none hover:bg-neutral-950/5 focus-visible:outline-2 focus-visible:outline-(--focus-highlight-color) dark:border-neutral-700 dark:hover:bg-neutral-50/7"
      >
        <Play className="size-3.5" aria-hidden="true" />
        {t('animate.preview')}
      </button>
    </div>
  );
}
