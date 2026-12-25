import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fitRectToViewport,
  frameBounds,
  type FrameShape,
  type Rect,
} from '@canvasflow/canvas-engine';
import { MAX_ZOOM, MIN_ZOOM, type Camera, type Point } from '../machine/tool-machine.types';

/** How long the board takes to glide from one slide to the next. */
export const SLIDE_GLIDE_MS = 500;

/** A finger moved this far sideways, more than up or down, turns the page. */
const SWIPE_PX = 60;

/** The view that fills the screen with the slide: edge to edge, letterboxed. */
export function presentCamera(slide: Rect, board: { width: number; height: number }): Camera {
  return fitRectToViewport(slide, board, { padding: 0, maxZoom: MAX_ZOOM, minZoom: MIN_ZOOM });
}

/** Ease in and out, so a glide starts and lands softly. */
function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function mixRect(a: Rect, b: Rect, t: number): Rect {
  return {
    x: mix(a.x, b.x, t),
    y: mix(a.y, b.y, t),
    width: mix(a.width, b.width, t),
    height: mix(a.height, b.height, t),
  };
}

function sameRect(a: Rect, b: Rect): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

/** What draws the laser: begun, moved and ended with board points. */
interface Laser {
  begin: (x: number, y: number) => void;
  extend: (x: number, y: number) => void;
  end: () => void;
}

export interface PresentationOptions {
  /** Whether the slides are being presented; kept by the editor, which hides its chrome on it. */
  on: boolean;
  setOn: (on: boolean) => void;
  slides: readonly FrameShape[];
  /** The board's size on screen. */
  board: { width: number; height: number };
  getCamera: () => Camera;
  setCamera: (camera: Camera) => void;
  laser: Laser;
  /** Whoever asked for less motion gets cuts instead of glides. */
  reduceMotion: boolean;
  /** Just before the slides take the screen: put away what's open on the board. */
  onStart?: () => void;
  /** Just after: the slide that was showing, to come back to. */
  onEnd?: (last: FrameShape | null) => void;
}

export interface Presentation {
  readonly index: number;
  readonly count: number;
  readonly slide: FrameShape | null;
  /**
   * The window onto the board, in board units: the slide at rest, and between
   * two slides while the board glides, so everything but the slide stays dark.
   */
  readonly hole: Rect | null;
  readonly fullscreen: boolean;
  readonly start: (from?: number) => void;
  readonly end: () => void;
  readonly next: () => void;
  readonly previous: () => void;
  readonly toggleFullscreen: () => void;
  /** Pointer handlers for the board while presenting. */
  readonly pointerDown: (
    point: Point,
    screen: Point,
    button: number,
    shift: boolean,
    snap: boolean,
    pointerType: string,
  ) => void;
  readonly pointerMove: (point: Point) => void;
  readonly pointerUp: (point: Point, screen: Point) => void;
  readonly pointerCancel: () => void;
}

/**
 * Presenting the board's slides: each one in turn filling the screen, with
 * everything outside it dark, the board gliding from one to the next.
 *
 * Nothing about it is written to the board. A press on the board points with
 * the laser, a finger swiped sideways turns the page, and the keys move
 * through the deck: → Space Page Down forward, ← Page Up back, Home and End
 * to either end, Escape out. The screen goes full on starting; leaving full
 * screen (Escape does that first) leaves the slides showing.
 */
