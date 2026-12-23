import type { ArrowShape, LineShape, Shape } from '../shapes/shape.js';
import { clearCanvas } from '../utils/canvas.js';
import { shapeBox } from '../shapes/bounds.js';
import { rectCentre, shapeAngle } from '../shapes/rotation.js';
import { rotateHandlePosition, SELECTION_PAD } from '../shapes/rotate-handle.js';
import {
  handleRadiusAt,
  hasPointHandles,
  visibleShapeHandles,
  HANDLE_HIT_RADIUS,
  type ShapeHandle,
} from '../shapes/handles.js';
import {
  arrowheadMarks,
  createRoughGenerator,
  generateIndicatorDrawable,
  generateOutlineDrawable,
  traceArrowheadMark,
  traceDrawable,
} from '../utils/rough.js';
import type { Point, Rect } from '../math.js';

/**
 * One line of evidence for a snap that is currently holding.
 *
 * `points` is a run of points that ended up sharing a coordinate: a line is
 * drawn through them with a cross on each, so it is visible both which edge
 * lined up and what it lined up with. `gap` is one measured span between two
 * shapes, drawn as a bar with end caps — even spacing is shown by drawing
 * every span that came out equal.
 */
export type SnapGuide =
  | { readonly kind: 'points'; readonly points: readonly Point[] }
  | {
      readonly kind: 'gap';
      readonly direction: 'horizontal' | 'vertical';
      readonly from: Point;
      readonly to: Point;
    };

/**
 * Where the end of an arrow being drawn or dragged would attach if it were let
 * go now: the shape, and the spot on its outline.
 */
export interface BindingHint {
  readonly shapeId: string;
  readonly point: Point;
}

export interface InteractiveSceneOptions {
  readonly width: number;
  readonly height: number;
  readonly shapes: readonly Shape[];
  readonly selectedIds: readonly string[];
  readonly marquee: Rect | null;
  readonly camera?: {
    readonly x: number;
    readonly y: number;
    readonly zoom: number;
  };

  readonly search?: {
    /** Every match currently on screen. */
    readonly rects: readonly Rect[];
    /** The match being navigated to; may be several rects if it wraps a line. */
    readonly focusedRects: readonly Rect[];
  };

  /** Alignment evidence for the gesture in progress; empty when nothing snaps. */
  readonly snapGuides?: readonly SnapGuide[];

  /**
   * The handle under the pointer, by id. Only the handles that make a new
   * point care: they stay hidden until they are found, so this is what reveals
   * one.
   */
  readonly hoveredHandleId?: string | null;

  /**
   * Shapes that are locked. A selected one is outlined dashed and offered no
   * handles: it can be picked out to be unlocked, and nothing more.
   */
  readonly lockedIds?: ReadonlySet<string>;

  /**
   * The locked shapes a click has just found, outlined in grey while the
   * padlock that unlocks them is up.
   */
  readonly lockHighlightIds?: readonly string[];

  /** The shape an arrow end being dragged would attach to, outlined, and where. */
  readonly bindingHint?: BindingHint | null;

  /** Which theme the board is in, for the colours that differ between the two. */
  readonly darkMode?: boolean;

  /**
   * The resize handles' size, in screen pixels. Larger on a phone, where they
   * are pressed with a finger; 8 everywhere else.
   */
  readonly handleSize?: number;

  /** The selection outline and handle colour; the engine's blue if left out. */
  readonly selectionColor?: string;
}

const HANDLE_SIZE = 8; // screen pixels
/** The stem from the selection box up toward the turning handle, in screen pixels. */
const ROTATE_STEM = 12;
/**
 * Exported because chrome drawn in the DOM rather than on the canvas has to
 * match it — the frame rename box rings itself in this, and a second copy of
 * the value would drift the moment either was tuned.
 */
export const SELECTION_COLOR = '#4d84fd';
const HANDLE_FILL = '#ffffff';

