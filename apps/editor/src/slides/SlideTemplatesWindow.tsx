import { useMemo, useState } from 'react';
import { slidesInOrder, type Shape } from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';
import { useT } from '../i18n';
import { SCROLLBAR } from '../settings/settings-ui';
import { SurfaceWindow, WindowButton, WindowFooter, WindowHeader } from '../ui/SurfaceWindow';
import { SlidePicture } from './SlidePicture';
import { SLIDE_TEMPLATES, type SlideTemplate } from './templates';

/**
 * Ready-made decks to start a presentation from: the decks down the side, and
 * every slide of the one picked, drawn as the board would draw them.
 */
export function SlideTemplatesWindow({
  open,
  dark,
  background,
  hasSlides,
  onUse,
  onClose,
}: {
  open: boolean;
  dark: boolean;
  background: string;
  /** Whether the board has slides already, which the deck will follow. */
  hasSlides: boolean;
  onUse: (template: SlideTemplate) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [pickedId, setPickedId] = useState(SLIDE_TEMPLATES[0]!.id);
  const picked = SLIDE_TEMPLATES.find(({ id }) => id === pickedId) ?? SLIDE_TEMPLATES[0]!;

  return (
    <SurfaceWindow
      open={open}
      theme={dark ? 'dark' : 'light'}
      onClose={onClose}
      width={920}
      labelledBy="slide-templates-title"
      describedBy="slide-templates-description"
      onSubmit={() => onUse(picked)}
      data-testid="slide-templates"
    >
      <WindowHeader
        titleId="slide-templates-title"
        title={t('slides.templates.start')}
        descriptionId="slide-templates-description"
        description={t('slides.templates.description')}
        onClose={onClose}
      />
      <div className="flex h-[468px] min-h-0 gap-[20px] px-[20px] pt-[16px] max-[699px]:h-auto max-[699px]:flex-col max-[699px]:gap-[12px]">
        {/* Down the side, or a row to swipe along on a phone; it scrolls when the decks don't fit. */}
        <fieldset
          className={cn(
            'm-0 flex w-[232px] min-w-0 shrink-0 flex-col gap-[4px] overflow-y-auto border-0 p-0 max-[699px]:w-full max-[699px]:flex-row max-[699px]:overflow-x-auto max-[699px]:pb-[6px]',
            SCROLLBAR,
          )}
        >
          <legend className="sr-only">{t('slides.templates.title')}</legend>
          {SLIDE_TEMPLATES.map((template) => (
            <label
              key={template.id}
              className="relative block shrink-0 cursor-pointer rounded-[10px] border border-transparent px-[12px] py-[8px] transition-colors hover:bg-[var(--surface-wash)] has-checked:border-[var(--surface-accent)] has-checked:bg-[var(--surface-accent-wash)] has-focus-visible:ring-2 has-focus-visible:ring-inset has-focus-visible:ring-[var(--surface-accent)] max-[699px]:border-[var(--surface-border)] max-[699px]:whitespace-nowrap"
            >
              <input
                type="radio"
                name="slide-template"
                value={template.id}
                checked={template.id === picked.id}
                onChange={(event) => {
                  setPickedId(template.id);
                  // The whole of it, where the list scrolls: the input is only its corner.
                  event.currentTarget.parentElement?.scrollIntoView({
                    block: 'nearest',
                    inline: 'nearest',
                  });
                }}
                data-autofocus={template.id === picked.id ? '' : undefined}
                className="sr-only"
              />
              <span className="block text-[13px] font-medium">{t(template.nameKey)}</span>
              <span className="mt-[2px] block text-[11.5px] leading-[1.45] text-[var(--surface-fg-muted)] max-[699px]:sr-only">
                {t(template.descriptionKey)}
              </span>
            </label>
          ))}
        </fieldset>
        <TemplateSlides
          key={picked.id}
          shapes={picked.shapes()}
          label={t(picked.nameKey)}
          dark={dark}
          background={background}
        />
      </div>
      <WindowFooter
        status={hasSlides ? t('slides.templates.after') : t('slides.templates.editable')}
      >
        <WindowButton type="button" variant="secondary" onClick={onClose}>
          {t('common.cancel')}
        </WindowButton>
        <WindowButton type="submit" variant="primary" data-testid="slide-templates-use">
          {t('slides.templates.use')}
        </WindowButton>
      </WindowFooter>
    </SurfaceWindow>
  );
}

/** Every slide of a template, two to a row, with its name. */
function TemplateSlides({
  shapes,
  label,
  dark,
  background,
}: {
  shapes: readonly Shape[];
  label: string;
  dark: boolean;
  background: string;
}) {
  const slides = useMemo(() => slidesInOrder(shapes), [shapes]);
  return (
    // Reached with Tab, so the keyboard can scroll it.
    <ol
      tabIndex={0}
      aria-label={label}
      className={cn(
        'm-0 grid min-h-0 min-w-0 flex-1 list-none grid-cols-2 content-start gap-[14px] overflow-y-auto rounded-[6px] p-[2px] pr-[8px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--surface-accent)] max-[699px]:flex-initial max-[699px]:gap-[8px]',
        SCROLLBAR,
      )}
    >
      {slides.map((slide) => (
        <li key={slide.id} className="min-w-0">
          <div className="overflow-hidden rounded-[8px] border border-[var(--surface-border)]">
            <SlidePicture slide={slide} shapes={shapes} dark={dark} background={background} />
          </div>
          <p className="mt-[5px] truncate text-[11.5px] text-[var(--surface-fg-muted)]">
            {slide.name}
          </p>
        </li>
      ))}
    </ol>
  );
}
