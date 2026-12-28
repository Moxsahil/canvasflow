import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fitRectToViewport,
  frameBounds,
  slideEntrances,
  slideStepCount,
  type FrameShape,
  type Rect,
  type Shape,
  type ShapeOverride,
} from '@canvasflow/canvas-engine';
import { MAX_ZOOM, MIN_ZOOM, type Camera, type Point } from '../machine/tool-machine.types';
import { ENTRANCE_MS, entranceOverride, HIDDEN } from './entrance';

/** How long the board takes to glide from one slide to the next. */
export const SLIDE_GLIDE_MS = 500;

/** A finger moved this far sideways, more than up or down, turns the page. */
const SWIPE_PX = 60;

/** The view that fills the screen with the slide: edge to edge, letterboxed. */
export function presentCamera(slide: Rect, board: { width: number; height: number }): Camera {
  return fitRectToViewport(slide, board, { padding: 0, maxZoom: MAX_ZOOM, minZoom: MIN_ZOOM });
}

/** What a key does while the slides are presented. */
export type PresentKeyAction = 'next' | 'previous' | 'first' | 'last' | 'end' | 'notes';

const FORWARD_KEYS = ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'];
const BACK_KEYS = ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'];

/**
 * The key's part in a presentation, or null for a key that has none: → ↓
 * Space Enter Page Down forward, ← ↑ Backspace Page Up back, Home and End to
 * either end, Escape out, N for the speaker notes. Not with a modifier held,
 * which leaves the browser's own shortcuts alone.
 */
export function presentKeyAction(
  event: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey'>,
): PresentKeyAction | null {
  if (event.metaKey || event.ctrlKey || event.altKey) return null;
  if (FORWARD_KEYS.includes(event.key)) return 'next';
  if (BACK_KEYS.includes(event.key)) return 'previous';
  if (event.key === 'Home') return 'first';
  if (event.key === 'End') return 'last';
  if (event.key === 'Escape') return 'end';
  if (event.key === 'n' || event.key === 'N') return 'notes';
  return null;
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
  /** Every shape showing on the board, for the ones that come onto a slide in steps. */
  shapes: readonly Shape[];
  /** The board's size on screen. */
  board: { width: number; height: number };
  getCamera: () => Camera;
  setCamera: (camera: Camera) => void;
  laser: Laser;
  /** Whoever asked for less motion gets cuts instead of glides. */
  reduceMotion: boolean;
  /**
   * The board's own say: false cuts from one slide straight to the next for
   * everyone, though shapes still come in as they were set to. Glides by default.
   */
  animate?: boolean;
  /** Just before the slides take the screen: put away what's open on the board. */
  onStart?: () => void;
  /** Just after: the slide that was showing, to come back to. */
  onEnd?: (last: FrameShape | null) => void;
  /**
   * Someone else's presentation being watched: the slide on their screen and
   * the steps they have brought in. While it is set this one goes where theirs
   * goes, fitted to this screen; the keys and the board turn no pages, and
   * Escape leaves.
   */
  follow?: { readonly slideId: string; readonly step: number } | null;
}

