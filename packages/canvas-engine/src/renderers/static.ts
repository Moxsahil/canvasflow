import type { Rect } from '../math.js';
import { shapeBounds } from '../shapes/bounds.js';
import { isFrame, type FrameShape, type Shape } from '../shapes/shape.js';
import { clearCanvas } from '../utils/canvas.js';
import { createRoughCanvas } from '../utils/rough.js';
import { frameChain } from '../frames/membership.js';
import { visibleShapes } from '../shapes/visibility.js';
import { clipToFrame, drawFrameLabel } from './draw-frame.js';
import { drawSceneShape, type SceneShapeContext } from './draw-shape.js';
import { drawMindMapBranches, drawMindMapFoldBadges } from './draw-topic.js';

export interface StaticSceneOptions extends SceneShapeContext {
  readonly width: number;
  readonly height: number;
  readonly shapes: readonly Shape[];
  /** Shapes the eraser has marked but not yet deleted; drawn faded. */
  readonly pendingErasureIds?: ReadonlySet<string>;
  /**
   * Frames whose name is open for editing.
   *
   * Two things follow from it. The painted label is left out, because the
   * editor puts a real input over it and the drawn name would otherwise show
   * through whatever is typed. And the frame's border is drawn in the
   * selection colour, so it is obvious which frame the open field belongs to.
   */
  readonly editingFrameIds?: ReadonlySet<string>;
  /**
   * Shapes drawn otherwise than as they are stored, for a moment: faded and
   * moved, as a shape coming onto a slide that is being presented. At no
   * opacity a shape isn't drawn at all.
   */
  readonly shapeOverrides?: ReadonlyMap<string, ShapeOverride>;
  /** The arrow or shape whose words are open in the text overlay — see SceneShapeContext. */
  readonly editingLabelId?: string;
  /** The topic whose words are open in the text overlay — see SceneShapeContext. */
  readonly editingTopicId?: string;
  /** The note whose words are open in the text overlay — see SceneShapeContext. */
  readonly editingNoteId?: string;
  /** The table cell whose words are open for typing — see SceneShapeContext. */
  readonly editingCell?: { readonly tableId: string; readonly cell: string };
  readonly camera?: {
    readonly x: number;
    readonly y: number;
    readonly zoom: number;
  };
  /**
   * Painted over the full canvas before any shape. The live editor leaves this
   * unset and lets the container's CSS paint the board colour, but an export
   * has no container — the pixels are the whole artifact, so the renderer has
   * to lay the background down itself (or not, for a transparent image).
   */
  readonly backgroundColor?: string | null;
  /**
   * Paint only what is on screen, give or take a margin. For the live board,
   * where most of a large drawing is out of sight and painting it all again
   * for every step of a pan is what makes the pan stutter. An export paints
   * everything it was asked to.
   */
  readonly cull?: boolean;
  /**
   * Repaint only this part of the canvas, in screen pixels, leaving the rest
   * as it is: the strip a pan has just brought into view, the rest having
   * been moved across already. Cleared, clipped to and culled to, grown to
   * whole device pixels.
   */
  readonly region?: Rect;
}

/**
 * How far past the screen's edge a shape still counts as on it, in screen
 * pixels: enough for what is drawn outside a shape's bounds — a thick
 * stroke's edge, an arrowhead, a frame's name over its top, a note's shadow.
 */
const CULL_MARGIN_PX = 120;

/**
 * Bounds worked out already, by shape. A shape is never changed in place —
 * an edit makes a new one — so a pan or zoom over a still board measures
 * nothing again.
 */
const boundsByShape = new WeakMap<Shape, Rect>();

function cachedBounds(shape: Shape): Rect {
  let bounds = boundsByShape.get(shape);
  if (!bounds) {
    bounds = shapeBounds(shape);
    boundsByShape.set(shape, bounds);
  }
  return bounds;
}

/** Whether a shape's bounds reach into the board area being painted. */
function inView(shape: Shape, view: Rect): boolean {
  const b = cachedBounds(shape);
  // A shape whose bounds are not numbers is painted, as it always was,
  // rather than vanishing on a guess.
  if (![b.x, b.y, b.width, b.height].every(Number.isFinite)) return true;
  return (
    b.x <= view.x + view.width &&
    b.x + b.width >= view.x &&
    b.y <= view.y + view.height &&
    b.y + b.height >= view.y
  );
}

/** A rectangle in screen pixels as the whole device pixels it touches. */
function wholePixels(rect: Rect, scaleX: number, scaleY: number): Rect {
  const x = Math.floor(rect.x * scaleX);
  const y = Math.floor(rect.y * scaleY);
  return {
    x,
    y,
    width: Math.ceil((rect.x + rect.width) * scaleX) - x,
    height: Math.ceil((rect.y + rect.height) * scaleY) - y,
  };
}

