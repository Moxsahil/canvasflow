'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {
  BoardDocument,
  COARSE_HIT_MARGIN,
  HIT_MARGIN,
  SpatialIndex,
  arrowsAffectedBy,
  boxOutlineOf,
  computeBoundingRect,
  createText,
  fitRectToViewport,
  fitShapeToText,
  forgetTextLayouts,
  geoHasCorners,
  hitTest,
  hitTestMarquee,
  isArrow,
  isGeoKind,
  isText,
  isTextContainer,
  normalizeRect,
  rectIntersectsViewport,
  renderInteractiveScene,
  renderNewElementScene,
  renderStaticScene,
  reshapeBox,
  setupCanvas,
  shapeHandleAt,
  shapeTextOf,
  shapesIntersectingSegment,
  withEndsOnOutline,
  withHandlePointInserted,
  withHandlePointMoved,
  withSegmentMoved,
  type ArrowShape,
  type BindingHint,
  type BoxOutline,
  type Camera,
  type LineShape,
  type Rect,
  type Shape,
  type ShapeUpdate,
} from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';
import { cursorFor, gripAt, resized, rotated, type Grip } from './board-handles';
import type { Arrange } from './board-controls';
import { Halo } from './board-halo';
import { BoardImages } from './board-images';
import { GREYS, SHEET } from './board-look';
import {
  byId,
  drawnShape,
  followed,
  hintFor,
  moveUpdates,
  newId,
  reattached,
  settled,
  toWorld,
  withUpdates,
  zoomAt,
  type Point,
} from './board-shapes';
import { restoreBoard, saveBoard } from './board-storage';
import {
  DEFAULT_STYLE,
  kindOf,
  noteStyle,
  sectionsFor,
  styleOf,
  type BoardStyle,
} from './board-style';
import { BoardText, holdsWords, wordsOf, withWords, type WordsShape } from './board-text';
import {
  CornerMark,
  FoldedViewBar,
  NarrowBars,
  Toolbar,
  ViewBar,
  type ToolbarProps,
  type ViewProps,
} from './board-toolbar';
import { LOCKABLE, TOOLS, familyOf, type Tool } from './board-tools';
import { TapToDraw } from './tap-to-draw';

const HOME: Camera = { x: 0, y: 0, zoom: 1 };
/** Where to look to see the whole drawing, never closer than life size. */
const fitDrawing = (drawing: Rect, size: { width: number; height: number }) =>
  fitRectToViewport(drawing, size, { maxZoom: 1, minZoom: 0.25 });
const NUDGE: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
const FONT_URL = '/assets/fonts/excalifont/excalifont-latin.woff2';
/** A scroll's push on the zoom, as the editor has it. */
const ZOOM_PER_PIXEL = 0.0015;
/** Narrower than this and the board has the editor's phone layout. */
const NARROW = 768;
/** How far a press on a shape goes, in screen pixels, before it is a drag. */
const DRAG_SLOP = 3;

const CURSOR: Record<Tool, string> = {
  hand: 'grab',
  select: 'default',
  freehand: 'crosshair',
  eraser: 'cell',
  rectangle: 'crosshair',
  diamond: 'crosshair',
  ellipse: 'crosshair',
  geo: 'crosshair',
  arrow: 'crosshair',
  line: 'crosshair',
  text: 'text',
  image: 'default',
  note: 'crosshair',
};

/** A drag that changes shapes already on the board. Points are in board coordinates. */
type Change = { from: Point; begun: boolean } & (
  | { kind: 'move'; ids: ReadonlySet<string> }
  | { kind: 'grip'; origin: Shape; grip: Grip }
  | { kind: 'point'; origin: LineShape | ArrowShape; index: number }
  | { kind: 'segment'; origin: ArrowShape; index: number }
);

/** What the pointer is in the middle of. */
type Gesture =
  | Change
  | { kind: 'draw'; id: string; path: Point[] }
  | { kind: 'erase'; last: Point; ids: Set<string> }
  | { kind: 'marquee'; from: Point }
  | { kind: 'pan'; screen: Point };

const isChange = (gesture: Gesture): gesture is Change =>
  gesture.kind === 'move' ||
  gesture.kind === 'grip' ||
  gesture.kind === 'point' ||
  gesture.kind === 'segment';

/** What a gesture shows before it is let go. */
interface Preview {
  readonly draft?: Shape | null;
  readonly erasing?: ReadonlySet<string>;
  readonly updates?: readonly ShapeUpdate[];
  readonly marquee?: Rect;
  /** The shape an arrow's end would attach to, and where. */
  readonly hint?: BindingHint | null;
}

