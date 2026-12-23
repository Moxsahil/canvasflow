import rough from 'roughjs';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import type { Drawable, Options } from 'roughjs/bin/core';
import type { RoughGenerator } from 'roughjs/bin/generator';
import type {
  RectangleShape,
  EllipseShape,
  DiamondShape,
  GeoShape,
  LineShape,
  ArrowShape,
  FreehandShape,
  BaseShape,
  Shape,
} from '../shapes/shape.js';
import { shapeScale, strokeWidthOf } from '../shapes/shape.js';
import { polygonCornerCut, roundedRectRadius } from '../shapes/corners.js';
import type { Arrowhead, StrokeStyle } from '../shapes/style.js';
import { ARROWHEAD_GEOMETRY, circleArrowheadRadius } from '../shapes/style.js';
import { diamondPoints } from '../shapes/diamond.js';
import { geoCurvePath, geoDetailPaths, geoPoints } from '../shapes/geo-geometry.js';
import { isPathALoop, simplifyPoints } from './simplify.js';
import { splineThrough } from '../geometry/curve.js';

/**
 * What the drawable generators actually need. RoughCanvas satisfies it, and so
 * does RoughGenerator on its own — which is how the SVG renderer reuses the
 * canvas renderer's geometry rather than reimplementing every shape.
 */
export interface RoughDrawableSource {
  readonly generator: RoughGenerator;
}

/** A generator with no canvas behind it — all the SVG renderer needs. */
export function createRoughGenerator(): RoughGenerator {
  return rough.generator();
}

export function createRoughCanvas(canvas: HTMLCanvasElement | OffscreenCanvas): RoughCanvas {
  // roughjs types only accept HTMLCanvasElement but the implementation only uses
  // the shared canvas API, so OffscreenCanvas works at runtime.
  return rough.canvas(canvas as HTMLCanvasElement);
}

/**
 * Dash pattern for a stroke style. Both patterns scale with stroke width so a
 * thick dashed line doesn't read as solid.
 */
export function strokeDashArray(
  strokeStyle: StrokeStyle,
  strokeWidth: number,
): number[] | undefined {
  return dashArray(strokeStyle, strokeWidth);
}

function dashArray(strokeStyle: StrokeStyle, strokeWidth: number): number[] | undefined {
  switch (strokeStyle) {
    case 'dashed':
      return [8, 8 + strokeWidth];
    case 'dotted':
      return [1.5, 6 + strokeWidth];
    case 'solid':
      return undefined;
  }
}

/** Common Rough.js options derived from a shape. */
function baseOptions(shape: BaseShape): Options {
  const strokeWidth = strokeWidthOf(shape);
  const lineDash = dashArray(shape.strokeStyle, strokeWidth);
  return {
    seed: shape.seed,
    stroke: shape.strokeColor,
    strokeWidth,
    fill: shape.fillColor ?? undefined,
    fillStyle: shape.fillColor ? shape.fillStyle : undefined,
    roughness: shape.roughness,
    ...(lineDash && { strokeLineDash: lineDash }),
  };
}

/** SVG path for a rectangle with rounded corners, tolerant of negative sizes. */
function roundedRectPath(x: number, y: number, width: number, height: number): string {
  const left = width < 0 ? x + width : x;
  const top = height < 0 ? y + height : y;
  const w = Math.abs(width);
  const h = Math.abs(height);
  const r = roundedRectRadius(w, h);
  const right = left + w;
  const bottom = top + h;

  return [
    `M ${left + r} ${top}`,
    `L ${right - r} ${top}`,
    `Q ${right} ${top} ${right} ${top + r}`,
    `L ${right} ${bottom - r}`,
    `Q ${right} ${bottom} ${right - r} ${bottom}`,
    `L ${left + r} ${bottom}`,
    `Q ${left} ${bottom} ${left} ${bottom - r}`,
    `L ${left} ${top + r}`,
    `Q ${left} ${top} ${left + r} ${top}`,
    'Z',
  ].join(' ');
}