const SEARCH_MATCH_FILL = 'rgba(255, 226, 0, 0.4)';
const SEARCH_FOCUS_FILL = 'rgba(255, 124, 0, 0.45)';

/**
 * Deliberately not the selection colour: a guide says something different from
 * an outline — it is transient, it belongs to the gesture rather than to any
 * shape, and it has to be told apart from the selection it is drawn across.
 */
const SNAP_COLOR = '#f03e3e';
/** Arms of the cross marking each aligned point, in screen pixels. */
const SNAP_CROSS_SIZE = 3;
/** Half-length of the bars capping a measured gap, in screen pixels. */
const SNAP_CAP_SIZE = 4;

/** Tint filling the disc under a handle the pointer has found. */
const HANDLE_HOVER_FILL = 'rgba(99, 102, 241, 0.16)';

/**
 * Grey rather than the selection's colour: a locked shape someone has
 * clicked is found, not picked, and the outline should not read as a
 * selection that can be dragged.
 */
const LOCK_HIGHLIGHT_COLOR = '#a3a3a3';
/** Dashes for a locked shape's outline, in screen pixels. */
const LOCK_DASH = [4, 3] as const;

/**
 * The outline that says an arrow end will attach here: a light blue, deepened
 * on a dark board so it does not glare there — to the editor's dark focus
 * blue, which still stands out from the board at about 5:1. Not the
 * selection's colour: the shape is being offered, not picked.
 */
const BINDING_HINT_COLOR = 'rgb(106, 189, 252)';
const BINDING_HINT_COLOR_DARK = '#228be6';
/** The outline's weight follows the shape's own stroke, within these, in screen pixels. */
const BINDING_HINT_MIN_WIDTH = 1.75;
const BINDING_HINT_MAX_WIDTH = 4;
/** The dot on the spot the end will attach at, in screen pixels. */
const BINDING_POINT_RADIUS = 4.5;
const BINDING_POINT_FILL = 'rgba(255, 255, 255, 0.9)';
const BINDING_POINT_RING = 'rgba(99, 102, 241, 0.6)';

/**
 * Geometry only, so no canvas is behind it. Kept for the life of the module
 * because a generator carries the cache that makes redrawing the same outline
 * on every frame of a drag cheap.
 */
const indicatorSource = { generator: createRoughGenerator() };

