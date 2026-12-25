import { useEffect, useMemo, useState } from 'react';
import { AArrowDown, AArrowUp, Pause, Play, TimerReset, X } from 'lucide-react';
import {
  slideEntrances,
  type FrameShape,
  type ImageSource,
  type Shape,
} from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';
import { menuChipClasses, menuSurfaceClasses } from '@/components/ui/menu-look';
import { formatLocale, useT } from '../i18n';
import { SCROLLBAR } from '../settings/settings-ui';
import { scrollbarStyle } from './scrollbar';
import { SlidePicture } from './SlidePicture';
import type { Presentation } from './usePresentation';

/** How big the notes may be written, and how much a press changes it. */
const NOTES_SIZE = { min: 12, max: 40, step: 2, start: 18 } as const;

/** The size the notes were last read at, for the next presentation too. */
const NOTES_SIZE_KEY = 'cf-presenter-notes-size';

function storedNotesSize(): number {
  try {
    const stored = Number(localStorage.getItem(NOTES_SIZE_KEY));
    if (stored >= NOTES_SIZE.min && stored <= NOTES_SIZE.max) return stored;
  } catch {
    // Storage refused: the usual size.
  }
  return NOTES_SIZE.start;
}

/** A length of time as a clock shows one: 4:05, or 1:02:09 past the hour. */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`
    : `${minutes}:${seconds}`;
}

/** The shapes of `slideId` still to come in with `revealed` of its steps in. */
function notYetIn(slideId: string, shapes: readonly Shape[], revealed: number): Set<string> {
  return new Set(
    slideEntrances(slideId, shapes)
      .filter(({ rank }) => rank > revealed)
      .map(({ shape }) => shape.id),
  );
}

/** How wide the presenter view is beside the slide, on a board `boardWidth` across. */
export function presenterViewWidth(boardWidth: number): number {
  return Math.round(Math.min(400, Math.max(300, boardWidth * 0.3)));
}

/**
 * The presenter view, down the right-hand side of the screen while the slides
 * are presented, with the slide itself still live beside it: what comes next
 * (the slide's next step, or the next slide as it opens), the speaker notes in
 * a size to read from, the time taken and the time of day. The bar and the
 * keys move on as they always do; the slide moves over to make room.
 */
export function PresenterView({
  presentation,
  slides,
  shapes,
  images,
  dark,
  background,
  startedAt,
  width,
  onClose,
}: {
  presentation: Presentation;
  slides: readonly FrameShape[];
  shapes: readonly Shape[];
  images?: ImageSource;
  dark: boolean;
  background: string;
  /** When the presentation began, for the time taken. */
  startedAt: number;
  /** How much of the screen's width it takes, its margins included. */
  width: number;
  onClose: () => void;
}) {
  const t = useT();
  const { slide, index, count, steps, revealed } = presentation;

  // The time taken, which can be held and started again from nothing.
  const [now, setNow] = useState(() => Date.now());
  const [since, setSince] = useState(startedAt);
  const [heldAt, setHeldAt] = useState<number | null>(null);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, []);
  const elapsed = (heldAt ?? now) - since;
  const toggleTimer = () => {
    if (heldAt === null) setHeldAt(Date.now());
    else {
      setSince((began) => began + (Date.now() - heldAt));
      setHeldAt(null);
    }
  };
  const resetTimer = () => {
    setSince(Date.now());
    setHeldAt((held) => (held === null ? null : Date.now()));
  };
  const timeOfDay = useMemo(
    () => new Intl.DateTimeFormat(formatLocale(), { hour: 'numeric', minute: '2-digit' }),
    [],
  );

  const [notesSize, setNotesSize] = useState(storedNotesSize);
  const resize = (by: number) =>
    setNotesSize((size) => {
      const next = Math.min(NOTES_SIZE.max, Math.max(NOTES_SIZE.min, size + by));
      try {
        localStorage.setItem(NOTES_SIZE_KEY, String(next));
      } catch {
        // Kept for now only.
      }
      return next;
    });

  // Next: the slide's next step while it has one, then the next slide as it
  // opens, before any of its steps.
  const nextSlide = slides[index + 1] ?? null;
  const upNext = useMemo(() => {
    if (slide && revealed < steps) {
      return {
        slide,
        hidden: notYetIn(slide.id, shapes, revealed + 1),
        label: t('present.view.nextStep', { number: revealed + 1, count: steps }),
      };
    }
    if (nextSlide) {
      return {
        slide: nextSlide,
        hidden: notYetIn(nextSlide.id, shapes, 0),
        label: t('present.view.nextSlide'),
      };
    }
    return null;
  }, [slide, revealed, steps, nextSlide, shapes, t]);

  const label = 'text-xs font-semibold text-neutral-500 dark:text-neutral-400';
  const section =
    'flex min-h-0 flex-col gap-2 border-t border-neutral-300 px-3 py-2.5 dark:border-neutral-700';

  return (
    <aside
      aria-label={t('present.view.open')}
      data-testid="presenter-view"
      style={{ ...scrollbarStyle(dark), width: width - 16 }}
      className={cn(
        menuSurfaceClasses,
        'absolute top-2 right-2 bottom-2 z-(--zIndex-layerUI) flex flex-col text-neutral-950 shadow-lg dark:text-neutral-50',
      )}
    >
      <header className="flex h-11 shrink-0 items-center gap-2 pr-1.5 pl-3">
        <span className="text-xs font-semibold tabular-nums" data-testid="presenter-counter">
          {t('present.counter', { number: index + 1, count })}
        </span>
        {steps > 0 && (
          <span
            className="flex items-center gap-1"
            aria-label={t('present.steps', { number: revealed, count: steps })}
          >
            {Array.from({ length: steps }, (_, step) => (
              <span
                key={step}
                aria-hidden="true"
                className={cn(
                  'size-1.5 rounded-full',
                  step < revealed ? 'bg-(--color-primary)' : 'bg-neutral-400/50',
                )}
              />
            ))}
          </span>
        )}
        <span className="flex-1" />
        <button
          type="button"
          className={menuChipClasses}
          onClick={onClose}
          aria-label={t('present.view.close')}
          title={t('present.view.close')}
          data-testid="presenter-close"
        >
          <X aria-hidden="true" />
        </button>
      </header>

      <div className={cn(section, 'flex-row items-center gap-1')}>
        <span
          className={cn(
            'text-2xl font-semibold tabular-nums',
            heldAt !== null && 'text-neutral-500 dark:text-neutral-400',
          )}
          aria-label={t('present.view.timer')}
          data-testid="presenter-timer"
        >
          {formatElapsed(elapsed)}
        </span>
        <button
          type="button"
          className={menuChipClasses}
          onClick={toggleTimer}
          aria-label={heldAt === null ? t('present.view.pause') : t('present.view.resume')}
          title={heldAt === null ? t('present.view.pause') : t('present.view.resume')}
        >
          {heldAt === null ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
        </button>
        <button
          type="button"
          className={menuChipClasses}
          onClick={resetTimer}
          aria-label={t('present.view.reset')}
          title={t('present.view.reset')}
        >
          <TimerReset aria-hidden="true" />
        </button>
        <span className="flex-1" />
        <span className="text-sm text-neutral-500 tabular-nums dark:text-neutral-400">
          {timeOfDay.format(now)}
        </span>
      </div>

      <section className={cn(section, 'h-[32%] shrink-0')} aria-label={t('present.view.next')}>
        <h2 className={label} data-testid="presenter-next-label">
          {upNext?.label ?? t('present.view.next')}
        </h2>
        <div className="relative min-h-0 flex-1">
          {upNext ? (
            <SlidePicture
              shapes={shapes}
              images={images}
              dark={dark}
              background={background}
              slide={upNext.slide}
              hidden={upNext.hidden}
              fit="contain"
              className="absolute inset-0"
            />
          ) : (
            <p className="grid h-full place-items-center text-sm text-neutral-500 dark:text-neutral-400">
              {t('present.view.end')}
            </p>
          )}
        </div>
      </section>

      <section className={cn(section, 'flex-1')} aria-label={t('present.notesTitle')}>
        <div className="flex shrink-0 items-center gap-1">
          <h2 className={cn(label, 'flex-1')}>{t('present.notesTitle')}</h2>
          <button
            type="button"
            className={menuChipClasses}
            onClick={() => resize(-NOTES_SIZE.step)}
            disabled={notesSize <= NOTES_SIZE.min}
            aria-label={t('present.view.smaller')}
            title={t('present.view.smaller')}
          >
            <AArrowDown aria-hidden="true" />
          </button>
          <button
            type="button"
            className={menuChipClasses}
            onClick={() => resize(NOTES_SIZE.step)}
            disabled={notesSize >= NOTES_SIZE.max}
            aria-label={t('present.view.larger')}
            title={t('present.view.larger')}
          >
            <AArrowUp aria-hidden="true" />
          </button>
        </div>
        <div
          className={cn(
            'min-h-0 flex-1 overflow-auto leading-relaxed whitespace-pre-wrap',
            SCROLLBAR,
          )}
          style={{ fontSize: notesSize }}
          data-testid="presenter-notes"
        >
          {slide?.notes ?? (
            <span className="text-neutral-500 dark:text-neutral-400">{t('present.noNotes')}</span>
          )}
        </div>
      </section>
    </aside>
  );
}