export function usePresentation({
  on,
  setOn,
  slides,
  board,
  getCamera,
  setCamera,
  laser,
  reduceMotion,
  onStart,
  onEnd,
}: PresentationOptions): Presentation {
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [hole, setHole] = useState<Rect | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const holeRef = useRef<Rect | null>(null);
  holeRef.current = hole;
  const glide = useRef(0);
  const enteredFullscreen = useRef(false);

  // The slide being shown, followed by id so a slide added or moved by
  // someone else doesn't change what is on screen; if it is deleted, the one
  // that took its place.
  const lastIndex = useRef(0);
  const found = slides.findIndex((slide) => slide.id === currentId);
  const index = found >= 0 ? found : Math.min(lastIndex.current, Math.max(0, slides.length - 1));
  lastIndex.current = index;
  const slide = on ? (slides[index] ?? null) : null;

  const boardRef = useRef(board);
  boardRef.current = board;

  const stopGlide = useCallback(() => cancelAnimationFrame(glide.current), []);

  /** Bring `target` onto the screen, from wherever the view and the window are. */
  const show = useCallback(
    (target: Rect, instant: boolean) => {
      stopGlide();
      const to = presentCamera(target, boardRef.current);
      const fromCamera = getCamera();
      const fromHole = holeRef.current ?? target;
      if (instant || reduceMotion) {
        setCamera(to);
        setHole(target);
        return;
      }
      const began = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - began) / SLIDE_GLIDE_MS);
        const e = easeInOut(t);
        setCamera(
          t < 1
            ? {
                x: mix(fromCamera.x, to.x, e),
                y: mix(fromCamera.y, to.y, e),
                zoom: mix(fromCamera.zoom, to.zoom, e),
              }
            : to,
        );
        setHole(t < 1 ? mixRect(fromHole, target, e) : target);
        if (t < 1) glide.current = requestAnimationFrame(step);
      };
      glide.current = requestAnimationFrame(step);
    },
    [getCamera, setCamera, reduceMotion, stopGlide],
  );

  const go = useCallback(
    (to: number) => {
      const target = slides[to];
      if (!on || !target) return;
      setCurrentId(target.id);
      show(frameBounds(target), false);
    },
    [on, slides, show],
  );

  const next = useCallback(() => go(index + 1), [go, index]);
  const previous = useCallback(() => go(index - 1), [go, index]);

  const start = useCallback(
    (from = 0) => {
      const first = slides[Math.max(0, Math.min(slides.length - 1, from))];
      if (!first) return;
      onStart?.();
      // From the whole screen in to the slide, so the dark closes in round it.
      const view = getCamera();
      const { width, height } = boardRef.current;
      setHole({ x: view.x, y: view.y, width: width / view.zoom, height: height / view.zoom });
      setCurrentId(first.id);
      setOn(true);
      const root = document.documentElement;
      if (!document.fullscreenElement && root.requestFullscreen) {
        root
          .requestFullscreen()
          .then(() => {
            enteredFullscreen.current = true;
          })
          .catch(() => {
            // Refused (an embed, a browser setting): the slides show in the window.
          });
      }
      // After the chrome has gone, when the board is the size it will be.
      requestAnimationFrame(() => show(frameBounds(first), false));
    },
    [slides, onStart, getCamera, setOn, show],
  );

  const end = useCallback(() => {
    stopGlide();
    const last = slide;
    setOn(false);
    setHole(null);
    laser.end();
    if (document.fullscreenElement && enteredFullscreen.current) {
      enteredFullscreen.current = false;
      document
        .exitFullscreen()
        .catch(() => {})
        .finally(() => requestAnimationFrame(() => onEnd?.(last)));
    } else {
      onEnd?.(last);
    }
  }, [slide, setOn, stopGlide, laser, onEnd]);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
      return;
    }
    document.documentElement
      .requestFullscreen?.()
      .then(() => {
        enteredFullscreen.current = true;
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const update = () => setFullscreen(document.fullscreenElement !== null);
    update();
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  // A new screen size — full screen coming or going — or the slide itself
  // moved or resized under us: fit it again, at once.
  // Turning to another slide is the glide's to show, not this.
  const fitted = useRef<{ id: string; rect: Rect; width: number; height: number } | null>(null);
  useEffect(() => {
    if (!on || !slide) {
      fitted.current = null;
      return;
    }
    const rect = frameBounds(slide);
    const last = fitted.current;
    fitted.current = { id: slide.id, rect, width: board.width, height: board.height };
    if (!last || last.id !== slide.id) return;
    if (last.width === board.width && last.height === board.height && sameRect(last.rect, rect))
      return;
    show(rect, true);
  });

  // The keys, while presenting, and only these: every other shortcut is off.
  useEffect(() => {
    if (!on) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const forward = ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'];
      const back = ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'];
      if (forward.includes(event.key)) next();
      else if (back.includes(event.key)) previous();
      else if (event.key === 'Home') go(0);
      else if (event.key === 'End') go(slides.length - 1);
      else if (event.key === 'Escape') end();
      else return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [on, next, previous, go, end, slides.length]);

  // Every slide gone while presenting: nothing left to show.
  useEffect(() => {
    if (on && slides.length === 0) end();
  }, [on, slides.length, end]);

  useEffect(() => stopGlide, [stopGlide]);

  // A press points with the laser; a finger swiped sideways turns the page.
  const press = useRef<{ x: number; y: number; touch: boolean } | null>(null);
  const pointerDown = useCallback(
    (
      point: Point,
      screen: Point,
      button: number,
      _shift: boolean,
      _snap: boolean,
      pointerType: string,
    ) => {
      if (button !== 0) return;
      const touch = pointerType === 'touch';
      press.current = { x: screen.x, y: screen.y, touch };
      if (!touch) laser.begin(point.x, point.y);
    },
    [laser],
  );
  const pointerMove = useCallback(
    (point: Point) => {
      if (press.current && !press.current.touch) laser.extend(point.x, point.y);
    },
    [laser],
  );
  const pointerUp = useCallback(
    (_point: Point, screen: Point) => {
      const held = press.current;
      press.current = null;
      if (!held) return;
      if (!held.touch) {
        laser.end();
        return;
      }
      const dx = screen.x - held.x;
      const dy = screen.y - held.y;
      if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) next();
        else previous();
      }
    },
    [laser, next, previous],
  );
  const pointerCancel = useCallback(() => {
    if (press.current && !press.current.touch) laser.end();
    press.current = null;
  }, [laser]);

  return useMemo(
    () => ({
      index,
      count: slides.length,
      slide,
      hole: on ? hole : null,
      fullscreen,
      start,
      end,
      next,
      previous,
      toggleFullscreen,
      pointerDown,
      pointerMove,
      pointerUp,
      pointerCancel,
    }),
    [
      index,
      slides.length,
      slide,
      on,
      hole,
      fullscreen,
      start,
      end,
      next,
      previous,
      toggleFullscreen,
      pointerDown,
      pointerMove,
      pointerUp,
      pointerCancel,
    ],
  );
}