/**
 * SVG path for a closed polygon whose vertices are rounded off. Each corner is
 * cut back along both its edges and bridged with a quadratic through the
 * original vertex.
 */
function roundedPolygonPath(points: ReadonlyArray<readonly [number, number]>): string {
  const n = points.length;
  if (n < 3) return '';

  const segments: string[] = [];

  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n]!;
    const curr = points[i]!;
    const next = points[(i + 1) % n]!;

    const toPrev = [prev[0] - curr[0], prev[1] - curr[1]] as const;
    const toNext = [next[0] - curr[0], next[1] - curr[1]] as const;
    const prevLen = Math.hypot(toPrev[0], toPrev[1]) || 1;
    const nextLen = Math.hypot(toNext[0], toNext[1]) || 1;

    // Never cut back past the midpoint of an edge, or adjacent corners collide.
    const r = polygonCornerCut(prevLen, nextLen);

    const start = [curr[0] + (toPrev[0] / prevLen) * r, curr[1] + (toPrev[1] / prevLen) * r];
    const end = [curr[0] + (toNext[0] / nextLen) * r, curr[1] + (toNext[1] / nextLen) * r];

    segments.push(
      i === 0 ? `M ${start[0]} ${start[1]}` : `L ${start[0]} ${start[1]}`,
      `Q ${curr[0]} ${curr[1]} ${end[0]} ${end[1]}`,
    );
  }

  segments.push('Z');
  return segments.join(' ');
}

/** Shape-relative points lifted into absolute canvas coordinates. */
function absolutePoints(shape: {
  x: number;
  y: number;
  points: ReadonlyArray<readonly [number, number]>;
}): Array<[number, number]> {
  return shape.points.map(([px, py]) => [shape.x + px, shape.y + py] as [number, number]);
}

/**
 * The points an arrow is actually drawn through, which differ from its stored
 * points for elbow arrows. Arrowheads read from this too, so they stay aligned
 * with the last rendered segment rather than the stored one.
 */
export function arrowRenderPoints(shape: ArrowShape): Array<[number, number]> {
  const pts = absolutePoints(shape);
  // A routed elbow arrow is drawn through its points, which are its route.
  // One stored before elbow arrows were routed has only its two ends, and is
  // drawn as it always was until the board routes it.
  if (shape.arrowType !== 'elbow' || pts.length !== 2) return pts;
  const [a, b] = pts as [[number, number], [number, number]];
  if (Math.abs(a[0] - b[0]) <= 0.5 || Math.abs(a[1] - b[1]) <= 0.5) return pts;

  // Route as one horizontal run then one vertical run.
  const start = pts[0]!;
  const end = pts[pts.length - 1]!;
  const corner: [number, number] = [end[0], start[1]];
  return [start, corner, end];
}

// --- Drawable generators ---

export function generateRectangleDrawable(
  rc: RoughDrawableSource,
  shape: RectangleShape,
): Drawable {
  if (shape.edges === 'round') {
    return rc.generator.path(
      roundedRectPath(shape.x, shape.y, shape.width, shape.height),
      baseOptions(shape),
    );
  }
  return rc.generator.rectangle(shape.x, shape.y, shape.width, shape.height, baseOptions(shape));
}

export function generateEllipseDrawable(rc: RoughDrawableSource, shape: EllipseShape): Drawable {
  return rc.generator.ellipse(
    shape.x + shape.width / 2,
    shape.y + shape.height / 2,
    shape.width,
    shape.height,
    baseOptions(shape),
  );
}

export function generateDiamondDrawable(rc: RoughDrawableSource, shape: DiamondShape): Drawable {
  const points = diamondPoints(shape);
  if (shape.edges === 'round') {
    return rc.generator.path(roundedPolygonPath(points), baseOptions(shape));
  }
  return rc.generator.polygon(points as Array<[number, number]>, baseOptions(shape));
}

