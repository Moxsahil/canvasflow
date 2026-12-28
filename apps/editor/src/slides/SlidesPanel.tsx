import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { LayoutTemplate, NotebookText, Play, Plus, Presentation, X } from 'lucide-react';
import {
  frameLabel,
  SLIDE_NOTES_MAX,
  type FrameShape,
  type ImageSource,
  type Shape,
} from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';
import { menuChipClasses, menuSurfaceClasses } from '@/components/ui/menu-look';
import { useT } from '../i18n';
import { SCROLLBAR } from '../settings/settings-ui';
import { scrollbarStyle } from './scrollbar';
import type { SlideLayout } from './slide-layouts';
import { SlideLayoutMenu } from './SlideLayoutMenu';
import { SlidePicture } from './SlidePicture';
import './slides.css';

/** Notes being typed are saved once the typing pauses for this long. */
const NOTES_SAVE_MS = 600;

/** How often the pictures may redraw while the board is changing under them. */
const THUMBNAIL_EVERY_MS = 250;

/** Near this close to an end of the list, a dragged slide scrolls it. */
const EDGE_SCROLL = 32;

export interface SlidesPanelProps {
  /** The slides, first to last. */
  slides: readonly FrameShape[];
  /** Every shape showing on the board, for the pictures. */
  shapes: readonly Shape[];
  images?: ImageSource;
  dark: boolean;
  background: string;
  /** The slide picked last, or selected on the board. */
  activeId: string | null;
  /** False for a viewer: they can look and go, not add, rename or move. */
  canEdit: boolean;
  /** Slides that are locked keep their name. */
  lockedIds: ReadonlySet<string>;
  onGo: (id: string) => void;
  /** Add a blank slide. */
  onAdd: () => void;
  /** Add a slide laid out ready to fill in. */
  onAddLayout: (layout: SlideLayout) => void;
  /** Choose a ready-made deck to add. */
  onTemplates: () => void;
  onRename: (id: string, name: string) => void;
  /** Move `id` to position `to` in the order without it, counted from 0. */
  onMove: (id: string, to: number) => void;
  /** New speaker notes for a slide; empty clears them. */
  onNotes: (id: string, notes: string) => void;
  /** Present the slides, from the first. */
  onStart: () => void;
  onClose: () => void;
  /** Which list the panel shows: the slides, or how a slide's shapes come in. */
  tab: SlidesTab;
  onTab: (tab: SlidesTab) => void;
  /** What the Animations tab shows, made by the editor, which knows the selection. */
  animations: React.ReactNode;
  /** The editor root, which the panel's menu portals into for its theme. */
  container: HTMLElement | null;
}

export type SlidesTab = 'slides' | 'animations';

/**
 * The board's slides, down the right-hand side: a picture of each, in the
 * order they will be shown. A click shows that slide on the board; a drag, or
 * Alt with an arrow key, moves it; a double-click on its name renames the
 * frame. Under the slide picked last are its speaker notes, to write or read.
 * The panel lays out as a row along the bottom on a phone.
 */
