import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Check, CircleAlert } from 'lucide-react';
import { menuChipClasses, menuSurfaceClasses } from '@/components/ui/menu-look';
import { cn } from '@/lib/utils';

/** How long a toast stays up. */
export const TOAST_DURATION_MS = 3000;

/** How long one with something to click stays up: long enough to read it and reach it. */
export const TOAST_ACTION_DURATION_MS = 6000;

/** Between the toast and the zoom panel under it. */
const TOAST_GAP = 8;
/** From the board's bottom edge, with no zoom panel to stand on: the chrome's own margin. */
const TOAST_EDGE = 8;

/** The one thing a toast can offer back: taking back what it reports, say. */
export interface ToastAction {
  readonly label: string;
  readonly run: () => void;
}

export interface ToastMessage {
  /** Changes with every toast, so the same words twice still start afresh. */
  readonly id: number;
  readonly text: string;
  /** Something did not go as asked, said as plainly as when it did. */
  readonly tone?: 'warn';
  readonly action?: ToastAction;
}

// The toast on screen lives here rather than in a component: deleting the open
// board moves the editor to another one, which builds the whole editor again,
// and the toast saying so — with its Undo — has to be there on the next board.
let current: ToastMessage | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let lastId = 0;
const listeners = new Set<(toast: ToastMessage | null) => void>();

function publish(toast: ToastMessage | null): void {
  current = toast;
  for (const listener of listeners) listener(toast);
}

/** Takes the toast down now, if `id` is still the one up (or any, with none). */
export function hideToast(id?: number): void {
  if (!current || (id !== undefined && current.id !== id)) return;
  if (timer) clearTimeout(timer);
  timer = null;
  publish(null);
}

/**
 * Puts a toast up, wherever it is called from, and takes it down after
 * `TOAST_DURATION_MS`, or `TOAST_ACTION_DURATION_MS` when it offers an action.
 * Showing another while one is up replaces it and starts the time again,
 * rather than stacking.
 */
/** Puts a toast up, and says which it is for `hideToast`. */
export function showToast(text: string, tone?: 'warn', action?: ToastAction): number {
  lastId += 1;
  const id = lastId;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => hideToast(id), action ? TOAST_ACTION_DURATION_MS : TOAST_DURATION_MS);
  publish({ id, text, ...(tone ? { tone } : {}), ...(action ? { action } : {}) });
  return id;
}

/** The toast on screen, for the editor to draw, and the way to put one up. */
export function useToast(): {
  toast: ToastMessage | null;
  show: typeof showToast;
} {
  const [toast, setToast] = useState<ToastMessage | null>(current);

  useEffect(() => {
    listeners.add(setToast);
    // Whatever went up between the first render and now.
    setToast(current);
    return () => {
      listeners.delete(setToast);
    };
  }, []);

  return { toast, show: showToast };
}

/**
 * A word that something worked — or, in the warning tone, that it did not —
 * in the menus' look, just above the zoom panel at the bottom-right of the
 * board, or in that corner itself when the panel is away (focus and view
 * mode, a narrow window).
 *
 * For news that needs nothing back: it goes by itself, and takes no clicks
 * but its one action — an Undo for what it reports — when it has one.
 * Anything that asks for a choice is a notice instead.
 */
export function Toast({ toast }: { toast: ToastMessage | null }) {
  const regionRef = useRef<HTMLDivElement>(null);
  const [bottom, setBottom] = useState(TOAST_EDGE);

  // Measured as each toast goes up, from wherever the panel is at the time.
  // Its height belongs to its own styles, and copying the number here would
  // leave the toast sitting on it, or floating, the day those change.
  useLayoutEffect(() => {
    const region = regionRef.current;
    const board = region?.offsetParent as HTMLElement | null | undefined;
    if (!toast || !board) return;
    const panel = board.querySelector<HTMLElement>('[data-zoom-panel]');
    setBottom(panel ? board.clientHeight - panel.offsetTop + TOAST_GAP : TOAST_EDGE);
  }, [toast]);

  return (
    <div
      ref={regionRef}
      role="status"
      aria-live="polite"
      className="cf-toast pointer-events-none absolute right-4 z-(--zIndex-popup) flex justify-end"
      style={{ bottom }}
    >
      <MotionConfig reducedMotion="user">
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              data-testid="toast"
              className={cn(
                menuSurfaceClasses,
                'flex h-9 items-center gap-2 px-3 text-xs',
                // Only what it offers takes the pointer; the rest of the
                // corner stays the board's.
                toast.action && 'pointer-events-auto pr-1',
              )}
            >
              {toast.tone === 'warn' ? (
                <CircleAlert
                  aria-hidden="true"
                  className="size-4 shrink-0 text-amber-600 dark:text-amber-400"
                />
              ) : (
                <Check aria-hidden="true" className="size-4 shrink-0" />
              )}
              <span>{toast.text}</span>
              {toast.action && (
                <button
                  type="button"
                  className={menuChipClasses}
                  onClick={() => {
                    hideToast(toast.id);
                    toast.action?.run();
                  }}
                  data-testid="toast-action"
                >
                  {toast.action.label}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </MotionConfig>
    </div>
  );
}
