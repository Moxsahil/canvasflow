import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { frameLabel, slideStepCount, type FrameShape, type Shape } from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';
import { menuSurfaceClasses } from '@/components/ui/menu-look';
import { useT } from '../i18n';
import { SCROLLBAR } from '../settings/settings-ui';
import type { RemoteCommand } from './remote-control';
import type { Presenter } from './usePresenter';

/**
 * The board opened on a phone as the presentation's remote: where the
 * presentation is, the speaker notes for the slide on screen, and two big
 * buttons to turn the pages. It takes the whole screen; the board is behind.
 */
export function PhoneRemote({
  slides,
  shapes,
  presenter,
  canSign,
  onPress,
  onClose,
}: {
  slides: readonly FrameShape[];
  shapes: readonly Shape[];
  /** The presentation going on, or null before anyone presents. */
  presenter: Presenter | null;
  /** False on an address that isn't secure, where presses can't be signed. */
  canSign: boolean;
  onPress: (command: RemoteCommand) => void;
  onClose: () => void;
}) {
  const t = useT();
  const index = presenter ? slides.findIndex((slide) => slide.id === presenter.slideId) : -1;
  const slide = index >= 0 ? slides[index]! : null;
  const steps = slide ? slideStepCount(slide.id, shapes) : 0;
  const ready = canSign && slide !== null;
  const step = presenter?.step ?? 0;
  // As on the bar: no further back than the start, nor on past the end.
  const atStart = index <= 0 && step <= 0;
  const atEnd = index >= slides.length - 1 && step >= steps;
  const press = (command: RemoteCommand) => {
    navigator.vibrate?.(10);
    onPress(command);
  };
  const muted = 'text-neutral-500 dark:text-neutral-400';
  const big =
    'flex h-28 flex-col items-center justify-center gap-2 rounded-2xl text-sm font-semibold outline-none transition-transform active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus-highlight-color) disabled:pointer-events-none disabled:opacity-35 motion-reduce:transition-none [&_svg]:size-7';

  return (
    <div
      className="fixed inset-0 z-(--zIndex-modal) flex flex-col bg-neutral-100 text-neutral-950 dark:bg-neutral-900 dark:text-neutral-50"
      data-testid="phone-remote"
    >
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-neutral-300 pr-2 pl-4 dark:border-neutral-700">
        <h1 className="flex-1 text-sm font-semibold">{t('present.remote.title')}</h1>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('present.remote.close')}
          className="grid size-10 place-items-center rounded-full outline-none hover:bg-neutral-950/5 focus-visible:outline-2 focus-visible:outline-(--focus-highlight-color) dark:hover:bg-neutral-50/7"
          data-testid="phone-remote-close"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-3 p-4">
        {!canSign ? (
          <p className={cn('m-auto max-w-72 text-center text-sm', muted)}>
            {t('present.remote.insecure')}
          </p>
        ) : !presenter || !slide ? (
          <p className={cn('m-auto max-w-72 text-center text-sm', muted)}>
            {t('present.remote.waiting')}
          </p>
        ) : (
          <>
            <div className="shrink-0">
              <p className="text-2xl font-semibold tabular-nums" data-testid="remote-counter">
                {t('present.counter', { number: index + 1, count: slides.length })}
              </p>
              <p className={cn('truncate text-sm', muted)}>
                {frameLabel(slide)}
                {steps > 0 && ` · ${t('present.steps', { number: presenter.step, count: steps })}`}
              </p>
            </div>
            <section
              className={cn(menuSurfaceClasses, 'flex min-h-0 flex-1 flex-col gap-2 p-3')}
              aria-label={t('present.notesTitle')}
            >
              <h2 className={cn('text-xs font-semibold', muted)}>{t('present.notesTitle')}</h2>
              <div
                className={cn(
                  'min-h-0 flex-1 overflow-auto text-base leading-relaxed whitespace-pre-wrap',
                  SCROLLBAR,
                )}
                data-testid="remote-notes"
              >
                {slide.notes ?? <span className={muted}>{t('present.noNotes')}</span>}
              </div>
            </section>
          </>
        )}
      </main>

      <footer className="grid shrink-0 grid-cols-2 gap-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => press('previous')}
          disabled={!ready || atStart}
          className={cn(
            big,
            'border border-neutral-300 bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800',
          )}
          data-testid="remote-previous"
        >
          <ArrowLeft aria-hidden="true" />
          {t('present.previous')}
        </button>
        <button
          type="button"
          onClick={() => press('next')}
          disabled={!ready || atEnd}
          className={cn(big, 'bg-(--color-primary) text-white')}
          data-testid="remote-next"
        >
          <ArrowRight aria-hidden="true" />
          {t('present.next')}
        </button>
      </footer>
    </div>
  );
}