export function SlidesPanel({
  slides,
  shapes,
  images,
  dark,
  background,
  activeId,
  canEdit,
  lockedIds,
  onGo,
  onAdd,
  onAddLayout,
  onTemplates,
  onRename,
  onMove,
  onNotes,
  onStart,
  onClose,
  tab,
  onTab,
  animations,
  container,
}: SlidesPanelProps) {
  const t = useT();
  const listRef = useRef<HTMLOListElement>(null);
  const pictured = useThrottled(shapes, THUMBNAIL_EVERY_MS);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; to: number } | null>(null);
  const press = useRef<{
    id: string;
    from: number;
    start: number;
    moved: boolean;
    horizontal: boolean;
    /** Where each other slide's middle would be with the dragged one lifted out. */
    middles: number[];
  } | null>(null);
  // Keyboard moves keep the cursor on the slide that moved.
  const refocus = useRef<string | null>(null);

  const shown = useMemo(() => {
    if (!drag) return slides;
    const from = slides.findIndex((slide) => slide.id === drag.id);
    if (from < 0) return slides;
    const order = slides.filter((slide) => slide.id !== drag.id);
    order.splice(drag.to, 0, slides[from]!);
    return order;
  }, [slides, drag]);

  useEffect(() => {
    const id = refocus.current;
    if (!id) return;
    refocus.current = null;
    listRef.current
      ?.querySelector<HTMLButtonElement>(`[data-slide-id="${CSS.escape(id)}"] [data-slide-go]`)
      ?.focus();
  }, [slides]);

  const pointerAt = (event: React.PointerEvent, horizontal: boolean) => {
    const list = listRef.current!;
    const box = list.getBoundingClientRect();
    return horizontal
      ? event.clientX - box.left + list.scrollLeft
      : event.clientY - box.top + list.scrollTop;
  };

  // Pressed on a slide: a click if it comes up where it went down, a drag
  // once it has moved, for whoever may move slides.
  const onPointerDown = (event: React.PointerEvent<HTMLOListElement>) => {
    if (event.button !== 0 || renaming) return;
    const row = (event.target as HTMLElement).closest<HTMLElement>('[data-slide-id]');
    const list = listRef.current;
    if (!row || !list || (event.target as HTMLElement).closest('input, textarea')) return;
    const id = row.dataset.slideId!;
    const from = slides.findIndex((slide) => slide.id === id);
    if (from < 0) return;
    const horizontal = getComputedStyle(list).flexDirection === 'row';
    const rows = Array.from(list.querySelectorAll<HTMLElement>('[data-slide-id]'));
    const gap = parseFloat(getComputedStyle(list)[horizontal ? 'columnGap' : 'rowGap']) || 0;
    const lifted = (horizontal ? rows[from]!.offsetWidth : rows[from]!.offsetHeight) + gap;
    const middles = rows.flatMap((other, i) => {
      if (i === from) return [];
      const start = horizontal ? other.offsetLeft : other.offsetTop;
      const size = horizontal ? other.offsetWidth : other.offsetHeight;
      return [start + size / 2 - (i > from ? lifted : 0)];
    });
    press.current = {
      id,
      from,
      start: pointerAt(event, horizontal),
      moved: false,
      horizontal,
      middles,
    };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLOListElement>) => {
    const held = press.current;
    const list = listRef.current;
    if (!held || !list) return;
    const at = pointerAt(event, held.horizontal);
    if (!held.moved) {
      if (!canEdit || Math.abs(at - held.start) < 6) return;
      held.moved = true;
      list.setPointerCapture(event.pointerId);
    }
    // Near an end, the list scrolls to bring the rest of the slides in.
    const box = list.getBoundingClientRect();
    const along = held.horizontal ? event.clientX : event.clientY;
    const [lo, hi] = held.horizontal ? [box.left, box.right] : [box.top, box.bottom];
    const nudge = along < lo + EDGE_SCROLL ? -12 : along > hi - EDGE_SCROLL ? 12 : 0;
    if (nudge !== 0) {
      if (held.horizontal) list.scrollLeft += nudge;
      else list.scrollTop += nudge;
    }
    const to = held.middles.filter((middle) => middle < at).length;
    setDrag((current) =>
      current?.id === held.id && current.to === to ? current : { id: held.id, to },
    );
  };

  const onPointerUp = () => {
    const held = press.current;
    press.current = null;
    if (!held) return;
    if (!held.moved) {
      onGo(held.id);
      return;
    }
    const to = drag?.id === held.id ? drag.to : held.from;
    setDrag(null);
    if (to !== held.from) onMove(held.id, to);
  };

  const onPointerCancel = () => {
    press.current = null;
    setDrag(null);
  };

  return (
    <aside
      aria-label={t('slides.title')}
      className={cn(menuSurfaceClasses, 'cf-slides-panel flex flex-col text-xs')}
      // The app's scrollbar, as the settings windows wear it: thin, a quiet
      // rounded thumb, no track. Its tone comes from the same palette.
      style={scrollbarStyle(dark)}
      data-testid="slides-panel"
    >
      <div className="flex h-11 shrink-0 items-center gap-1.5 pr-1.5 pl-3">
        <h2 className="text-sm font-semibold">{t('slides.title')}</h2>
        <span className="flex-1 text-neutral-500 tabular-nums dark:text-neutral-400">
          {slides.length > 0 && t('slides.count', { count: slides.length })}
        </span>
        {canEdit && slides.length > 0 && (
          <button
            type="button"
            className={menuChipClasses}
            onClick={onTemplates}
            aria-label={t('slides.templates.title')}
            title={t('slides.templates.title')}
            data-testid="slides-templates"
          >
            <LayoutTemplate aria-hidden="true" />
          </button>
        )}
        {canEdit && (
          <SlideLayoutMenu
            dark={dark}
            background={background}
            onBlank={onAdd}
            onLayout={onAddLayout}
            container={container}
          />
        )}
        <button
          type="button"
          className={menuChipClasses}
          onClick={onClose}
          aria-label={t('slides.close')}
          title={t('slides.close')}
        >
          <X aria-hidden="true" />
        </button>
      </div>

      {slides.length > 0 && (
        <div
          role="tablist"
          aria-label={t('slides.title')}
          className="mx-2 mb-2 flex shrink-0 gap-0.5 rounded-lg bg-neutral-950/5 p-0.5 dark:bg-neutral-50/7"
        >
          {(['slides', 'animations'] as const).map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={tab === name}
              onClick={() => onTab(name)}
              data-testid={`slides-tab-${name}`}
              className="h-7 flex-1 rounded-md text-xs text-neutral-500 outline-none focus-visible:outline-2 focus-visible:outline-(--focus-highlight-color) aria-selected:bg-neutral-50 aria-selected:font-medium aria-selected:text-neutral-950 aria-selected:shadow-sm dark:text-neutral-400 dark:aria-selected:bg-neutral-700 dark:aria-selected:text-neutral-50"
            >
              {name === 'slides' ? t('slides.title') : t('slides.animations')}
            </button>
          ))}
        </div>
      )}

      {slides.length > 0 && tab === 'animations' ? (
        animations
      ) : slides.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 pb-6 text-center">
          <Presentation className="size-6 text-neutral-400" aria-hidden="true" />
          <p className="text-sm font-medium">{t('slides.empty.title')}</p>
          <p className="text-neutral-500 dark:text-neutral-400">{t('slides.empty.body')}</p>
          {canEdit && (
            <div className="mt-1 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={onTemplates}
                data-testid="slides-start-template"
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-(--color-primary) px-3 font-medium text-white outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus-highlight-color)"
              >
                <LayoutTemplate className="size-4" aria-hidden="true" />
                {t('slides.templates.start')}
              </button>
              <button
                type="button"
                onClick={onAdd}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-neutral-300 px-3 font-medium outline-none hover:bg-neutral-950/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus-highlight-color) dark:border-neutral-700 dark:hover:bg-neutral-50/7"
              >
                <Plus className="size-4" aria-hidden="true" />
                {t('slides.add')}
              </button>
            </div>
          )}
        </div>
      ) : (
        <ol
          ref={listRef}
          className={cn(
            'cf-slides-list relative flex min-h-0 flex-1 flex-col gap-2 overflow-auto px-2 pb-2',
            SCROLLBAR,
          )}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
        >
          {shown.map((slide) => {
            const index = slides.indexOf(slide);
            const number = shown.indexOf(slide) + 1;
            const name = frameLabel(slide);
            const active = slide.id === activeId;
            return (
              <li
                key={slide.id}
                data-slide-id={slide.id}
                data-dragging={drag?.id === slide.id ? '' : undefined}
                className={cn(
                  'cf-slide-row shrink-0 touch-none rounded-lg border border-transparent p-1.5 select-none',
                  canEdit ? 'cursor-grab' : 'cursor-pointer',
                  'hover:bg-neutral-950/5 dark:hover:bg-neutral-50/7',
                  active && 'border-(--color-primary) bg-(--color-primary)/8',
                  drag?.id === slide.id &&
                    'cursor-grabbing border-(--color-primary) bg-neutral-50 shadow-lg dark:bg-neutral-800',
                )}
              >
                <button
                  type="button"
                  data-slide-go=""
                  aria-current={active ? 'true' : undefined}
                  aria-label={t('slides.goTo', { number, name })}
                  aria-keyshortcuts={canEdit ? 'Alt+ArrowUp Alt+ArrowDown' : undefined}
                  onClick={(event) => {
                    // A pointer press is handled by the list, which tells a
                    // click from a drag; this is the keyboard's Enter and Space.
                    if (event.detail === 0) onGo(slide.id);
                  }}
                  onKeyDown={(event) => {
                    if (!canEdit) return;
                    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowLeft')) {
                      event.preventDefault();
                      if (index > 0) {
                        refocus.current = slide.id;
                        onMove(slide.id, index - 1);
                      }
                    } else if (
                      event.altKey &&
                      (event.key === 'ArrowDown' || event.key === 'ArrowRight')
                    ) {
                      event.preventDefault();
                      if (index < slides.length - 1) {
                        refocus.current = slide.id;
                        onMove(slide.id, index + 1);
                      }
                    } else if (event.key === 'F2' && !lockedIds.has(slide.id)) {
                      event.preventDefault();
                      setRenaming(slide.id);
                    }
                  }}
                  className="relative block w-full overflow-hidden rounded-md border border-neutral-300 outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--focus-highlight-color) dark:border-neutral-700"
                >
                  <SlidePicture
                    slide={slide}
                    shapes={pictured}
                    images={images}
                    dark={dark}
                    background={background}
                  />
                  <span className="absolute top-1 left-1 grid h-4.5 min-w-4.5 place-items-center rounded-full border border-neutral-300 bg-neutral-50 px-1 text-[10px] leading-none tabular-nums dark:border-neutral-700 dark:bg-neutral-800">
                    {number}
                  </span>
                </button>
                {renaming === slide.id ? (
                  <RenameField
                    initial={slide.name}
                    placeholder={name}
                    label={t('slides.rename')}
                    onDone={(next) => {
                      setRenaming(null);
                      refocus.current = slide.id;
                      if (next !== null && next !== slide.name) onRename(slide.id, next);
                    }}
                  />
                ) : (
                  <div className="mt-1.5 flex items-center gap-1 px-0.5">
                    <p
                      className="min-w-0 flex-1 truncate"
                      onDoubleClick={() => {
                        if (canEdit && !lockedIds.has(slide.id)) setRenaming(slide.id);
                      }}
                    >
                      {name}
                    </p>
                    {/* A slide with notes says so, while its notes are out of sight. */}
                    {slide.notes && !active && (
                      <NotebookText
                        className="size-3.5 shrink-0 text-neutral-500 dark:text-neutral-400"
                        aria-label={t('slides.notes.has')}
                        role="img"
                        data-testid="slide-has-notes"
                      />
                    )}
                  </div>
                )}
                {active && (canEdit || slide.notes) && (
                  <SlideNotesField
                    key={slide.id}
                    value={slide.notes ?? ''}
                    canEdit={canEdit}
                    label={t('slides.notes.label')}
                    placeholder={t('slides.notes.placeholder')}
                    onCommit={(notes) => onNotes(slide.id, notes)}
                  />
                )}
              </li>
            );
          })}
        </ol>
      )}
      {slides.length > 0 && (
        <div className="shrink-0 border-t border-neutral-300 p-2 dark:border-neutral-700">
          <button
            type="button"
            onClick={onStart}
            data-testid="slides-start"
            className="flex h-9 w-full items-center justify-center gap-2 rounded-md bg-(--color-primary) text-xs font-semibold text-white outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus-highlight-color)"
          >
            <Play className="size-3.5 fill-current" aria-hidden="true" />
            {t('present.start')}
          </button>
        </div>
      )}
    </aside>
  );
}