export function renderInteractiveScene(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  _canvas: HTMLCanvasElement | OffscreenCanvas,
  opts: InteractiveSceneOptions,
): void {
  const { width, height, shapes, selectedIds, marquee, camera, search, snapGuides } = opts;
  const hoveredHandleId = opts.hoveredHandleId ?? null;
  const lockedIds = opts.lockedIds;
  const lockHighlightIds = opts.lockHighlightIds ?? [];

  clearCanvas(ctx, width, height);

  ctx.save();
  if (camera) {
    ctx.translate(-camera.x * camera.zoom, -camera.y * camera.zoom);
    ctx.scale(camera.zoom, camera.zoom);
  }

  const zoom = camera?.zoom ?? 1;

  // --- Search highlights — beneath the selection UI, so a selected shape's
  // outline and handles stay readable over a highlighted match ---
  if (search && (search.rects.length > 0 || search.focusedRects.length > 0)) {
    ctx.fillStyle = SEARCH_MATCH_FILL;
    for (const rect of search.rects) {
      ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
    }
    ctx.fillStyle = SEARCH_FOCUS_FILL;
    for (const rect of search.focusedRects) {
      ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
    }
  }

  // --- Locked shapes a click found — beneath the selection, which is never
  // one of them at the same time ---
  if (lockHighlightIds.length > 0) {
    ctx.strokeStyle = LOCK_HIGHLIGHT_COLOR;
    ctx.lineWidth = 1.5 / zoom;
    ctx.setLineDash(LOCK_DASH.map((n) => n / zoom));
    const highlighted = new Set(lockHighlightIds);
    for (const shape of shapes) {
      if (highlighted.has(shape.id)) strokeSelectionOutline(ctx, shape, zoom);
    }
    ctx.setLineDash([]);
  }

  // --- Where an arrow end would attach — beneath the selection, since the
  // shape is offered rather than picked, and an arrow drawn over it stays
  // readable ---
  if (opts.bindingHint) {
    const { shapeId, point } = opts.bindingHint;
    const target = shapes.find((shape) => shape.id === shapeId);
    if (target) drawBindingHint(ctx, target, point, zoom, opts.darkMode ?? false);
  }

  // --- Selection outlines ---
  if (selectedIds.length > 0) {
    ctx.strokeStyle = opts.selectionColor ?? SELECTION_COLOR;
    ctx.lineWidth = 1.5 / zoom;
    ctx.setLineDash([]);
    ctx.fillStyle = HANDLE_FILL;

    const selectedShapes = shapes.filter((s) => selectedIds.includes(s.id));

    for (const shape of selectedShapes) {
      const locked = lockedIds?.has(shape.id) ?? false;
      ctx.setLineDash(locked ? LOCK_DASH.map((n) => n / zoom) : []);
      strokeSelectionOutline(ctx, shape, zoom);
    }
    ctx.setLineDash([]);

    // --- Handles — only when exactly one shape is selected, and it is not
    // locked: a locked shape has nothing a handle could change. Nor a topic,
    // which its words size and its map places, nor a branch point, which is
    // only ever moved ---
    if (
      selectedShapes.length === 1 &&
      !lockedIds?.has(selectedShapes[0]!.id) &&
      selectedShapes[0]!.kind !== 'topic' &&
      selectedShapes[0]!.kind !== 'junction'
    ) {
      const only = selectedShapes[0]!;
      const pointHandles = visibleShapeHandles(only, zoom);
      if (pointHandles) {
        drawPointHandles(ctx, pointHandles, zoom, hoveredHandleId);
      } else {
        const b = shapeBox(only);
        const pad = SELECTION_PAD / zoom;
        const outerBounds: Rect = {
          x: b.x - pad,
          y: b.y - pad,
          width: b.width + pad * 2,
          height: b.height + pad * 2,
        };
        const size = opts.handleSize ?? HANDLE_SIZE;
        withShapeTurn(ctx, only, () => drawHandles(ctx, outerBounds, zoom, size));
        const rotateAt = rotateHandlePosition(only, zoom);
        if (rotateAt) drawRotateHandle(ctx, only, rotateAt, outerBounds, zoom, size);
      }
    }
  }

  // --- Snap guides — over the selection, since they explain where it is about
  // to land and a guide hidden under an outline explains nothing ---
  if (snapGuides && snapGuides.length > 0) {
    ctx.strokeStyle = SNAP_COLOR;
    ctx.lineWidth = 1 / zoom;
    ctx.setLineDash([]);
    for (const guide of snapGuides) {
      if (guide.kind === 'points') {
        drawPointsGuide(ctx, guide.points, zoom);
      } else {
        drawGapGuide(ctx, guide.from, guide.to, guide.direction, zoom);
      }
    }
  }

  ctx.restore();

  // --- Marquee — drawn in screen space, no camera transform ---
  if (marquee) {
    ctx.save();
    if (camera) {
      ctx.translate(-camera.x * camera.zoom, -camera.y * camera.zoom);
      ctx.scale(camera.zoom, camera.zoom);
    }

    ctx.fillStyle = 'rgba(99, 102, 241, 0.08)';
    ctx.strokeStyle = opts.selectionColor ?? SELECTION_COLOR;
    ctx.lineWidth = 1 / zoom;
    ctx.setLineDash([4 / zoom, 4 / zoom]);

    ctx.fillRect(marquee.x, marquee.y, marquee.width, marquee.height);
    ctx.strokeRect(marquee.x, marquee.y, marquee.width, marquee.height);

    ctx.setLineDash([]);
    ctx.restore();
  }
}

