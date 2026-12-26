'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
} from 'react';
import type { Shape } from '@canvasflow/canvas-engine';
import { ArrowRight } from 'lucide-react';
import { WHITEBOARD_HREF } from '@/lib/whiteboard';
import type { BoardProps } from './board';
import { TapToDraw } from './tap-to-draw';

/** How far below the window the board starts loading, so it is there on arrival. */
const LOAD_AHEAD = '500px';

/** A screen that is mainly touched, rather than pointed at with a mouse. */
const TOUCH = '(pointer: coarse)';
const isTouch = () => window.matchMedia(TOUCH).matches;
function watchTouch(changed: () => void): () => void {
  const query = window.matchMedia(TOUCH);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
}

/**
 * The board's frame, and when its code is fetched.
 *
 * The drawing code is a good deal heavier than the rest of the page, so nobody
 * pays for it at the top: with a mouse it loads as the section comes near, and
 * on a touch screen only once the board is tapped. The tap matters there for
 * another reason — a board that takes every touch would stop a thumb from
 * scrolling past it.
 */
export function TryBoard() {
  const frame = useRef<HTMLDivElement>(null);
  const touch = useSyncExternalStore(watchTouch, isTouch, () => false);
  const [tapped, setTapped] = useState(false);
  const [near, setNear] = useState(false);
  const [Board, setBoard] = useState<ComponentType<BoardProps> | null>(null);
  const [failed, setFailed] = useState(false);
  const [shapes, setShapes] = useState<readonly Shape[]>([]);

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin: LOAD_AHEAD },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  /** Bring the whole board onto the screen, its tools included, once it is to be used. */
  const showWhole = useCallback(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    frame.current?.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
  }, []);

  const wanted = tapped || (near && !touch);
  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;
    import('./board').then(
      (module) => {
        if (!cancelled) setBoard(() => module.Board);
      },
      // Said in the frame rather than thrown: the rest of the page is fine.
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [wanted]);

  /**
   * Put the drawing on the clipboard, in the form the editor pastes. The
   * editor is another site as far as storage goes, so it cannot see this one's.
   */
  const copyDrawing = useCallback(() => {
    // Without its pictures, whose pixels are only here.
    const kept = shapes.filter(({ kind }) => kind !== 'image');
    if (kept.length === 0) return;
    const text = JSON.stringify({ type: 'canvasflow/clipboard', version: 1, shapes: kept });
    // Refused or unavailable, the link still opens the editor.
    navigator.clipboard?.writeText(text).catch(() => {});
  }, [shapes]);

  return (
    <div className="mt-10">
      <div
        ref={frame}
        className="relative h-[min(80svh,640px)] min-h-[440px] overflow-hidden rounded-2xl bg-[#101012] ring-1 ring-white/10"
      >
        {Board ? (
          <Board startActive={tapped} touch={touch} onWake={showWhole} onShapes={setShapes} />
        ) : failed ? (
          <p className="flex h-full items-center justify-center px-6 text-center text-sm text-[#9f9fa9]">
            The board didn’t load here. You can still open the full editor below.
          </p>
        ) : touch && !tapped ? (
          <TapToDraw
            onTap={() => {
              setTapped(true);
              showWhole();
            }}
          />
        ) : (
          <p
            role={wanted ? 'status' : undefined}
            className="flex h-full items-center justify-center text-sm text-[#9f9fa9]"
          >
            Loading the board…
          </p>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 text-sm text-[#9f9fa9]">
        <p>
          {shapes.length > 0
            ? 'Opening the editor copies your drawing, so you can paste it there.'
            : 'Your drawing stays in this browser.'}
        </p>
        <a
          href={WHITEBOARD_HREF}
          target="_blank"
          rel="noreferrer"
          onClick={copyDrawing}
          className="group inline-flex items-center gap-1.5 font-medium text-[#fafafa] outline-offset-4 transition-colors hover:text-[#4d84fd] focus-visible:outline-2 focus-visible:outline-[#4d84fd]"
        >
          Open the full editor
          <ArrowRight
            className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
            aria-hidden="true"
          />
        </a>
      </div>
    </div>
  );
}