/**
 * A slide's speaker notes, under its picture: written here by whoever may
 * edit the board, and read here by everyone else. What is typed is saved
 * once the typing pauses and on leaving the field; someone else's change
 * shows straight away, unless these notes are being typed at the time.
 */
function SlideNotesField({
  value,
  canEdit,
  label,
  placeholder,
  onCommit,
}: {
  value: string;
  canEdit: boolean;
  label: string;
  placeholder: string;
  onCommit: (notes: string) => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState(value);
  const typing = useRef(false);
  const saved = useRef(value);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const commitRef = useRef(onCommit);
  commitRef.current = onCommit;

  useEffect(() => {
    saved.current = value;
    if (!typing.current) setDraft(value);
  }, [value]);

  const save = useCallback((notes: string) => {
    if (notes === saved.current) return;
    saved.current = notes;
    commitRef.current(notes);
  }, []);

  useEffect(() => {
    if (!typing.current) return;
    const timer = setTimeout(() => save(draft), NOTES_SAVE_MS);
    return () => clearTimeout(timer);
  }, [draft, save]);

  // Put away mid-word (another slide picked, the panel closed): kept all the same.
  useEffect(
    () => () => {
      if (typing.current) save(draftRef.current);
    },
    [save],
  );

  // A press anywhere else lets go of the field. The board keeps a press from
  // moving the focus, so without this the keys meant for the board would go
  // on into the notes.
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    const doc = el.ownerDocument;
    const away = (event: PointerEvent) => {
      if (doc.activeElement === el && !el.contains(event.target as Node)) el.blur();
    };
    doc.addEventListener('pointerdown', away, true);
    return () => doc.removeEventListener('pointerdown', away, true);
  }, []);

  // As tall as what is written, up to a point; past it, the notes scroll.
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [draft]);

  if (!canEdit) {
    return (
      <div
        className={cn(
          'mt-1 max-h-40 overflow-auto px-0.5 whitespace-pre-wrap text-neutral-600 dark:text-neutral-300',
          SCROLLBAR,
        )}
        aria-label={label}
        data-testid="slide-notes"
      >
        {value}
      </div>
    );
  }
  return (
    <textarea
      ref={field}
      value={draft}
      rows={2}
      maxLength={SLIDE_NOTES_MAX}
      aria-label={label}
      placeholder={placeholder}
      spellCheck
      onFocus={() => {
        typing.current = true;
      }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        typing.current = false;
        save(draftRef.current);
      }}
      onKeyDown={(event) => {
        // Keys typed here are the notes': none of them reaches the board.
        event.stopPropagation();
        if (event.key === 'Escape') event.currentTarget.blur();
      }}
      data-testid="slide-notes"
      className={cn(
        'mt-1.5 block max-h-40 min-h-12 w-full resize-none cursor-text rounded-md border border-neutral-300 bg-transparent px-1.5 py-1 text-xs leading-relaxed outline-none select-text placeholder:text-neutral-400 focus:border-(--color-primary) dark:border-neutral-700 dark:placeholder:text-neutral-500',
        SCROLLBAR,
      )}
    />
  );
}

