import type { Vec2 } from '../geometry/segment.js';
import { polygonCornerCut } from './corners.js';

/**
 * Outlines made of straight runs and curves: what a geo shape with a curve in
 * it — a cylinder, a cloud, a heart — is drawn along.
 *
 * Only two kinds of piece, a straight run and a cubic Bézier, because both
 * survive everything an outline is put through unchanged: stretched to a box,
 * mirrored and moved, each stays a piece of the same kind with its points
 * moved. An arc is written as cubics for the same reason.
 */

export type PathPiece =
  | { readonly kind: 'line'; readonly to: Vec2 }
  | { readonly kind: 'cubic'; readonly c1: Vec2; readonly c2: Vec2; readonly to: Vec2 };

/**
 * A run of pieces from a starting point. A closed outline ends exactly where
 * it starts, its last piece running back to `start`; an open one — a line
 * drawn inside a shape — does not.
 */
export interface GeoPath {
  readonly start: Vec2;
  readonly pieces: readonly PathPiece[];
}

const line = (to: Vec2): PathPiece => ({ kind: 'line', to });

/** A closed outline through these corners, as straight runs. */
export function polygonPath(points: readonly Vec2[]): GeoPath {
  return { start: points[0]!, pieces: [...points.slice(1), points[0]!].map(line) };
}

/** An open run of straight lines through these points. */
export function polylinePath(points: readonly Vec2[]): GeoPath {
  return { start: points[0]!, pieces: points.slice(1).map(line) };
}

/** Every point of a path put somewhere else, which a straight run and a Bézier both allow. */
export function mapPath(path: GeoPath, move: (point: Vec2) => Vec2): GeoPath {
  return {
    start: move(path.start),
    pieces: path.pieces.map((piece) =>
      piece.kind === 'line'
        ? line(move(piece.to))
        : { kind: 'cubic', c1: move(piece.c1), c2: move(piece.c2), to: move(piece.to) },
    ),
  };
}

/**
 * Part of an ellipse as cubics, from one angle to another — clockwise on the
 * board, where y runs down, when `to` is the larger. Cut into quarters or less,
 * where a cubic stays within a hair of the true curve.
 */