/**
 * Paint all finished shapes to the static canvas.
 *
 * Per-shape painting lives in drawSceneShape, shared with the new-element
 * renderer, so exhaustiveness over shape kinds is checked in one place.
 */
/** How one shape is drawn for the moment: its opacity scaled, and moved, in board units. */
export interface ShapeOverride {
  readonly opacity: number;
  readonly dx: number;
  readonly dy: number;
}

export function renderStaticScene(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  canvas: HTMLCanvasElement | OffscreenCanvas,
  opts: StaticSceneOptions,
): void {
  const {
    width,
    height,
    camera,
    pendingErasureIds,
    editingFrameIds,
    editingLabelId,
    editingTopicId,
    editingNoteId,
    editingCell,
    backgroundColor,
    images,
    darkMode,
    bareFrames,
    shapeOverrides,
  } = opts;

  // Hidden shapes are never painted, whoever is asking: the live board and
  // every export draw through here.
  const shapes = visibleShapes(opts.shapes);

  const region = opts.region;
  ctx.save();
  if (region) {
    // On whole device pixels. An edge part-way through a pixel would clear
    // and paint only part of it, leaving a faint line there — and a pan moves
    // that line along with the picture and adds another at its next step.
    const toDevice = ctx.getTransform();
    const device = wholePixels(region, toDevice.a, toDevice.d);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(device.x, device.y, device.width, device.height);
    ctx.beginPath();
    ctx.rect(device.x, device.y, device.width, device.height);
    ctx.clip();
    ctx.setTransform(toDevice);
  } else {
    clearCanvas(ctx, width, height);
  }

  // Before the camera transform, so it covers the canvas rather than a
  // camera-sized rectangle somewhere in world space. The clip keeps it to the
  // region, if there is one.
  if (backgroundColor) {
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.save();

  if (camera) {
    ctx.translate(-camera.x * camera.zoom, -camera.y * camera.zoom);
    ctx.scale(camera.zoom, camera.zoom);
  }

  const rc = createRoughCanvas(canvas);
  // A frame's border and label are sized in screen pixels, so both passes
  // below need the scale they are being drawn at.
  const zoom = camera?.zoom ?? 1;

  const frames = new Map<string, FrameShape>();
  for (const shape of shapes) {
    if (isFrame(shape)) frames.set(shape.id, shape);
  }

  // The part of the board being painted, in board units, widened by the
  // margin: the screen, or just the region asked for.
  const margin = CULL_MARGIN_PX / zoom;
  const painted = region ?? { x: 0, y: 0, width, height };
  const view: Rect | null =
    (opts.cull || region) && camera
      ? {
          x: camera.x + painted.x / zoom - margin,
          y: camera.y + painted.y / zoom - margin,
          width: painted.width / zoom + margin * 2,
          height: painted.height / zoom + margin * 2,
        }
      : null;

  drawMindMapBranches(ctx, shapes, darkMode ?? false);

  for (const shape of shapes) {
    const override = shapeOverrides?.get(shape.id);
    if (override && override.opacity <= 0) continue;
    if (view && !inView(shape, view)) continue;
    // A member is cropped at its frame's edge — the thing that makes a frame a
    // frame rather than a drawn rectangle. Clipping per shape rather than
    // grouping members under one clip keeps the document's z-order the only
    // thing deciding what covers what.
    //
    // The whole chain, not just the immediate frame: successive clips
    // intersect, so a shape in a nested frame is cropped by that frame and
    // again by everything holding it. Without this an inner frame hanging over
    // the edge of its parent would show its contents outside the parent.
    const chain = shape.frameId ? frameChain(shape, frames) : [];
    if (chain.length > 0) {
      ctx.save();
      for (const frame of chain) clipToFrame(ctx, frame);
    }

    if (override) {
      ctx.save();
      ctx.globalAlpha *= override.opacity;
      ctx.translate(override.dx, override.dy);
    }
    drawSceneShape(ctx, rc, shape, pendingErasureIds?.has(shape.id) ?? false, {
      images,
      darkMode,
      zoom,
      editingFrameIds,
      editingLabelId,
      editingTopicId,
      editingNoteId,
      editingCell,
      bareFrames,
    });
    if (override) ctx.restore();

    if (chain.length > 0) ctx.restore();
  }

  // Over the topics they sit beside. From the whole board, since what a
  // badge counts is what is folded away and so not drawn.
  drawMindMapFoldBadges(ctx, opts.shapes, darkMode ?? false);

  // Labels last: they sit above their frame's top edge, in space that belongs
  // to the board, so anything drawn near the top of a frame would otherwise
  // paint over the name of the frame holding it.
  for (const frame of frames.values()) {
    if (bareFrames || editingFrameIds?.has(frame.id)) continue;
    if (view && !inView(frame, view)) continue;
    drawFrameLabel(ctx, frame, zoom, darkMode ?? false);
  }

  ctx.restore();
  // The region's clip.
  ctx.restore();
}
