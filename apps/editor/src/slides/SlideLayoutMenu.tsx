import { useState } from 'react';
import { Plus } from 'lucide-react';
import { isFrame, type FrameShape } from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';
import { menuChipClasses, menuSurfaceClasses } from '@/components/ui/menu-look';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatShortcut } from '../help/platform';
import { useT } from '../i18n';
import { SCROLLBAR } from '../settings/settings-ui';
import { scrollbarStyle } from './scrollbar';
import { SLIDE_LAYOUTS, type SlideLayout } from './slide-layouts';
import { SLIDE_SIZE } from './slide-placement';
import { SlidePicture } from './SlidePicture';

const TILE =
  'group flex min-w-0 cursor-pointer flex-col gap-1 rounded-lg p-1 text-left outline-none focus-visible:outline-2 focus-visible:outline-(--focus-highlight-color)';
const PICTURE =
  'block aspect-video w-full overflow-hidden rounded-md border border-neutral-300 group-hover:border-(--color-primary) dark:border-neutral-700';

/** Drawn once: every tile shows its layout at the usual slide size. */
let pictures: { layout: SlideLayout; shapes: ReturnType<SlideLayout['shapes']> }[] | null = null;
const layoutPictures = () =>
  (pictures ??= SLIDE_LAYOUTS.map((layout) => ({ layout, shapes: layout.shapes(SLIDE_SIZE) })));

/** The panel's Add slide button: a blank slide, or one laid out ready to fill in. */
export function SlideLayoutMenu({
  dark,
  background,
  onBlank,
  onLayout,
  container,
}: {
  dark: boolean;
  background: string;
  onBlank: () => void;
  onLayout: (layout: SlideLayout) => void;
  /** The editor root, which the menu portals into for its theme. */
  container: HTMLElement | null;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const pick = (add: () => void) => () => {
    setOpen(false);
    add();
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        className={menuChipClasses}
        aria-label={t('slides.add')}
        title={`${t('slides.add')} · ${formatShortcut('alt+a')}`}
        data-testid="slides-add"
      >
        <Plus aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        container={container}
        align="end"
        sideOffset={6}
        collisionPadding={8}
        aria-label={t('slides.add')}
        className={cn(
          menuSurfaceClasses,
          'grid max-h-(--radix-popover-content-available-height) w-[300px] max-w-[calc(100vw-16px)] grid-cols-2 gap-1 overflow-y-auto rounded-xl p-1.5 text-xs shadow-none data-[state=open]:animate-none',
          SCROLLBAR,
        )}
        style={scrollbarStyle(dark)}
        // Keys pressed in here are the menu's, not the board's.
        onKeyDown={(event) => {
          if (event.key !== 'Escape') event.stopPropagation();
        }}
        data-testid="slide-layouts"
      >
        <button
          type="button"
          className={TILE}
          onClick={pick(onBlank)}
          data-testid="slide-layout-blank"
        >
          <span className={PICTURE} style={{ background }} />
          <span className="truncate px-0.5">{t('slides.layouts.blank')}</span>
        </button>
        {layoutPictures().map(({ layout, shapes }) => (
          <button
            key={layout.id}
            type="button"
            className={TILE}
            onClick={pick(() => onLayout(layout))}
            data-testid={`slide-layout-${layout.id}`}
          >
            <span className={PICTURE}>
              <SlidePicture
                slide={shapes.find(isFrame) as FrameShape}
                shapes={shapes}
                dark={dark}
                background={background}
              />
            </span>
            <span className="truncate px-0.5">{t(layout.nameKey)}</span>
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