export function generateGeoDrawable(rc: RoughDrawableSource, shape: GeoShape): Drawable {
  const round = shape.edges === 'round';
  const curve = geoCurvePath(shape, round);
  if (curve) return rc.generator.path(curve, baseOptions(shape));
  const points = geoPoints(shape);
  if (round) return rc.generator.path(roundedPolygonPath(points), baseOptions(shape));
  return rc.generator.polygon(points as Array<[number, number]>, baseOptions(shape));
}

/**
 * The lines drawn inside a geo shape — a cylinder's lid, a cube's edges — in
 * its stroke and with no fill, to be drawn over the shape. None for most.
 */
export function generateGeoDetailDrawables(rc: RoughDrawableSource, shape: GeoShape): Drawable[] {
  const options: Options = { ...baseOptions(shape), fill: undefined, fillStyle: undefined };
  return geoDetailPaths(shape, shape.edges === 'round').map((d) => rc.generator.path(d, options));
}

/**
 * A closed shape's outline as one clean pass: the very path the shape is drawn
 * along — its rounded corners, its ellipse — with none of the wobble, for
 * chrome that traces a shape rather than a box around it. Null for the kinds
 * whose outline is simply their box.
 */
export function generateOutlineDrawable(rc: RoughDrawableSource, shape: Shape): Drawable | null {
  const clean: Options = { seed: shape.seed, roughness: 0, disableMultiStroke: true };
  switch (shape.kind) {
    case 'rectangle':
      return shape.edges === 'round'
        ? rc.generator.path(roundedRectPath(shape.x, shape.y, shape.width, shape.height), clean)
        : rc.generator.rectangle(shape.x, shape.y, shape.width, shape.height, clean);
    case 'ellipse':
      return rc.generator.ellipse(
        shape.x + shape.width / 2,
        shape.y + shape.height / 2,
        shape.width,
        shape.height,
        clean,
      );
    case 'diamond': {
      const points = diamondPoints(shape);
      return shape.edges === 'round'
        ? rc.generator.path(roundedPolygonPath(points), clean)
        : rc.generator.polygon(points as Array<[number, number]>, clean);
    }
    case 'geo': {
      const round = shape.edges === 'round';
      const curve = geoCurvePath(shape, round);
      if (curve) return rc.generator.path(curve, clean);
      const points = geoPoints(shape);
      return round
        ? rc.generator.path(roundedPolygonPath(points), clean)
        : rc.generator.polygon(points as Array<[number, number]>, clean);
    }
    default:
      return null;
  }
}

export function generateLineDrawable(rc: RoughDrawableSource, shape: LineShape): Drawable {
  const absPoints = absolutePoints(shape);
  const options = baseOptions(shape);
  // Round edges curve through the points rather than joining them straight.
  if (shape.edges === 'round') {
    return rc.generator.curve(absPoints, options);
  }
  // A fill needs an enclosed area, so a filled line closes into a polygon —
  // an open linearPath has no interior to hatch.
  return shape.fillColor
    ? rc.generator.polygon(absPoints, options)
    : rc.generator.linearPath(absPoints, options);
}

/**
 * The backing fill for a freehand stroke, or null when there's nothing to fill.
 *
 * Only closed strokes get one, and the outline is simplified first: a gesture
 * carries hundreds of points and hatching across all of them is slow. Drawn
 * with no stroke of its own, since the real stroke paints over the top.
 */
export function generateFreehandFillDrawable(
  rc: RoughDrawableSource,
  shape: FreehandShape,
): Drawable | null {
  if (!shape.fillColor || !isPathALoop(shape.points)) return null;
  const simplified = simplifyPoints(shape.points).map(
    ([px, py]) => [shape.x + px, shape.y + py] as [number, number],
  );
  if (simplified.length < 3) return null;
  return rc.generator.curve(simplified, {
    ...baseOptions(shape),
    stroke: 'none',
  });
}

