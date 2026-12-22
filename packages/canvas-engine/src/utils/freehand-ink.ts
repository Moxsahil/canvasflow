import { getStroke, type StrokeOptions } from 'perfect-freehand';
import type { FreehandShape } from '../shapes/shape.js';
import { strokeWidthOf } from '../shapes/shape.js';
import { strokeDashArray } from './rough.js';

type Vec = readonly [number, number];

/**
 * How much each sample is pulled towards the line so far, which takes the
 * tremor out of a hand. Kept light: pulled harder, the ink behind the pen is
 * drawn where the pen went and then moved off it as the next sample comes in,
 * which on quick turns reads as the tip reaching out and shrinking back, and
 * the finished letters lose their corners.
 */
const STREAMLINE = 0.2;
/** How much the outline is rounded off between samples. */
const SMOOTHING = 0.5;

/**
 * How far the pace of a tapered stroke moves its width: slow is full, quick is
 * thin. The ease bends it so the full width is reached early and held.
 */
const TAPERED_THINNING = 0.6;
const easeOutSine = (t: number) => Math.sin((t * Math.PI) / 2);
/**
 * The size, as a share of the stroke width, that makes a tapered stroke at an
 * even pace exactly the width chosen; slower is thicker, quicker thinner.
 */
const TAPERED_SIZE = 1 / (2 * easeOutSine(0.5));

/**
 * How much wider an even line's ink is laid than the width chosen. Every other
 * line on the board is drawn twice over, a hair apart, which makes it read
 * heavier than its width; the pencil's single clean line is laid this much
 * wider to weigh the same beside them, and as much as it did before it was
 * smoothed. A tapered line swells where the hand slows, and weighs about what
 * it did at its own width.
 */
const EVEN_INK_WEIGHT = 1.25;

/**
 * What a pencil stroke's ink is drawn with, by its width and pressure setting.
 *
 * A stroke still being drawn ends a little short of the pen, where the line so
 * far has reached, rather than reaching out to the pen itself: reached for,
 * that last stretch would be drawn and then moved with every sample. The
 * finished stroke ends where the pen came off.
 */
function inkOptions(shape: FreehandShape, complete: boolean): StrokeOptions {
  const width = strokeWidthOf(shape);
  return shape.simulatePressure
    ? {
        size: width * TAPERED_SIZE,
        thinning: TAPERED_THINNING,
        smoothing: SMOOTHING,
        streamline: STREAMLINE,
        easing: easeOutSine,
        simulatePressure: true,
        last: complete,
      }
    : {
        size: width * EVEN_INK_WEIGHT,
        thinning: 0,
        smoothing: SMOOTHING,
        streamline: STREAMLINE,
        simulatePressure: false,
        last: complete,
      };
}

interface CachedInk {
  readonly width: number;
  readonly tapered: boolean;
  readonly complete: boolean;
  readonly outline: Vec[];
}

/**
 * Outlines worked out already, by the points they were worked out from. A
 * stroke's points never change once drawn, and the outline is kept relative
 * to the shape's own origin, so moving a page of handwriting about outlines
 * none of it again. A new width or pressure setting does.
 */
const outlines = new WeakMap<FreehandShape['points'], CachedInk>();

/**
 * The edge of a pencil stroke's ink, relative to the shape's own origin, as
 * one closed outline around its points: as wide as the stroke throughout, or
 * tapering with the pace it was drawn at.
 *
 * One shape filled, rather than the line between each pair of samples stroked
 * on its own, so it has no joins to show however far it is zoomed into.
 */
export function freehandInkOutline(shape: FreehandShape, complete = true): readonly Vec[] {
  const width = strokeWidthOf(shape);
  const tapered = shape.simulatePressure;
  const cached = outlines.get(shape.points);
  if (
    cached &&
    cached.width === width &&
    cached.tapered === tapered &&
    cached.complete === complete
  ) {
    return cached.outline;
  }
  const outline = getStroke(
    shape.points.map(([x, y]) => [x, y]),
    inkOptions(shape, complete),
  ) as Vec[];
  outlines.set(shape.points, { width, tapered, complete, outline });
  return outline;
}

const mid = (a: Vec, b: Vec): Vec => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/**
 * A closed outline as curves: each sample bends the edge towards it, from the
 * middle of the side before to the middle of the side after.
 */
function closedCurve(outline: readonly Vec[]): Array<{ control: Vec; to: Vec }> {
  const curves: Array<{ control: Vec; to: Vec }> = [];
  for (let i = 0; i < outline.length; i++) {
    curves.push({ control: outline[i]!, to: mid(outline[i]!, outline[(i + 1) % outline.length]!) });
  }
  return curves;
}