/**
 * A shape's outline as the selection draws it.
 *
 * A box is the right outline for a shape that fills one. A line or an arrow
 * does not: most of the box it spans is empty, so a box around it marks out
 * mostly board, hides which of two crossing lines is selected, and offers to
 * resize something that is edited end by end instead. Those are outlined
 * along themselves.
 */
function strokeSelectionOutline(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  shape: Shape,
  zoom: number,
): void {
  if (hasPointHandles(shape)) {
    strokeShapeIndicator(ctx, shape);
    return;
  }
  const b = shapeBox(shape);
  const pad = SELECTION_PAD / zoom;
  withShapeTurn(ctx, shape, () =>
    ctx.strokeRect(b.x - pad, b.y - pad, b.width + pad * 2, b.height + pad * 2),
  );
}

/** Runs `draw` on a board turned as `shape` is turned, so its box is drawn upright in it. */
function withShapeTurn(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  shape: Shape,
  draw: () => void,
): void {
  const angle = shapeAngle(shape);
  if (angle === 0) {
    draw();
    return;
  }
  const centre = rectCentre(shapeBox(shape));
  ctx.save();
  ctx.translate(centre.x, centre.y);
  ctx.rotate(angle);
  ctx.translate(-centre.x, -centre.y);
  draw();
  ctx.restore();
}

/**
 * The dot that turns a shape, on a short stem up from the middle of the
 * selection's top edge. Round like a point handle rather than square like a
 * resize one: it is not a corner of anything.
 */