/**
 * An arrow's line, its points kept exactly where they are.
 *
 * Left to itself rough moves each end of a line by a random couple of units,
 * which is the hand-drawn look everywhere else. Here the ends are where the
 * head is drawn and where a bound arrow meets its shape, and a wandering end
 * either pokes out past the head's tip or stops short of the shape. The line
 * still bows between them.
 */
export function generateArrowDrawable(rc: RoughDrawableSource, shape: ArrowShape): Drawable {
  const absPoints = arrowRenderPoints(shape);
  const options: Options = { ...baseOptions(shape), preserveVertices: true };
  if (shape.arrowType === 'curved') return rc.generator.curve(absPoints, options);
  if (hasRoundedBends(shape, absPoints)) {
    return rc.generator.path(roundedPolylinePath(absPoints, bendRadius(shape)), options);
  }
  return rc.generator.linearPath(absPoints, options);
}

/** The radius a rounded bend is drawn at, before it is fitted to the runs either side. */
function bendRadius(shape: ArrowShape): number {
  return 16 * shapeScale(shape);
}

/** Whether an arrow's bends are drawn rounded: chosen so, and there being a bend to round. */
function hasRoundedBends(shape: ArrowShape, points: readonly unknown[]): boolean {
  return shape.edges === 'round' && shape.arrowType !== 'curved' && points.length > 2;
}

/** Where one bend of a rounded polyline is cut back to, on the run in and the run out. */
interface BendCut {
  readonly in: readonly [number, number];
  readonly out: readonly [number, number];
}

/**
 * How each bend of a polyline is rounded off: cut back along both its runs by
 * up to `radius` — never past half of either run, so neighbouring bends cannot
 * overlap. One entry per inner point, null for a bend that stays sharp because
 * a run either side of it has no length.
 */
function roundedBendCuts(
  points: ReadonlyArray<readonly [number, number]>,
  radius: number,
): Array<BendCut | null> {
  const cuts: Array<BendCut | null> = [];
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1]!;
    const corner = points[i]!;
    const next = points[i + 1]!;
    const prevLength = Math.hypot(prev[0] - corner[0], prev[1] - corner[1]);
    const nextLength = Math.hypot(next[0] - corner[0], next[1] - corner[1]);
    // The first and last runs end at the arrow's ends, so the whole of them
    // is available; an inner run is shared with the bend at its other end.
    const prevRoom = i === 1 ? prevLength : prevLength / 2;
    const nextRoom = i === points.length - 2 ? nextLength : nextLength / 2;
    const r = Math.min(radius, prevRoom, nextRoom);
    if (r <= 0 || prevLength === 0 || nextLength === 0) {
      cuts.push(null);
      continue;
    }
    cuts.push({
      in: [
        corner[0] + ((prev[0] - corner[0]) / prevLength) * r,
        corner[1] + ((prev[1] - corner[1]) / prevLength) * r,
      ],
      out: [
        corner[0] + ((next[0] - corner[0]) / nextLength) * r,
        corner[1] + ((next[1] - corner[1]) / nextLength) * r,
      ],
    });
  }
  return cuts;
}

/**
 * SVG path for an open polyline whose bends are rounded off: each bend cut
 * back as `roundedBendCuts` says and bridged by a quadratic through the
 * corner. The two ends stay exactly where they are, which is where a head is
 * drawn and where a bound end meets its shape.
 */
export function roundedPolylinePath(
  points: ReadonlyArray<readonly [number, number]>,
  radius: number,
): string {
  const first = points[0]!;
  const parts = [`M ${first[0]} ${first[1]}`];
  roundedBendCuts(points, radius).forEach((cut, i) => {
    const corner = points[i + 1]!;
    if (!cut) {
      parts.push(`L ${corner[0]} ${corner[1]}`);
      return;
    }
    parts.push(
      `L ${cut.in[0]} ${cut.in[1]}`,
      `Q ${corner[0]} ${corner[1]} ${cut.out[0]} ${cut.out[1]}`,
    );
  });
  const last = points[points.length - 1]!;
  parts.push(`L ${last[0]} ${last[1]}`);
  return parts.join(' ');
}