export function ellipseArc(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  from: number,
  to: number,
): PathPiece[] {
  const steps = Math.max(1, Math.ceil(Math.abs(to - from) / (Math.PI / 2) - 1e-9));
  const step = (to - from) / steps;
  const k = (4 / 3) * Math.tan(step / 4);
  const at = (a: number): Vec2 => [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  const pieces: PathPiece[] = [];
  for (let i = 0; i < steps; i++) {
    const a0 = from + step * i;
    const a1 = a0 + step;
    const p0 = at(a0);
    const p1 = at(a1);
    pieces.push({
      kind: 'cubic',
      c1: [p0[0] - k * rx * Math.sin(a0), p0[1] + k * ry * Math.cos(a0)],
      c2: [p1[0] + k * rx * Math.sin(a1), p1[1] - k * ry * Math.cos(a1)],
      to: p1,
    });
  }
  return pieces;
}

/** Where each piece starts: the end of the one before it, or the path's start. */
function startOf(path: GeoPath, index: number): Vec2 {
  return index === 0 ? path.start : path.pieces[index - 1]!.to;
}

const distance = (a: Vec2, b: Vec2) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** The point `by` along the straight run from `a` towards `b`. */
function toward(a: Vec2, b: Vec2, by: number): Vec2 {
  const length = distance(a, b) || 1;
  return [a[0] + ((b[0] - a[0]) / length) * by, a[1] + ((b[1] - a[1]) / length) * by];
}

/** Whether two straight runs meet anywhere around a closed outline: a corner that can be rounded. */
export function hasStraightCorners(path: GeoPath): boolean {
  const { pieces } = path;
  return pieces.some(
    (piece, i) => piece.kind === 'line' && pieces[(i + 1) % pieces.length]!.kind === 'line',
  );
}

/**
 * A closed outline with every corner where two straight runs meet rounded
 * off, as a polygon's are: cut back along both runs by `polygonCornerCut` and
 * bridged by a curve through the corner. Where a run meets a curve it already
 * turns smoothly, or turns on purpose — a cloud's dips, a heart's point — and
 * is left as it is.
 */
export function roundStraightCorners(path: GeoPath): GeoPath {
  const { pieces } = path;
  const n = pieces.length;
  const cutStart = new Array<number>(n).fill(0);
  const cutEnd = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const here = pieces[i]!;
    const next = pieces[j]!;
    if (here.kind !== 'line' || next.kind !== 'line') continue;
    const cut = polygonCornerCut(
      distance(startOf(path, i), here.to),
      distance(startOf(path, j), next.to),
    );
    cutEnd[i] = cut;
    cutStart[j] = cut;
  }

  const trimmedStart = (i: number): Vec2 =>
    cutStart[i]! > 0 ? toward(startOf(path, i), pieces[i]!.to, cutStart[i]!) : startOf(path, i);

  const out: PathPiece[] = [];
  for (let i = 0; i < n; i++) {
    const piece = pieces[i]!;
    if (piece.kind === 'cubic') {
      out.push(piece);
      continue;
    }
    const end = cutEnd[i]! > 0 ? toward(piece.to, startOf(path, i), cutEnd[i]!) : piece.to;
    out.push(line(end));
    if (cutEnd[i]! > 0) {
      // The corner's curve, a quadratic written as the cubic it equals.
      const corner = piece.to;
      const after = trimmedStart((i + 1) % n);
      out.push({
        kind: 'cubic',
        c1: [end[0] + (2 / 3) * (corner[0] - end[0]), end[1] + (2 / 3) * (corner[1] - end[1])],
        c2: [
          after[0] + (2 / 3) * (corner[0] - after[0]),
          after[1] + (2 / 3) * (corner[1] - after[1]),
        ],
        to: after,
      });
    }
  }
  return { start: trimmedStart(0), pieces: out };
}

/** Samples taken along each curve, for an outline something has to land on or press. */
const CURVE_SAMPLES = 16;

function cubicAt(p0: Vec2, c1: Vec2, c2: Vec2, p1: Vec2, t: number): Vec2 {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return [
    a * p0[0] + b * c1[0] + c * c2[0] + d * p1[0],
    a * p0[1] + b * c1[1] + c * c2[1] + d * p1[1],
  ];
}

/**
 * A path as close-set points: each straight run by its end, each curve by
 * `samples` points along it. A closed outline gives its start once, not again
 * at the end, so the points are a polygon's corners.
 */
export function samplePath(path: GeoPath, closed: boolean, samples = CURVE_SAMPLES): Vec2[] {
  const points: Vec2[] = [path.start];
  path.pieces.forEach((piece, i) => {
    if (piece.kind === 'line') {
      points.push(piece.to);
      return;
    }
    const from = startOf(path, i);
    for (let k = 1; k <= samples; k++) {
      points.push(cubicAt(from, piece.c1, piece.c2, piece.to, k / samples));
    }
  });
  if (closed && points.length > 1) points.pop();
  return points;
}

/** A path as SVG path data, closed with `Z` when it is an outline. */
export function pathData(path: GeoPath, closed: boolean, fix = (n: number) => n): string {
  const p = ([x, y]: Vec2) => `${fix(x)} ${fix(y)}`;
  const parts = [`M ${p(path.start)}`];
  for (const piece of path.pieces) {
    parts.push(
      piece.kind === 'line' ? `L ${p(piece.to)}` : `C ${p(piece.c1)} ${p(piece.c2)} ${p(piece.to)}`,
    );
  }
  if (closed) parts.push('Z');
  return parts.join(' ');
}

/** Every point a path passes through or is pulled towards, for measuring it. */
export function pathExtent(path: GeoPath): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  const points = samplePath(path, false, 200);
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}