export interface Presentation {
  readonly index: number;
  readonly count: number;
  readonly slide: FrameShape | null;
  /** How many steps the slide's shapes come in over, and how many have come. */
  readonly steps: number;
  readonly revealed: number;
  /** Shapes not yet on the slide, and the ones on their way in, drawn so. */
  readonly overrides: ReadonlyMap<string, ShapeOverride> | undefined;
  /**
   * The window onto the board, in board units: the slide at rest, and between
   * two slides while the board glides, so everything but the slide stays dark.
   */
  readonly hole: Rect | null;
  readonly fullscreen: boolean;
  /** Whether the speaker notes are up on this screen. */
  readonly notesShown: boolean;
  readonly start: (from?: number) => void;
  readonly end: () => void;
  readonly next: () => void;
  readonly previous: () => void;
  readonly toggleFullscreen: () => void;
  readonly toggleNotes: () => void;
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
 * to either end, Escape out, and N puts the speaker notes up or away. The
 * screen goes full on starting; leaving full screen (Escape does that first)
 * leaves the slides showing.
 */
export function usePresentation({
  on,
  setOn,
  slides,
  shapes,
  board,
  getCamera,
  setCamera,
  laser,
  reduceMotion,
  animate = true,
  onStart,
  onEnd,
  follow = null,
}: PresentationOptions): Presentation {
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [hole, setHole] = useState<Rect | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const holeRef = useRef<Rect | null>(null);
  holeRef.current = hole;
  const glide = useRef(0);
  const enteredFullscreen = useRef(false);
  // How many of the slide's steps have come in, and the one coming in now.
  const [revealed, setRevealed] = useState(0);
  const [arriving, setArriving] = useState<{ rank: number; progress: number } | null>(null);
  const arrival = useRef(0);
  // Put away at every start, so notes are never up on a screen the room can
  // see before the presenter asks for them.
  const [notesShown, setNotesShown] = useState(false);
  const toggleNotes = useCallback(() => setNotesShown((shown) => !shown), []);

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
      if (instant || reduceMotion || !animate) {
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
    [getCamera, setCamera, reduceMotion, animate, stopGlide],
  );

  const entrances = useMemo(() => (slide ? slideEntrances(slide.id, shapes) : []), [slide, shapes]);
  const steps = entrances.length > 0 ? entrances[entrances.length - 1]!.rank : 0;

  const stopArrival = useCallback(() => {
    cancelAnimationFrame(arrival.current);
    setArriving(null);
  }, []);

  /**
   * Another slide: from its first step going forward, with all its steps in
   * coming back to it, as a slide shown again is shown as it was left.
   */
  const go = useCallback(
    (to: number, forward = true) => {
      const target = slides[to];
      if (!on || !target) return;
      stopArrival();
      setCurrentId(target.id);
      setRevealed(forward ? 0 : slideStepCount(target.id, shapes));
      show(frameBounds(target), false);
    },
    [on, slides, shapes, show, stopArrival],
  );

  /** The slide's next step comes in, played over a moment. */
  const reveal = useCallback(
    (rank: number) => {
      cancelAnimationFrame(arrival.current);
      setRevealed(rank);
      if (reduceMotion) {
        setArriving(null);
        return;
      }
      const began = performance.now();
      const step = (now: number) => {
        const progress = Math.min(1, (now - began) / ENTRANCE_MS);
        setArriving(progress < 1 ? { rank, progress } : null);
        if (progress < 1) arrival.current = requestAnimationFrame(step);
      };
      setArriving({ rank, progress: 0 });
      arrival.current = requestAnimationFrame(step);
    },
    [reduceMotion],
  );

  // Forward is the slide's next step while it has one, then the next slide.
  // Back takes the last step away, at once, then goes to the slide before.
  const next = useCallback(() => {
    if (revealed < steps) reveal(revealed + 1);
    else go(index + 1, true);
  }, [revealed, steps, reveal, go, index]);
  const previous = useCallback(() => {
    if (revealed > 0) {
      stopArrival();
      setRevealed(revealed - 1);
    } else go(index - 1, false);
  }, [revealed, stopArrival, go, index]);

  const overrides = useMemo(() => {
    if (!on || !slide || entrances.length === 0) return undefined;
    const zoom = presentCamera(frameBounds(slide), board).zoom;
    const drawn = new Map<string, ShapeOverride>();
    for (const { shape, appear, rank } of entrances) {
      if (rank > revealed) drawn.set(shape.id, HIDDEN);
      else if (arriving && rank === arriving.rank)
        drawn.set(shape.id, entranceOverride(appear.effect, arriving.progress, zoom));
    }
    return drawn.size > 0 ? drawn : undefined;
  }, [on, slide, entrances, revealed, arriving, board]);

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
      setRevealed(0);
      setArriving(null);
      setNotesShown(false);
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

  // Watching: wherever the presenter goes, this goes too — another slide
  // glided to, a step brought in as they bring it in, or taken back.
  const followSlide = follow?.slideId ?? null;
  const followStep = follow?.step ?? 0;
  useEffect(() => {
    if (!on || followSlide === null) return;
    const to = slides.findIndex((candidate) => candidate.id === followSlide);
    if (to < 0) return;
    if (slide?.id !== followSlide) {
      stopArrival();
      setCurrentId(followSlide);
      setRevealed(followStep);
      show(frameBounds(slides[to]!), false);
    } else if (followStep === revealed + 1) {
      reveal(followStep);
    } else if (followStep !== revealed) {
      stopArrival();
      setRevealed(followStep);
    }
  }, [on, followSlide, followStep, slides, slide, revealed, show, reveal, stopArrival]);

  // The keys, while presenting, and only these: every other shortcut is off.
  // Watching, only Escape, to leave.
  const watching = follow !== null;
  const key = useCallback(
    (event: KeyboardEvent) => {
      const action = presentKeyAction(event);
      if (!on || action === null || (watching && action !== 'end')) return false;
      if (action === 'next') next();
      else if (action === 'previous') previous();
      else if (action === 'first') go(0, true);
      else if (action === 'last') go(slides.length - 1, true);
      else if (action === 'notes') toggleNotes();
      else end();
      return true;
    },
    [on, watching, next, previous, go, slides.length, toggleNotes, end],
  );
  useEffect(() => {
    if (!on) return;
    const onKey = (event: KeyboardEvent) => {
      // A menu or popup open over the slides has the keys: arrows move
      // through its rows, and Escape closes it rather than the presentation.
      if (event.target instanceof Element && event.target.closest('[role="menu"], [role="dialog"]'))
        return;
      if (!key(event)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [on, key]);

  // Every slide gone while presenting: nothing left to show.
  useEffect(() => {
    if (on && slides.length === 0) end();
  }, [on, slides.length, end]);

  useEffect(() => stopGlide, [stopGlide]);
  useEffect(() => () => cancelAnimationFrame(arrival.current), []);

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
      // Watching, the board is the presenter's to point at and turn.
      if (button !== 0 || watching) return;
      const touch = pointerType === 'touch';
      press.current = { x: screen.x, y: screen.y, touch };
      if (!touch) laser.begin(point.x, point.y);
    },
    [laser, watching],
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
      steps,
      revealed: Math.min(revealed, steps),
      overrides,
      hole: on ? hole : null,
      fullscreen,
      notesShown,
      start,
      end,
      next,
      previous,
      toggleFullscreen,
      toggleNotes,
      pointerDown,
      pointerMove,
      pointerUp,
      pointerCancel,
    }),
    [
      index,
      slides.length,
      slide,
      steps,
      revealed,
      overrides,
      on,
      hole,
      fullscreen,
      notesShown,
      start,
      end,
      next,
      previous,
      toggleFullscreen,
      toggleNotes,
      pointerDown,
      pointerMove,
      pointerUp,
      pointerCancel,
    ],
  );
}