/**
 * The same rounded polyline as `roundedPolylinePath`, as close-set points:
 * each quadratic bend cut into `steps` pieces.
 */
export function roundedPolylinePoints(
  points: ReadonlyArray<readonly [number, number]>,
  radius: number,
  steps: number,
): Array<readonly [number, number]> {
  const out: Array<readonly [number, number]> = [points[0]!];
  roundedBendCuts(points, radius).forEach((cut, i) => {
    const corner = points[i + 1]!;
    if (!cut) {
      out.push(corner);
      return;
    }
    out.push(cut.in);
    for (let step = 1; step <= steps; step++) {
      const t = step / steps;
      const u = 1 - t;
      out.push([
        u * u * cut.in[0] + 2 * u * t * corner[0] + t * t * cut.out[0],
        u * u * cut.in[1] + 2 * u * t * corner[1] + t * t * cut.out[1],
      ]);
    }
  });
  out.push(points[points.length - 1]!);
  return out;
}

/**
 * The line an arrow is drawn along, as close-set points: through its curve or
 * round its rounded bends, as `generateArrowDrawable` draws it, rather than
 * straight between its points. For whatever has to travel along the arrow as
 * it is seen. `steps` is how many pieces each curved span or bend is cut into.
 *
 * The hand-drawn wobble is left out: it moves the line by a unit or two, and
 * differs from one drawing pass to the next.
 */
export function arrowLinePoints(
  shape: ArrowShape,
  steps: number,
): Array<readonly [number, number]> {
  const points = arrowRenderPoints(shape);
  if (shape.arrowType === 'curved') return splineThrough(points, steps);
  if (hasRoundedBends(shape, points)) {
    return roundedPolylinePoints(points, bendRadius(shape), steps);
  }
  return points;
}

/**
 * The path a linear shape is drawn along, as a single clean pass.
 *
 * Same points, same seed and same roughness as the shape itself, so the line
 * traced here wanders exactly where the drawn one does instead of cutting
 * across its wobble. `disableMultiStroke` takes only the first of the two
 * passes that make a stroke look hand-drawn — the second would read as a
 * doubled outline rather than an outline.
 *
 * The dash pattern is deliberately left off: this is chrome, and a dashed
 * shape whose outline is dashed too is harder to see than the shape was.
 */
export function generateIndicatorDrawable(
  rc: RoughDrawableSource,
  shape: LineShape | ArrowShape,
): Drawable {
  const options: Options = {
    seed: shape.seed,
    roughness: shape.roughness,
    strokeWidth: 1,
    disableMultiStroke: true,
  };

  if (shape.kind === 'arrow') {
    const points = arrowRenderPoints(shape);
    // Ends kept in place, as the arrow's own line keeps them.
    const pinned: Options = { ...options, preserveVertices: true };
    if (shape.arrowType === 'curved') return rc.generator.curve(points, pinned);
    if (hasRoundedBends(shape, points)) {
      return rc.generator.path(roundedPolylinePath(points, bendRadius(shape)), pinned);
    }
    return rc.generator.linearPath(points, pinned);
  }

  const points = absolutePoints(shape);
  if (shape.edges === 'round') return rc.generator.curve(points, options);
  return shape.fillColor
    ? rc.generator.polygon(points, options)
    : rc.generator.linearPath(points, options);
}

/**
 * Add a drawable's stroke to the current path. Fill sets are skipped — the
 * callers want the line, not the hatching behind it — and the path is left
 * open so a caller can trace several drawables into one stroke.
 */