/** The slide's name, being changed. Enter or leaving keeps it; Escape doesn't. */
function RenameField({
  initial,
  placeholder,
  label,
  onDone,
}: {
  initial: string;
  placeholder: string;
  label: string;
  onDone: (name: string | null) => void;
}) {
  const [value, setValue] = useState(initial);
  const done = useRef(false);
  const finish = (name: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(name);
  };
  return (
    <input
      autoFocus
      value={value}
      aria-label={label}
      placeholder={placeholder}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => finish(value.trim())}
      onKeyDown={(event) => {
        // Keys typed here are the name's: none of them reaches the board.
        event.stopPropagation();
        if (event.key === 'Enter') finish(value.trim());
        if (event.key === 'Escape') finish(null);
      }}
      className="mt-1 h-6 w-full rounded border border-(--color-primary) bg-transparent px-1 text-xs outline-none"
    />
  );
}

/** `value`, but taking a new one at most every `ms`, and always the last. */
function useThrottled<T>(value: T, ms: number): T {
  const [held, setHeld] = useState(value);
  const last = useRef(0);
  useEffect(() => {
    const wait = last.current + ms - performance.now();
    if (wait <= 0) {
      last.current = performance.now();
      setHeld(value);
      return;
    }
    const timer = setTimeout(() => {
      last.current = performance.now();
      setHeld(value);
    }, wait);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return held;
}