export interface BoardProps {
  /** Opened by a tap on it, so already taking touches. */
  startActive: boolean;
  /** On a touch screen, where the board waits to be tapped before it takes any. */
  touch: boolean;
  /** Tapped to be used again, after Done. */
  onWake: () => void;
  /** The drawing, each time it changes. */
  onShapes: (shapes: readonly Shape[]) => void;
}

/**
 * The editor's board on the page: its engine, its toolbar, its style bar and
 * its zoom bar, without what needs an account or somebody to share with.
 *
 * It shares the page with someone who may only be scrolling by. Until it is
 * pressed, scrolling over it moves the page; from then the wheel moves the
 * board, until the pointer leaves it. A touch screen has a button for each.
 */
export function Board({ startActive, touch, onWake, onShapes }: BoardProps) {
  const [doc] = useState(() => {
    const board = new BoardDocument();
    restoreBoard(board);
    return board;
  });
  const [shapes, setShapes] = useState<Shape[]>(() => doc.getShapes());
  const [active, setActive] = useState(startActive);
  const [tool, setTool] = useState<Tool>('freehand');
  const [locked, setLocked] = useState(false);
  /** What the next shape is drawn with. */
  const [style, setStyle] = useState<BoardStyle>(DEFAULT_STYLE);
  /** Where the style bar was dragged to, or null while it follows the selection. */
  const [pin, setPin] = useState<Point | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [camera, setCamera] = useState<Camera>(HOME);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [preview, setPreview] = useState<Preview>({});
  /** The shape being typed into, words as typed so far. */
  const [typing, setTyping] = useState<WordsShape | null>(null);
  /** What is under a mouse that is not pressed, over the selection. */
  const [hover, setHover] = useState<{ cursor?: string; handle?: string }>({});
  const [notice, setNotice] = useState('');
  const [images] = useState(() => new BoardImages());
  const [fontRevision, setFontRevision] = useState(0);
  const [imageRevision, setImageRevision] = useState(0);

  const root = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const sceneCanvas = useRef<HTMLCanvasElement>(null);
  const draftCanvas = useRef<HTMLCanvasElement>(null);
  const selectionCanvas = useRef<HTMLCanvasElement>(null);
  const picture = useRef<HTMLInputElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const typingRef = useRef<WordsShape | null>(null);
  /** A colour is being dragged for, which is one step to undo however long it takes. */
  const choosing = useRef(false);

  const changeTyping = useCallback((shape: WordsShape | null) => {
    typingRef.current = shape;
    setTyping(shape);
  }, []);

  // --- the drawing ---------------------------------------------------------
  useEffect(() => {
    onShapes(doc.getShapes());
    return doc.onChange(() => {
      const next = doc.getShapes();
      setShapes(next);
      onShapes(next);
      saveBoard(doc);
      images.save(next);
      // An undo can take a selected shape away.
      setSelected((ids) => {
        const left = next.filter((shape) => ids.has(shape.id));
        return left.length === ids.size ? ids : new Set(left.map((shape) => shape.id));
      });
    });
  }, [doc, images, onShapes]);

  const index = useMemo(() => {
    const spatial = new SpatialIndex();
    spatial.rebuild(shapes);
    return spatial;
    // The font too: words measure differently once it lands.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shapes, fontRevision]);

  /** Each edit is an undo step of its own, however quickly it follows the last. */
  const edit = useCallback(
    (change: () => void) => {
      doc.breakUndoGroup();
      change();
    },
    [doc],
  );

  // The board's hand-drawn font. A canvas does not wait for one, so what was
  // drawn in its stand-in is measured and drawn again when it arrives.
  useEffect(() => {
    let cancelled = false;
    const font = new FontFace('Excalifont', `url(${FONT_URL}) format('woff2')`);
    font.load().then(
      (loaded) => {
        if (cancelled) return;
        document.fonts.add(loaded);
        forgetTextLayouts();
        setFontRevision((revision) => revision + 1);
      },
      // The stand-in is still readable.
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(
    () => images.cache.subscribe(() => setImageRevision((revision) => revision + 1)),
    [images],
  );
  useEffect(() => {
    images.cache.ensure(shapes.flatMap((shape) => (shape.kind === 'image' ? [shape.fileId] : [])));
  }, [images, shapes]);
  useEffect(() => {
    if (!notice) return;
    const gone = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(gone);
  }, [notice]);

  // --- its size, and where it looks ----------------------------------------
  useLayoutEffect(() => {
    const element = surface.current;
    if (!element) return;
    let first = true;
    const observer = new ResizeObserver(() => {
      const next = { width: element.clientWidth, height: element.clientHeight };
      setSize(next);
      if (!first) return;
      first = false;
      // A drawing made on a wider screen may start outside this one.
      const kept = computeBoundingRect(doc.getShapes());
      if (
        kept &&
        (kept.x < 0 ||
          kept.y < 0 ||
          kept.x + kept.width > next.width ||
          kept.y + kept.height > next.height)
      ) {
        setCamera(fitDrawing(kept, next));
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [doc]);

  const drawing = useMemo(() => computeBoundingRect(shapes), [shapes]);
  const showDrawing = () => {
    if (drawing) setCamera(fitDrawing(drawing, size));
  };

  const lost = drawing !== null && size.width > 0 && !rectIntersectsViewport(drawing, camera, size);

  // --- painting ------------------------------------------------------------
  const shown = useMemo(() => {
    let next: readonly Shape[] = shapes;
    if (preview.updates) next = withUpdates(next, preview.updates);
    // As typed, so a note's paper grows with its words.
    if (typing) next = next.map((shape) => (shape.id === typing.id ? typing : shape));
    return next;
  }, [shapes, preview.updates, typing]);

  useLayoutEffect(() => {
    const canvas = sceneCanvas.current;
    if (!canvas || size.width === 0) return;
    const ctx = setupCanvas(canvas, { ...size, devicePixelRatio: window.devicePixelRatio });
    renderStaticScene(ctx, canvas, {
      ...size,
      // A text shape is nothing but its words, which the field is showing.
      shapes: typing && isText(typing) ? shown.filter(({ id }) => id !== typing.id) : shown,
      camera,
      darkMode: true,
      cull: true,
      pendingErasureIds: preview.erasing,
      editingLabelId: typing?.id,
      editingNoteId: typing?.id,
      images: images.cache,
    });
  }, [shown, camera, size, preview.erasing, typing, images, fontRevision, imageRevision]);

  // Over the drawing: the selection's box, its corners and turning dot, a
  // line's own points, and where an arrow would attach.
  useLayoutEffect(() => {
    const canvas = selectionCanvas.current;
    if (!canvas || size.width === 0) return;
    const ctx = setupCanvas(canvas, { ...size, devicePixelRatio: window.devicePixelRatio });
    renderInteractiveScene(ctx, canvas, {
      ...size,
      shapes: shown,
      selectedIds: typing ? [] : [...selected],
      marquee: preview.marquee ?? null,
      camera,
      hoveredHandleId: hover.handle ?? null,
      bindingHint: preview.hint ?? null,
      darkMode: true,
      handleSize: touch ? 16 : undefined,
    });
  }, [
    shown,
    camera,
    size,
    preview.marquee,
    preview.hint,
    selected,
    typing,
    hover,
    touch,
    fontRevision,
  ]);

  // The mark being made has a canvas of its own, so a long drawing under it is
  // not painted again for every point.
  useLayoutEffect(() => {
    const canvas = draftCanvas.current;
    if (!canvas || size.width === 0) return;
    const ctx = setupCanvas(canvas, { ...size, devicePixelRatio: window.devicePixelRatio });
    renderNewElementScene(ctx, canvas, {
      ...size,
      newElement: preview.draft ?? null,
      camera,
      darkMode: true,
    });
  }, [preview.draft, camera, size]);

  // --- words ---------------------------------------------------------------
  const finishTyping = useCallback(() => {
    const shape = typingRef.current;
    if (!shape) return;
    changeTyping(null);
    const blank = wordsOf(shape).trim() === '';
    const stored = doc.getShapes().some(({ id }) => id === shape.id);
    if (isText(shape) && blank) {
      if (stored) edit(() => doc.deleteShapes([shape.id]));
      return;
    }
    if (!stored) {
      edit(() => doc.addShape(shape));
    } else {
      const { id, ...patch } = isTextContainer(shape) ? fitShapeToText(shape) : shape;
      edit(() => doc.updateShapes(followed(doc.getShapes(), [{ id, patch }])));
    }
    setSelected(new Set([shape.id]));
  }, [changeTyping, doc, edit]);

  const typeAt = useCallback(
    (point: Point) =>
      changeTyping(
        createText({
          id: newId(),
          x: point.x,
          // The caret stands on the press, not under it.
          y: point.y - style.fontSize * 0.6,
          text: '',
          strokeColor: style.strokeColor,
          opacity: style.opacity,
          fontFamily: style.fontFamily,
          fontSize: style.fontSize,
          textAlign: style.textAlign,
        }),
      ),
    [changeTyping, style],
  );

  // --- pointers ------------------------------------------------------------
  const screenPoint = (event: { clientX: number; clientY: number }): Point => {
    const rect = surface.current!.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const hitAt = (point: Point, coarse: boolean) =>
    hitTest(shapes, index, point.x, point.y, camera.zoom, {
      margin: coarse ? COARSE_HIT_MARGIN : HIT_MARGIN,
      selectedIds: [...selected],
    });

  /** The one selected shape, the only time a selection can be reshaped. */
  const only = selected.size === 1 ? shapes.find(({ id }) => selected.has(id)) : undefined;

  /** What a press here takes hold of on the selected shape: a point, a corner, a side, the dot. */
  const holdAt = (point: Point, coarse: boolean): (Change & { cursor: string }) | null => {
    if (!only) return null;
    const start = { from: point, begun: false };
    if (only.kind === 'line' || only.kind === 'arrow') {
      const handle = shapeHandleAt(only, point.x, point.y, camera.zoom);
      if (!handle) return null;
      const { index } = handle;
      if (handle.type === 'segment') {
        return { ...start, kind: 'segment', origin: only as ArrowShape, index, cursor: 'move' };
      }
      // The handles between two points put a new one there first.
      const origin =
        handle.type === 'vertex' ? only : withHandlePointInserted(only, index, handle.x, handle.y);
      return { ...start, kind: 'point', origin, index, cursor: 'pointer' };
    }
    const grip = gripAt(only, point, camera.zoom, coarse);
    return grip && { ...start, kind: 'grip', origin: only, grip, cursor: cursorFor(grip, only) };
  };

  /** What the shapes become with the drag at this point, and where an arrow's end would attach. */
  const changesAt = (
    change: Change,
    point: Point,
    stepped: boolean,
    letGo: boolean,
  ): { updates: ShapeUpdate[]; hint?: BindingHint | null } => {
    const dx = point.x - change.from.x;
    const dy = point.y - change.from.y;
    switch (change.kind) {
      case 'move':
        return { updates: moveUpdates(shapes, change.ids, dx, dy) };
      case 'grip': {
        const { origin, grip } = change;
        const {
          id,
          kind: _kind,
          ...patch
        } = grip.kind === 'rotate'
          ? rotated(origin, point, stepped)
          : resized(origin, grip.handle, dx, dy);
        return { updates: followed(shapes, [{ id, patch }]) };
      }
      case 'segment': {
        const { x, y, points } = withSegmentMoved(change.origin, change.index, dx, dy);
        return { updates: [{ id: change.origin.id, patch: { x, y, points, routeFixed: true } }] };
      }
      case 'point': {
        const { origin, index } = change;
        const [px, py] = origin.points[index]!;
        const moved = withHandlePointMoved(origin, index, origin.x + px + dx, origin.y + py + dy);
        if (!isArrow(moved)) {
          return {
            updates: [{ id: moved.id, patch: { x: moved.x, y: moved.y, points: moved.points } }],
          };
        }
        const held = reattached(moved, index, shapes, camera.zoom);
        // The end stays under the pointer until it is let go; an elbow arrow's
        // route follows it all the way.
        const { x, y, points, startBinding, endBinding } =
          letGo || held.arrowType === 'elbow' ? settled(held, shapes) : held;
        return {
          updates: [{ id: held.id, patch: { x, y, points, startBinding, endBinding } }],
          hint: hintFor(held, index === 0 ? 0 : 1, shapes),
        };
      }
    }
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button > 1) return;
    setActive(true);
    setHover({});
    // A press anywhere else ends the typing, and does nothing more.
    if (typingRef.current) {
      finishTyping();
      root.current?.focus({ preventScroll: true });
      event.preventDefault();
      return;
    }
    root.current?.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    const screen = screenPoint(event);
    pointers.current.set(event.pointerId, screen);
    if (pointers.current.size > 1) {
      // A second finger: the two of them move and zoom the board, and whatever
      // the first had begun was not meant.
      gesture.current = null;
      setPreview({});
      return;
    }

    const point = toWorld(camera, screen);
    if (tool === 'hand' || event.button === 1) {
      event.preventDefault();
      gesture.current = { kind: 'pan', screen };
    } else if (tool === 'eraser') {
      gesture.current = { kind: 'erase', last: point, ids: new Set() };
      eraseTo(point);
    } else if (tool === 'select') {
      const coarse = event.pointerType !== 'mouse';
      const hold = holdAt(point, coarse);
      const hit = hold ? null : hitAt(point, coarse);
      if (hold) {
        gesture.current = hold;
      } else if (hit) {
        const ids = selected.has(hit.id)
          ? selected
          : new Set(event.shiftKey ? [...selected, hit.id] : [hit.id]);
        setSelected(ids);
        gesture.current = { kind: 'move', from: point, begun: false, ids };
      } else {
        setSelected(new Set());
        gesture.current = { kind: 'marquee', from: point };
      }
    } else {
      setSelected(new Set());
      const id = newId();
      gesture.current = { kind: 'draw', id, path: [point] };
      if (tool !== 'text') {
        setPreview(previewOf(id, [point]));
      }
    }
  };

  const previewOf = (id: string, path: Point[]): Preview => {
    // Nothing yet for a press that has not gone anywhere, unless it is a mark
    // in itself: a box shows its usual size only once let go.
    const still = path.length === 1 && tool !== 'freehand' && tool !== 'note';
    const draft = still ? null : drawnShape(tool, id, path, style, shapes, camera.zoom);
    return { draft, hint: hintFor(draft, 1, shapes) };
  };

  const eraseTo = (point: Point) => {
    const current = gesture.current;
    if (current?.kind !== 'erase') return;
    const segment = [
      [current.last.x, current.last.y],
      [point.x, point.y],
    ] as const;
    for (const id of shapesIntersectingSegment(shapes, index, segment, camera.zoom)) {
      current.ids.add(id);
    }
    current.last = point;
    setPreview({ erasing: new Set(current.ids) });
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const before = pointers.current.get(event.pointerId);
    if (!before) {
      if (tool !== 'select' || event.pointerType !== 'mouse' || typing) return;
      const point = toWorld(camera, screenPoint(event));
      const handle = only && shapeHandleAt(only, point.x, point.y, camera.zoom)?.id;
      const cursor = holdAt(point, false)?.cursor ?? (hitAt(point, false) ? 'move' : undefined);
      setHover((was) =>
        was.cursor === cursor && was.handle === handle ? was : { cursor, handle },
      );
      return;
    }
    const screen = screenPoint(event);
    pointers.current.set(event.pointerId, screen);

    if (pointers.current.size > 1) {
      const other = [...pointers.current].find(([id]) => id !== event.pointerId)![1];
      const gapBefore = Math.hypot(before.x - other.x, before.y - other.y);
      const gap = Math.hypot(screen.x - other.x, screen.y - other.y);
      const middleBefore = { x: (before.x + other.x) / 2, y: (before.y + other.y) / 2 };
      const middle = { x: (screen.x + other.x) / 2, y: (screen.y + other.y) / 2 };
      setCamera((view) => {
        const zoomed = gapBefore > 0 ? zoomAt(view, middleBefore, gap / gapBefore) : view;
        return {
          ...zoomed,
          x: zoomed.x - (middle.x - middleBefore.x) / zoomed.zoom,
          y: zoomed.y - (middle.y - middleBefore.y) / zoomed.zoom,
        };
      });
      return;
    }

    const current = gesture.current;
    if (!current) return;
    const point = toWorld(camera, screen);
    if (isChange(current)) {
      const gone = Math.hypot(point.x - current.from.x, point.y - current.from.y) * camera.zoom;
      current.begun ||= gone > DRAG_SLOP;
      if (current.begun) setPreview(changesAt(current, point, event.shiftKey, false));
      return;
    }
    switch (current.kind) {
      case 'pan': {
        const { x, y } = current.screen;
        current.screen = screen;
        setCamera((view) => ({
          ...view,
          x: view.x - (screen.x - x) / view.zoom,
          y: view.y - (screen.y - y) / view.zoom,
        }));
        return;
      }
      case 'erase':
        eraseTo(point);
        return;
      case 'marquee':
        setPreview({
          marquee: normalizeRect(current.from.x, current.from.y, point.x, point.y),
        });
        return;
      case 'draw': {
        // Every point the pointer went through, not only the latest: a quick
        // stroke otherwise comes out in corners.
        const events = event.nativeEvent.getCoalescedEvents?.() ?? [];
        const passed = events.length > 0 ? events : [event.nativeEvent];
        current.path.push(...passed.map((each) => toWorld(camera, screenPoint(each))));
        if (tool !== 'text') setPreview(previewOf(current.id, current.path));
      }
    }
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(event.pointerId)) return;
    const current = gesture.current;
    gesture.current = null;
    setPreview({});
    // Taken over by the browser, say for a scroll: nothing was meant by it.
    if (!current || event.type === 'pointercancel') return;

    const point = toWorld(camera, screenPoint(event));
    if (current.kind === 'erase') {
      if (current.ids.size > 0) edit(() => doc.deleteShapes([...current.ids]));
    } else if (isChange(current)) {
      if (!current.begun) return;
      edit(() => doc.updateShapes(changesAt(current, point, event.shiftKey, true).updates));
    } else if (current.kind === 'marquee') {
      const box = normalizeRect(current.from.x, current.from.y, point.x, point.y);
      if (box.width > 0 || box.height > 0) {
        setSelected(new Set(hitTestMarquee(shapes, index, box).map(({ id }) => id)));
      }
    } else if (current.kind === 'draw') {
      if (tool === 'text') {
        typeAt(point);
        if (!locked) setTool('select');
        return;
      }
      const shape = drawnShape(tool, current.id, current.path, style, shapes, camera.zoom);
      if (!shape) return;
      edit(() => doc.addShape(shape));
      // A note is for writing on, so it opens ready to be.
      if (tool === 'note' && holdsWords(shape)) changeTyping(shape);
      if (locked || !LOCKABLE.has(tool)) return;
      setTool('select');
      setSelected(new Set([shape.id]));
    }
  };

  const onDoubleClick = (event: { clientX: number; clientY: number }) => {
    if (tool !== 'select' || typingRef.current) return;
    const point = toWorld(camera, screenPoint(event));
    const hit = hitAt(point, false);
    if (!hit) typeAt(point);
    else if (holdsWords(hit)) changeTyping(hit);
  };

  // --- the wheel -----------------------------------------------------------
  // Added by hand: React listens for it passively, which cannot hold the page.
  useEffect(() => {
    const element = surface.current;
    if (!element || !active) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      // Firefox may count in lines rather than pixels.
      const unit = event.deltaMode === 1 ? 16 : 1;
      if (event.ctrlKey || event.metaKey) {
        const rect = element.getBoundingClientRect();
        const anchor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
        setCamera((view) => zoomAt(view, anchor, Math.exp(-event.deltaY * unit * ZOOM_PER_PIXEL)));
        return;
      }
      setCamera((view) => ({
        ...view,
        x: view.x + (event.deltaX * unit) / view.zoom,
        y: view.y + (event.deltaY * unit) / view.zoom,
      }));
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [active]);

  // --- actions -------------------------------------------------------------
  const pickTool = (next: Tool) => {
    // A picture is chosen rather than drawn, so its tool is never in hand.
    if (next === 'image') {
      picture.current?.click();
      return;
    }
    setTool(next);
    setHover({});
    if (next !== 'select') setSelected(new Set());
  };

  const addPicture = async (file: File) => {
    const middle = toWorld(camera, { x: size.width / 2, y: size.height / 2 });
    try {
      const shape = await images.place(file, middle);
      edit(() => doc.addShape(shape));
      setTool('select');
      setSelected(new Set([shape.id]));
    } catch {
      setNotice('That picture couldn’t be opened here.');
    }
  };

  // What the style panel speaks for: the words being typed, the selection, or
  // else what the tool in hand would make.
  const styled = typing ? [typing] : shown.filter(({ id }) => selected.has(id));
  const toolKind = kindOf(tool);
  const kinds = styled.length > 0 ? styled.map(({ kind }) => kind) : toolKind ? [toolKind] : [];
  const notes = kinds.length > 0 && kinds.every((kind) => kind === 'note');
  const boxes = styled.filter(isTextContainer);
  const allBoxes = styled.length > 0 && boxes.length === styled.length;
  const panelStyle = styled[0] ? styleOf(styled[0], style) : notes ? noteStyle(style) : style;
  const outline = allBoxes ? boxOutlineOf(boxes[0]!) : null;
  const geos = styled.length > 0 ? boxes.map(boxOutlineOf) : tool === 'geo' ? [style.geo] : [];

  const changeStyle = (patch: Partial<BoardStyle>, going = false) => {
    // Remembered, so the next shape is drawn with it: a note's paper and
    // lettering for the next note, and not for everything else.
    const { fillColor, fontSize, textAlign, ...shared } = patch;
    setStyle((was) => ({
      ...was,
      ...(notes
        ? {
            ...shared,
            noteColor: fillColor ?? was.noteColor,
            noteFontSize: fontSize ?? was.noteFontSize,
            noteTextAlign: textAlign ?? was.noteTextAlign,
          }
        : patch),
    }));
    if (selected.size === 0) return;
    if (!choosing.current) doc.breakUndoGroup();
    choosing.current = going;
    doc.batch(() => {
      doc.updateShapes([...selected].map((id) => ({ id, patch: patch as Partial<Shape> })));
      const board = doc.getShapes();
      const after: ShapeUpdate[] = [];
      for (const shape of board) {
        if (!selected.has(shape.id)) continue;
        // Bigger letters can need a bigger box.
        if ((fontSize || patch.fontFamily) && isTextContainer(shape)) {
          const { x, y, width, height } = fitShapeToText(shape);
          after.push({ id: shape.id, patch: { x, y, width, height } });
        }
        if (patch.arrowType && isArrow(shape)) {
          // Its bends were the old route, not something anyone placed.
          const ends = [shape.points[0]!, shape.points[shape.points.length - 1]!];
          const was = shapes.find(({ id }) => id === shape.id);
          const rerouted = was && isArrow(was) && was.arrowType === 'elbow';
          const { x, y, points } = settled(
            { ...shape, points: rerouted ? ends : shape.points, routeFixed: false },
            board,
          );
          after.push({ id: shape.id, patch: { x, y, points, routeFixed: false } });
        }
      }
      if (after.length > 0) doc.updateShapes(followed(board, after));
      settle(selected);
    });
    if (!going) doc.breakUndoGroup();
  };

  /** Arrows attached to these shapes, put back on their edges. */
  const settle = (ids: ReadonlySet<string>) => {
    const board = doc.getShapes();
    if (arrowsAffectedBy(board, ids).length === 0) return;
    doc.updateShapes(moveUpdates(board, ids, 0, 0));
  };

  const reshape = (next: BoxOutline) => {
    if (isGeoKind(next)) setStyle((was) => ({ ...was, geo: next }));
    edit(() =>
      doc.batch(() => {
        for (const box of boxes) {
          doc.replaceShape(fitShapeToText(reshapeBox(box, next, style.edges)));
        }
        // Arrows held to the old outline are moved onto the new one.
        const board = doc.getShapes();
        for (const shape of board) {
          const landed = isArrow(shape) && withEndsOnOutline(shape, selected, byId(board));
          if (!landed) continue;
          const { startBinding, endBinding } = landed;
          doc.updateShape(shape.id, { startBinding, endBinding });
        }
        settle(selected);
      }),
    );
  };

  const arrange = (id: string, to: Arrange) =>
    edit(() => {
      if (to === 'front') doc.bringToFront(id);
      else if (to === 'forward') doc.bringForward(id);
      else if (to === 'backward') doc.sendBackward(id);
      else doc.sendToBack(id);
    });

  const removeSelected = () => edit(() => doc.deleteShapes([...selected]));

  /** Zoom about the middle of the board, for a button rather than a pointer. */
  const zoomBy = (factor: number) =>
    setCamera((view) => zoomAt(view, { x: size.width / 2, y: size.height / 2 }, factor));

  const clear = () => {
    edit(() => doc.deleteShapes(shapes.map(({ id }) => id)));
    setCamera(HOME);
    setTool('freehand');
  };

  // Only while the board has the keyboard, so the page keeps its own keys.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (typingRef.current || gesture.current) return;
    const key = event.key.toLowerCase();
    if (event.ctrlKey || event.metaKey) {
      if (key === 'a') {
        event.preventDefault();
        setTool('select');
        setSelected(new Set(shapes.map(({ id }) => id)));
        return;
      }
      const redo = key === 'y' || (key === 'z' && event.shiftKey);
      if (!redo && key !== 'z') return;
      event.preventDefault();
      if (redo) doc.redo();
      else doc.undo();
      return;
    }
    if (event.altKey) return;
    if ((event.key === 'Delete' || event.key === 'Backspace') && selected.size > 0) {
      event.preventDefault();
      removeSelected();
      return;
    }
    if (event.key === 'Escape') {
      setSelected(new Set());
      setTool('select');
      return;
    }
    // On a button, the rest of the keys are the button's.
    const onBoard = event.target === root.current;
    if (event.key === 'Enter' && onBoard && only && holdsWords(only)) {
      event.preventDefault();
      changeTyping(only);
      return;
    }
    const nudge = NUDGE[event.key];
    if (nudge && selected.size > 0) {
      event.preventDefault();
      const step = event.shiftKey ? 10 : 1;
      doc.updateShapes(moveUpdates(shapes, selected, nudge[0] * step, nudge[1] * step));
      return;
    }
    if (key === 'q' && LOCKABLE.has(tool)) {
      setLocked(!locked);
      return;
    }
    const match = TOOLS.find((each) => each.key === key.toUpperCase() || each.digit === key);
    if (match) pickTool(match.id);
  };

  const waiting = touch && !active;
  const narrow = size.width < NARROW;
  // Finger-sized on a touch screen. The zoom folds away where it would reach
  // the toolbar, which is centred between it and the board's name.
  const [dockWidth, viewWidth] = touch ? [530, 300] : [426, 250];
  const folded = (size.width - dockWidth) / 2 < viewWidth + 24;
  const toolbar: ToolbarProps = {
    tool,
    onTool: pickTool,
    geo: style.geo,
    onGeo: (geo) => {
      setStyle((was) => ({ ...was, geo }));
      pickTool('geo');
    },
    locked,
    onLock: () => setLocked(!locked),
    onClear: shapes.length > 0 ? clear : undefined,
  };
  const view: ViewProps = {
    zoom: camera.zoom,
    onZoom: zoomBy,
    onResetZoom: () => zoomBy(1 / camera.zoom),
    onFit: showDrawing,
    canUndo: doc.canUndo(),
    canRedo: doc.canRedo(),
    onUndo: () => doc.undo(),
    onRedo: () => doc.redo(),
  };
  const chosen = styled.length > 0 ? computeBoundingRect(styled) : null;
  const bars = narrow ? (familyOf(tool) ? 178 : 122) : touch ? 68 : 60;
  // Out of the way of what is being moved or reshaped.
  const halo = kinds.length > 0 && size.width > 0 && !preview.updates && !preview.marquee && (
    <Halo
      // A menu belongs to what it was opened for.
      key={styled.map(({ id }) => id).join() || tool}
      style={panelStyle}
      show={sectionsFor(kinds, {
        filled: panelStyle.fillColor !== null,
        worded: allBoxes && boxes.every((box) => shapeTextOf(box) !== ''),
        cornerless: geos.length > 0 && geos.every((geo) => isGeoKind(geo) && !geoHasCorners(geo)),
      })}
      anchor={
        chosen && {
          x: (chosen.x - camera.x) * camera.zoom,
          y: (chosen.y - camera.y) * camera.zoom,
          width: chosen.width * camera.zoom,
          height: chosen.height * camera.zoom,
        }
      }
      board={size}
      room={{ top: touch ? 56 : 12, bottom: bars }}
      pin={pin}
      onPin={setPin}
      touch={touch}
      outline={outline}
      onStyle={changeStyle}
      onOutline={reshape}
      onArrange={only ? (to) => arrange(only.id, to) : undefined}
    />
  );
  const empty = shapes.length === 0 && !preview.draft && !typing;

  return (
    <div
      ref={root}
      role="group"
      aria-label="Whiteboard"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      // A mouse that has left is on its way somewhere: the wheel is the page's
      // again. A finger leaves every time it lifts, which means nothing.
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse' && !gesture.current) setActive(false);
      }}
      data-board=""
      style={GREYS}
      className="absolute inset-0 outline-none select-none"
    >
      <div
        ref={surface}
        data-board-surface=""
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDoubleClick}
        className="absolute inset-0"
        style={{
          cursor: hover.cursor ?? CURSOR[tool],
          touchAction: active ? 'none' : 'pan-y',
        }}
      >
        <canvas ref={sceneCanvas} className="absolute inset-0" />
        <canvas ref={draftCanvas} className="pointer-events-none absolute inset-0" />
        <canvas ref={selectionCanvas} className="pointer-events-none absolute inset-0" />
      </div>

      {typing && (
        <BoardText
          key={typing.id}
          shape={typing}
          camera={camera}
          onChange={(words) => changeTyping(withWords(typing, words))}
          onDone={finishTyping}
        />
      )}

      {empty && !waiting && (
        <p className="pointer-events-none absolute inset-x-0 top-[38%] px-6 text-center text-lg text-[#9f9fa9]">
          Draw something
        </p>
      )}
      {lost && (
        <button
          type="button"
          onClick={showDrawing}
          className={cn(
            SHEET,
            'absolute top-3 left-1/2 -translate-x-1/2 cursor-pointer px-3 py-1.5 text-xs font-medium hover:bg-neutral-700',
          )}
        >
          Back to your drawing
        </button>
      )}

      {notice && (
        <p
          role="status"
          className={cn(SHEET, 'absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1.5 text-xs')}
        >
          {notice}
        </p>
      )}
      <input
        ref={picture}
        type="file"
        accept="image/*"
        aria-label="Add a picture"
        tabIndex={-1}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          // So the same file can be picked again.
          event.target.value = '';
          if (file) void addPicture(file);
        }}
      />

      {waiting ? (
        <TapToDraw
          onTap={() => {
            setActive(true);
            onWake();
          }}
        />
      ) : (
        <>
          {touch && (
            <button
              type="button"
              onClick={() => setActive(false)}
              className={cn(SHEET, 'absolute top-3 right-3 px-3 py-1.5 text-xs font-medium')}
            >
              Done
            </button>
          )}
          {halo}
          {size.width === 0 ? null : narrow ? (
            <>
              <div className="pointer-events-none absolute inset-x-2 bottom-2 z-20 flex">
                <NarrowBars
                  width={size.width - 16}
                  toolbar={toolbar}
                  view={view}
                  onDelete={selected.size > 0 ? removeSelected : undefined}
                />
              </div>
            </>
          ) : (
            <div
              className="pointer-events-none absolute inset-0"
              style={{ '--button': touch ? '2.25rem' : '1.75rem' } as CSSProperties}
            >
              <div className="absolute inset-x-0 bottom-2 z-20 flex justify-center">
                <Toolbar {...toolbar} />
              </div>
              <div className="pointer-events-auto absolute bottom-2 left-4 z-20">
                {folded ? <FoldedViewBar {...view} /> : <ViewBar {...view} />}
              </div>
              {!folded && <CornerMark />}
            </div>
          )}
        </>
      )}
    </div>
  );
}