export function traceDrawable(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  drawable: Drawable,
): void {
  for (const set of drawable.sets) {
    if (set.type !== 'path') continue;
    for (const { op, data } of set.ops) {
      switch (op) {
        case 'move':
          ctx.moveTo(data[0]!, data[1]!);
          break;
        case 'lineTo':
          ctx.lineTo(data[0]!, data[1]!);
          break;
        case 'bcurveTo':
          ctx.bezierCurveTo(data[0]!, data[1]!, data[2]!, data[3]!, data[4]!, data[5]!);
          break;
      }
    }
  }
}

/** Add an arrowhead's geometry to the current path, as an outline. */
export function traceArrowheadMark(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  mark: ArrowheadMark,
): void {
  if (mark.kind === 'circle') {
    ctx.moveTo(mark.cx + mark.radius, mark.cy);
    ctx.arc(mark.cx, mark.cy, mark.radius, 0, Math.PI * 2);
    return;
  }

  const [first, ...rest] = mark.points;
  ctx.moveTo(first![0], first![1]);
  for (const [px, py] of rest) ctx.lineTo(px, py);
  if (mark.kind === 'closed') ctx.closePath();
}

/**
 * The cap a straight-edged outline needs. Rough draws each edge as its own line,
 * so flat ends leave a notch at every corner, plain on a thick stroke or close
 * up. Square ends meet exactly at a right angle; a diamond's slanted ones, and
 * a geo outline's of every angle, need round. A dash keeps its flat ends, or
 * its gaps would close up.
 */
export function outlineCap(shape: RectangleShape | DiamondShape | GeoShape): CanvasLineCap | null {
  if (shape.edges === 'round' || shape.strokeStyle !== 'solid') return null;
  return shape.kind === 'rectangle' ? 'square' : 'round';
}

/** What fills the outside of one bend in an arrow's line; see `arrowBendJoins`. */
export interface ArrowBendJoin {
  /** A square for a right-angled bend, square to the board; a disc for any other. */
  readonly kind: 'square' | 'disc';
  readonly x: number;
  readonly y: number;
  /** The square's side, or the disc's diameter: the stroke's width. */
  readonly size: number;
}

/**
 * The patches that join an arrow's runs at its bends.
 *
 * Rough draws each run as a line of its own with flat ends, so where two meet
 * the outside of the corner is left bare — the line reads as two lines butted
 * together. A square the stroke's width, centred on a right-angled bend, fills
 * that corner exactly; any other bend takes a disc, which joins it round.
 * Square caps would do the same for a rectangle, but an arrow's two ends have
 * to stop exactly where they are. None for a curved arrow, rounded bends, or a
 * dashed line, whose ends are meant to show.
 */
export function arrowBendJoins(shape: ArrowShape): ArrowBendJoin[] {
  if (shape.arrowType === 'curved' || shape.edges === 'round' || shape.strokeStyle !== 'solid') {
    return [];
  }
  const points = arrowRenderPoints(shape);
  const size = strokeWidthOf(shape);
  const joins: ArrowBendJoin[] = [];
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i - 1]!;
    const [x, y] = points[i]!;
    const [nx, ny] = points[i + 1]!;
    const square = (px === x || py === y) && (nx === x || ny === y);
    joins.push({ kind: square ? 'square' : 'disc', x, y, size });
  }
  return joins;
}

/** The joins at an arrow's bends, filled in its stroke colour. */
export function drawArrowBendJoins(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  shape: ArrowShape,
): void {
  const joins = arrowBendJoins(shape);
  if (joins.length === 0) return;
  ctx.fillStyle = shape.strokeColor;
  ctx.beginPath();
  for (const { kind, x, y, size } of joins) {
    const half = size / 2;
    if (kind === 'square') {
      ctx.rect(x - half, y - half, size, size);
    } else {
      ctx.moveTo(x + half, y);
      ctx.arc(x, y, half, 0, Math.PI * 2);
    }
  }
  ctx.fill();
}

