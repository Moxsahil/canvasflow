'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { TooltipText, tooltipClasses } from '@/components/ui/tooltip-look';
import { cn } from '@/lib/utils';
import { BAR } from './board-look';

/** Lift on hover, and the squash on press. */
const ITEM_SPRING = { type: 'spring', stiffness: 300, damping: 24 } as const;
/** The tooltip slides between items rather than reappearing at each one. */
const TOOLTIP_SPRING = { type: 'spring', stiffness: 120, damping: 18 } as const;

interface Hovered {
  readonly label: string;
  /** Centre of the item, in pixels from the bar's left edge. */
  readonly centre: number;
  /** Which way along the bar the pointer came: 1 right, -1 left, 0 from outside. */
  readonly direction: number;
}

const Dock = createContext<{
  hovered: string | null;
  enter: (label: string, item: HTMLElement) => void;
}>({ hovered: null, enter: () => {} });

/** The editor's bar of tools, whose one tooltip slides along above it. */
export function GlassDock({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<Hovered | null>(null);
  const enter = useCallback((name: string, item: HTMLElement) => {
    if (!bar.current) return;
    const box = item.getBoundingClientRect();
    const centre = box.left - bar.current.getBoundingClientRect().left + box.width / 2;
    setHovered((was) => ({
      label: name,
      centre,
      direction: was ? Math.sign(centre - was.centre) : 0,
    }));
  }, []);
  const context = useMemo(
    () => ({ hovered: hovered?.label ?? null, enter }),
    [hovered?.label, enter],
  );
  const away = { x: (hovered?.direction ?? 0) * 28, opacity: 0, filter: 'blur(6px)' };

  return (
    <Dock.Provider value={context}>
      <div
        ref={bar}
        role="group"
        aria-label={label}
        onPointerLeave={() => setHovered(null)}
        // Pressed, the item has been read, and what it opens goes in the same place.
        onPointerDown={() => setHovered(null)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setHovered(null);
        }}
        className={cn('relative', BAR, className)}
      >
        <AnimatePresence>
          {hovered && (
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0, scale: 0.92, y: 8, x: hovered.centre }}
              animate={{ opacity: 1, scale: 1, y: -36, x: hovered.centre }}
              exit={{ opacity: 0, scale: 0.92, y: 8 }}
              transition={TOOLTIP_SPRING}
              className="pointer-events-none absolute top-0 left-0 z-30"
            >
              <div
                className={cn(
                  tooltipClasses,
                  'flex -translate-x-1/2 items-center justify-center overflow-hidden px-2 py-1',
                )}
              >
                <motion.span
                  key={hovered.label}
                  initial={away}
                  animate={{ x: 0, opacity: 1, filter: 'blur(0px)' }}
                  transition={{ duration: 0.3, ease: 'easeOut' }}
                  className="leading-4 whitespace-nowrap"
                >
                  <TooltipText>{hovered.label}</TooltipText>
                </motion.span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {children}
      </div>
    </Dock.Provider>
  );
}

/** One slot on the bar: what is in it rises and grows a little under the pointer. */
export function DockItem({ label, children }: { label: string; children: ReactNode }) {
  const { hovered, enter } = useContext(Dock);
  const still = useReducedMotion();
  const lifted = hovered === label && !still;
  return (
    <motion.div
      // A mouse hovering, never a finger or a pencil: a tap is no hover.
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') enter(label, event.currentTarget);
      }}
      // By keyboard only: a click focuses the tool too.
      onFocus={(event) => {
        if (event.target.matches(':focus-visible')) enter(label, event.currentTarget);
      }}
      animate={{ scale: lifted ? 1.1 : 1, y: lifted ? -3 : 0 }}
      whileTap={still ? undefined : { scale: 0.95 }}
      transition={ITEM_SPRING}
      className="flex shrink-0 items-center justify-center"
    >
      {children}
    </motion.div>
  );
}