function drawRotateHandle(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  shape: Shape,
  at: Point,
  outerBounds: Rect,
  zoom: number,
  size: number,
): void {
  withShapeTurn(ctx, shape, () => {
    const cx = outerBounds.x + outerBounds.width / 2;
    ctx.beginPath();
    ctx.moveTo(cx, outerBounds.y);
    ctx.lineTo(cx, outerBounds.y - ROTATE_STEM / zoom);
    ctx.stroke();
  });
  ctx.beginPath();
  ctx.arc(at.x, at.y, (size / 2 + 1) / zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

/**
 * A shape outlined along itself, in the hint's blue, with a dot on the spot an
 * arrow end will attach at.
 *
 * The outline is the shape's own — its rounded corners, its ellipse — traced
 * cleanly; a kind with no outline of its own is outlined by its box.
 */
function drawBindingHint(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  shape: Shape,
  point: Point,
  zoom: number,
  darkMode: boolean,
): void {
  ctx.save();
  ctx.setLineDash([]);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = darkMode ? BINDING_HINT_COLOR_DARK : BINDING_HINT_COLOR;
  const weight = Math.min(
    BINDING_HINT_MAX_WIDTH,
    Math.max(BINDING_HINT_MIN_WIDTH, shape.strokeWidth),
  );
  ctx.lineWidth = weight / zoom;
  // Traced upright and stroked on the turned board, so it lies on the shape.
  withShapeTurn(ctx, shape, () => {
    ctx.beginPath();
    const outline = generateOutlineDrawable(indicatorSource, shape);
    if (outline) {
      traceDrawable(ctx, outline);
    } else {
      const b = shapeBox(shape);
      ctx.rect(b.x, b.y, b.width, b.height);
    }
    ctx.stroke();
  });

  ctx.beginPath();
  ctx.arc(point.x, point.y, BINDING_POINT_RADIUS / zoom, 0, Math.PI * 2);
  ctx.fillStyle = BINDING_POINT_FILL;
  ctx.fill();
  ctx.strokeStyle = BINDING_POINT_RING;
  ctx.lineWidth = 1 / zoom;
  ctx.stroke();
  ctx.restore();
}

/**
 * A run of points that share a coordinate: one line spanning the outermost two,
 * and a cross on each so a point that happens to fall mid-line still shows.
 */
function drawPointsGuide(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  points: readonly Point[],
  zoom: number,
): void {
  if (points.length === 0) return;

  const first = points[0]!;
  const last = points[points.length - 1]!;
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  ctx.lineTo(last.x, last.y);
  ctx.stroke();

  const arm = SNAP_CROSS_SIZE / zoom;
  ctx.beginPath();
  for (const point of points) {
    ctx.moveTo(point.x - arm, point.y - arm);
    ctx.lineTo(point.x + arm, point.y + arm);
    ctx.moveTo(point.x + arm, point.y - arm);
    ctx.lineTo(point.x - arm, point.y + arm);
  }
  ctx.stroke();
}

/** One measured span, capped at both ends so its extent is unambiguous. */
function drawGapGuide(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  from: Point,
  to: Point,
  direction: 'horizontal' | 'vertical',
  zoom: number,
): void {
  const cap = SNAP_CAP_SIZE / zoom;

  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);

  // The caps run across the span, so a horizontal gap is capped by vertical
  // strokes and the other way round.
  if (direction === 'horizontal') {
    ctx.moveTo(from.x, from.y - cap);
    ctx.lineTo(from.x, from.y + cap);
    ctx.moveTo(to.x, to.y - cap);
    ctx.lineTo(to.x, to.y + cap);
  } else {
    ctx.moveTo(from.x - cap, from.y);
    ctx.lineTo(from.x + cap, from.y);
    ctx.moveTo(to.x - cap, to.y);
    ctx.lineTo(to.x + cap, to.y);
  }
  ctx.stroke();
}

/**
 * A line or arrow outlined along itself, arrowheads included.
 *
 * Leaves the stroke settings the caller set in place, so the outline is the
 * same weight and colour as the boxes drawn around everything else.
 */
function strokeShapeIndicator(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  shape: LineShape | ArrowShape,
): void {
  ctx.beginPath();
  traceDrawable(ctx, generateIndicatorDrawable(indicatorSource, shape));
  if (shape.kind === 'arrow') {
    for (const mark of arrowheadMarks(shape)) traceArrowheadMark(ctx, mark);
  }
  ctx.stroke();
}

/**
 * The points of a line or arrow, as discs to drag.
 *
 * Round rather than square, and the difference carries meaning: a square
 * handle resizes the box a shape sits in, a round one moves a single point of
 * it. The ones that would make a new point stay hidden until the pointer finds
 * them, so a two-point arrow reads as two ends rather than three.
 */
function drawPointHandles(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  handles: readonly ShapeHandle[],
  zoom: number,
  hoveredHandleId: string | null,
): void {
  const radius = handleRadiusAt(zoom);
  const hoverRadius = HANDLE_HIT_RADIUS / zoom;

  for (const handle of handles) {
    const hovered = handle.id === hoveredHandleId;
    if (handle.type === 'create' && !hovered) continue;

    if (hovered) {
      ctx.fillStyle = HANDLE_HOVER_FILL;
      ctx.beginPath();
      ctx.arc(handle.x, handle.y, hoverRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = HANDLE_FILL;
    ctx.beginPath();
    ctx.arc(handle.x, handle.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawHandles(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  bounds: Rect,
  zoom: number,
  size: number,
): void {
  const s = size / zoom; // Handle size in world coords
  const half = s / 2;

  const right = bounds.x + bounds.width;
  const bottom = bounds.y + bounds.height;

  // The corners only. A side is resized by taking hold of it anywhere along
  // its length, so a square in its middle would mark nothing the side does
  // not already offer, and four fewer squares leave the shape easier to read.
  const positions: Array<[number, number]> = [
    [bounds.x, bounds.y], // top-left
    [right, bounds.y], // top-right
    [right, bottom], // bottom-right
    [bounds.x, bottom], // bottom-left
  ];

  for (const [x, y] of positions) {
    ctx.fillRect(x - half, y - half, s, s);
    ctx.strokeRect(x - half, y - half, s, s);
  }
}
