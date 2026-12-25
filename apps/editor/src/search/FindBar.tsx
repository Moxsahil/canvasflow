import { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useT } from '../i18n';
import type { CanvasSearch } from './useCanvasSearch';
import { TOP_ACTION_BUTTON } from '../toolbar/top-actions';

/** How far above its place the bar starts, so it comes down from the top edge. */
const DROP = -64;

/**
 * Find on canvas: a bar at the top of the board, centred, that comes down from
 * the top edge when search opens and goes back up when it closes.
 *
 * Where the top row has no room beside it (a phone, a narrow window) the
 * editor clears that row while it is open, and the bar takes the row's width
 * on a phone.
 */
export function FindBar({ search, phone }: { search: CanvasSearch; phone: boolean }) {
  const t = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const still = useReducedMotion();

  // Keyed on the request counter as well as `open`, so a second ⌘F, or the
  // search button pressed again, selects what's already in the field.
  useEffect(() => {
    if (search.open) inputRef.current?.select();
  }, [search.open, search.focusRequest]);

  const hasQuery = search.query.trim().length > 0;
  const total = search.truncated ? `${search.matchCount}+` : String(search.matchCount);
  const off = { y: still ? 0 : DROP, opacity: 0 };

  return (
    <AnimatePresence>
      {search.open && (
        <div
          data-find-bar=""
          className={cn(
            'pointer-events-none absolute z-(--zIndex-layerUI) flex justify-center',
            phone
              ? 'inset-x-[calc(0.5rem+env(safe-area-inset-left))] top-[calc(0.5rem+env(safe-area-inset-top))]'
              : 'inset-x-4 top-4',
          )}
        >
          <motion.form
            initial={off}
            animate={{ y: 0, opacity: 1 }}
            exit={off}
            transition={{ type: 'spring', stiffness: 520, damping: 40 }}
            onSubmit={(event) => {
              event.preventDefault();
              search.goToNext();
            }}
            role="search"
            className={cn(
              'pointer-events-auto flex h-9 items-center gap-1 rounded-[10px] border border-(--default-border-color) bg-(--island-bg-color) pr-1',
              phone ? 'w-full' : 'w-90 max-w-full',
            )}
          >
            <Search className="ml-3 size-4 shrink-0 text-(--keybinding-color)" aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              value={search.query}
              onChange={(event) => search.setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  // Shift+Enter walks backwards; the plain form submit goes forward.
                  if (event.shiftKey) {
                    event.preventDefault();
                    search.goToPrevious();
                  }
                  return;
                }
                if (event.key === 'Escape') {
                  // Stopped here so the editor's global Escape doesn't also
                  // cancel the active tool on the way past.
                  event.preventDefault();
                  event.stopPropagation();
                  search.closeSearch();
                }
              }}
              placeholder={t('menu.findOnCanvas')}
              aria-label={t('menu.findOnCanvas')}
              className="h-full min-w-0 flex-1 bg-transparent px-1.5 text-xs text-(--text-primary-color) outline-none placeholder:text-(--keybinding-color)"
            />
            <span
              className="shrink-0 whitespace-nowrap px-1 text-xs tabular-nums text-(--keybinding-color)"
              aria-live="polite"
            >
              {hasQuery
                ? search.matchCount === 0
                  ? t('search.noResults')
                  : `${search.focusPosition}/${total}`
                : ''}
            </span>
            <BarButton
              label={t('search.previous')}
              disabled={search.matchCount === 0}
              onClick={search.goToPrevious}
            >
              <ChevronUp className="size-4" aria-hidden="true" />
            </BarButton>
            <BarButton
              label={t('search.next')}
              disabled={search.matchCount === 0}
              onClick={search.goToNext}
            >
              <ChevronDown className="size-4" aria-hidden="true" />
            </BarButton>
            <BarButton label={t('search.close')} onClick={search.closeSearch}>
              <X className="size-4" aria-hidden="true" />
            </BarButton>
          </motion.form>
        </div>
      )}
    </AnimatePresence>
  );
}

/**
 * The search button in the bar at the top right: one press opens the find
 * bar, the next closes it. It stays tinted while the bar is up.
 */
export function FindButton({ search }: { search: CanvasSearch }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={search.open ? search.closeSearch : search.openSearch}
      aria-label={t('menu.findOnCanvas')}
      aria-expanded={search.open}
      data-state={search.open ? 'open' : 'closed'}
      data-testid="find-button"
      className={TOP_ACTION_BUTTON}
    >
      <Search aria-hidden="true" />
    </button>
  );
}

function BarButton({
  label,
  onClick,
  disabled = false,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={cn(
        'flex size-7 shrink-0 items-center justify-center rounded-full text-(--icon-fill-color) transition-colors focus-visible:shadow-[0_0_0_2px_var(--focus-highlight-color)] focus-visible:outline-none',
        disabled ? 'cursor-default opacity-35' : 'hover:bg-(--button-hover-bg)',
      )}
    >
      {children}
    </button>
  );
}