// --- The draw call ---

export function drawShape(rc: RoughCanvas, drawable: Drawable): void {
  rc.draw(drawable);
}

/**
 * Where a stroke that never got wider than its own line is stamped, or null
 * for any longer stroke.
 *
 * A tap of the pencil, the dot on an i, a full stop: drawn as round ink the
 * width of the line, the same whether the stroke tapers or not. Left to the
 * line drawing, a stroke this short has no length for its ends to show, and a
 * single point draws nothing at all.
 */
export function freehandDotPoints(shape: FreehandShape): Array<[number, number]> | null {
  if (shape.points.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [px, py] of shape.points) {
    minX = Math.min(minX, px);
    minY = Math.min(minY, py);
    maxX = Math.max(maxX, px);
    maxY = Math.max(maxY, py);
  }
  if (Math.max(maxX - minX, maxY - minY) >= strokeWidthOf(shape)) return null;
  return absolutePoints(shape);
}

/** A round dab of ink at each of a dot's points, which run together into one. */
export function drawFreehandDot(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  shape: FreehandShape,
  points: ReadonlyArray<readonly [number, number]>,
): void {
  const radius = strokeWidthOf(shape) / 2;
  ctx.save();
  ctx.fillStyle = shape.strokeColor;
  ctx.beginPath();
  for (const [x, y] of points) {
    ctx.moveTo(x + radius, y);
    ctx.arc(x, y, radius, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}

/** Total length along a polyline, used to cap arrowheads on short arrows. */
function polylineLength(points: ReadonlyArray<readonly [number, number]>): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return total;
}

/** Rotate (px, py) around (cx, cy) by `radians`. */
function rotateAround(
  px: number,
  py: number,
  cx: number,
  cy: number,
  radians: number,
): [number, number] {
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const dx = px - cx;
  const dy = py - cy;
  return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
}

/**
 * One arrowhead, described rather than drawn.
 *
 * `open` is a stroked polyline with no enclosed area (a plain arrow or bar);
 * `closed` is a polygon that is either filled or outlined; `circle` is a dot or
 * ring at the tip. Splitting the maths out this way is what lets the SVG
 * renderer produce the same markers as the canvas one.
 */
export type ArrowheadMark =
  | {
      readonly kind: 'circle';
      readonly cx: number;
      readonly cy: number;
      readonly radius: number;
      readonly filled: boolean;
    }
  | { readonly kind: 'open'; readonly points: ReadonlyArray<readonly [number, number]> }
  | {
      readonly kind: 'closed';
      readonly points: ReadonlyArray<readonly [number, number]>;
      readonly filled: boolean;
    };

function arrowheadMark(
  shape: ArrowShape,
  arrowhead: Arrowhead,
  from: readonly [number, number],
  tip: readonly [number, number],
  arrowLength: number,
): ArrowheadMark | null {
  if (arrowhead === 'none') return null;

  const [tx, ty] = tip;
  const distance = Math.hypot(tx - from[0], ty - from[1]);
  if (distance === 0) return null;

  const { size, angle, lengthRatio } = ARROWHEAD_GEOMETRY[arrowhead];
  const nx = (tx - from[0]) / distance;
  const ny = (ty - from[1]) / distance;
  // The nominal size is a constant in board units, so it takes the shape's
  // scale like the stroke does — otherwise an arrow drawn zoomed out gets a
  // head that stays small against its own thickened shaft. The cap does not:
  // it is a fraction of the arrow's real length, which is already as long as
  // it was dragged.
  const minSize = Math.min(size * shapeScale(shape), arrowLength * lengthRatio);

  // Base point: back along the shaft from the tip.
  const bx = tx - nx * minSize;
  const by = ty - ny * minSize;

  if (arrowhead === 'circle' || arrowhead === 'circle_outline') {
    const radius = circleArrowheadRadius(minSize, strokeWidthOf(shape));
    if (radius <= 0) return null;
    return { kind: 'circle', cx: tx, cy: ty, radius, filled: arrowhead === 'circle' };
  }

  const radians = (angle * Math.PI) / 180;
  const wing1 = rotateAround(bx, by, tx, ty, -radians);
  const wing2 = rotateAround(bx, by, tx, ty, radians);

  if (arrowhead === 'arrow' || arrowhead === 'bar') {
    return { kind: 'open', points: [wing1, [tx, ty], wing2] };
  }

  const points: Array<readonly [number, number]> = [[tx, ty], wing1];
  if (arrowhead === 'diamond' || arrowhead === 'diamond_outline') {
    // Fourth corner, mirrored through the tip from the base point.
    points.push([tx - nx * minSize * 2, ty - ny * minSize * 2]);
  }
  points.push(wing2);

  return {
    kind: 'closed',
    points,
    filled: arrowhead !== 'triangle_outline' && arrowhead !== 'diamond_outline',
  };
}

/** Both ends of an arrow, as geometry. Empty when neither end has a marker. */
export function arrowheadMarks(shape: ArrowShape): ArrowheadMark[] {
  const pts = arrowRenderPoints(shape);
  if (pts.length < 2) return [];

  const length = polylineLength(pts);
  const marks: ArrowheadMark[] = [];

  const end = arrowheadMark(
    shape,
    shape.endArrowhead,
    pts[pts.length - 2]!,
    pts[pts.length - 1]!,
    length,
  );
  if (end) marks.push(end);

  const start = arrowheadMark(shape, shape.startArrowhead, pts[1]!, pts[0]!, length);
  if (start) marks.push(start);

  return marks;
}

/**
 * Draw arrowheads on an arrow shape. Called after the line itself
 * has been drawn via generateArrowDrawable + drawShape.
 */
export function drawArrowheads(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  shape: ArrowShape,
): void {
  const marks = arrowheadMarks(shape);
  if (marks.length === 0) return;

  ctx.save();
  ctx.fillStyle = shape.strokeColor;
  ctx.strokeStyle = shape.strokeColor;
  ctx.lineWidth = strokeWidthOf(shape);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Arrowheads are solid markers even on a dashed arrow.
  ctx.setLineDash([]);

  for (const mark of marks) {
    if (mark.kind === 'circle') {
      ctx.beginPath();
      ctx.arc(mark.cx, mark.cy, mark.radius, 0, Math.PI * 2);
      if (mark.filled) ctx.fill();
      else ctx.stroke();
      continue;
    }

    ctx.beginPath();
    const [first, ...rest] = mark.points;
    ctx.moveTo(first![0], first![1]);
    for (const [px, py] of rest) ctx.lineTo(px, py);

    if (mark.kind === 'open') {
      ctx.stroke();
      continue;
    }

    ctx.closePath();
    // A solid head is stroked as well as filled, with the shaft's width and
    // round joins. The line runs to the tip, where the head comes to a point
    // and the line does not: filled alone, the head leaves the line's end
    // showing either side of its tip on a thick arrow.
    if (mark.filled) ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

export function drawText(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  shape: {
    x: number;
    y: number;
    text: string;
    fontSize: number;
    fontFamily: string;
    textAlign: 'left' | 'center' | 'right';
    strokeColor: string;
  },
): void {
  ctx.save();
  ctx.fillStyle = shape.strokeColor;
  ctx.font = `${shape.fontSize}px ${shape.fontFamily}`;
  ctx.textAlign = shape.textAlign;
  ctx.textBaseline = 'top';

  const lines = shape.text.split('\n');
  const lineHeight = shape.fontSize * 1.2;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line !== undefined) {
      ctx.fillText(line, shape.x, shape.y + i * lineHeight);
    }
  }

  ctx.restore();
}