/**
 * An open line through a stroke's points as curves, for a dashed or dotted
 * stroke: a dash pattern runs along a line, and has nothing to run along on a
 * filled outline.
 */
function openCurve(points: readonly Vec[]): {
  from: Vec;
  curves: Array<{ control: Vec; to: Vec }>;
} {
  const curves: Array<{ control: Vec; to: Vec }> = [];
  for (let i = 1; i < points.length - 1; i++) {
    curves.push({ control: points[i]!, to: mid(points[i]!, points[i + 1]!) });
  }
  const last = points[points.length - 1]!;
  curves.push({ control: last, to: last });
  return { from: points[0]!, curves };
}

const absolute = (shape: FreehandShape, points: readonly Vec[]): Vec[] =>
  points.map(([px, py]) => [shape.x + px, shape.y + py] as const);

/**
 * A stroke's outline as a ready-made path, relative to the shape's own origin,
 * by the outline it was traced from. Filling a path the canvas already holds
 * costs a fraction of tracing the outline again curve by curve, which a pan
 * across a page of handwriting would otherwise do for every stroke on every
 * frame. Where there are no paths (a test's canvas), the outline is traced.
 */
const inkPaths = new WeakMap<readonly Vec[], Path2D>();

function inkPath(outline: readonly Vec[]): Path2D | null {
  if (typeof Path2D === 'undefined' || outline.length === 0) return null;
  let path = inkPaths.get(outline);
  if (!path) {
    path = new Path2D();
    const start = mid(outline[outline.length - 1]!, outline[0]!);
    path.moveTo(start[0], start[1]);
    for (const { control, to } of closedCurve(outline)) {
      path.quadraticCurveTo(control[0], control[1], to[0], to[1]);
    }
    path.closePath();
    inkPaths.set(outline, path);
  }
  return path;
}

/** The dash pattern a dashed or dotted stroke is drawn with; none for a solid one. */
const dashOf = (shape: FreehandShape) => strokeDashArray(shape.strokeStyle, strokeWidthOf(shape));

/**
 * Paint a pencil stroke's ink: its outline filled, or for a dashed or dotted
 * stroke, its line drawn through the dash pattern it was given. `complete` is
 * false while the stroke is still being drawn.
 */
export function drawFreehandInk(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  shape: FreehandShape,
  complete = true,
): void {
  const dash = dashOf(shape);
  ctx.save();
  ctx.beginPath();
  if (dash) {
    const { from, curves } = openCurve(absolute(shape, shape.points));
    ctx.moveTo(from[0], from[1]);
    for (const { control, to } of curves)
      ctx.quadraticCurveTo(control[0], control[1], to[0], to[1]);
    ctx.strokeStyle = shape.strokeColor;
    ctx.lineWidth = strokeWidthOf(shape);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash(dash);
    ctx.stroke();
  } else {
    const local = freehandInkOutline(shape, complete);
    const path = inkPath(local);
    if (path) {
      ctx.translate(shape.x, shape.y);
      ctx.fillStyle = shape.strokeColor;
      ctx.fill(path);
      ctx.restore();
      return;
    }
    const outline = absolute(shape, local);
    if (outline.length > 0) {
      const start = mid(outline[outline.length - 1]!, outline[0]!);
      ctx.moveTo(start[0], start[1]);
      for (const { control, to } of closedCurve(outline)) {
        ctx.quadraticCurveTo(control[0], control[1], to[0], to[1]);
      }
      ctx.closePath();
      ctx.fillStyle = shape.strokeColor;
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Rounded for the file, as the rest of an exported drawing is. */
const n = (value: number) => String(Math.round(value * 100) / 100);

/** The same ink as {@link drawFreehandInk}, as SVG, in `colour` (escaped for an attribute). */
export function freehandInkToSvg(shape: FreehandShape, colour: string): string {
  const dash = dashOf(shape);
  if (dash) {
    const { from, curves } = openCurve(absolute(shape, shape.points));
    const d =
      `M${n(from[0])} ${n(from[1])}` +
      curves
        .map(({ control, to }) => ` Q${n(control[0])} ${n(control[1])} ${n(to[0])} ${n(to[1])}`)
        .join('');
    return (
      `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${n(strokeWidthOf(shape))}" ` +
      `stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${dash.map(n).join(' ')}"/>`
    );
  }
  const outline = absolute(shape, freehandInkOutline(shape));
  if (outline.length === 0) return '';
  const start = mid(outline[outline.length - 1]!, outline[0]!);
  const d =
    `M${n(start[0])} ${n(start[1])}` +
    closedCurve(outline)
      .map(({ control, to }) => ` Q${n(control[0])} ${n(control[1])} ${n(to[0])} ${n(to[1])}`)
      .join('') +
    'Z';
  return `<path d="${d}" fill="${colour}"/>`;
}
