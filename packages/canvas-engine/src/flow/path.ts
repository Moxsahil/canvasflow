import type { Vec2 } from '../geometry/segment.js';
import type { ArrowShape } from '../shapes/shape.js';
import { arrowLinePoints } from '../utils/rough.js';

/**
 * The way a packet goes along an arrow: the arrow's line as it is drawn —
 * its route if it is an elbow, its curve, its rounded bends — measured, so a
 * packet can be put any fraction of the way along it.
 *
 * Worked out once per arrow while the arrow stays as it is, and read every
 * frame for each packet on it.
 */

/** How many pieces each curved span or rounded bend of an arrow is cut into. */
const PATH_STEPS = 16;

export interface FlowPath {
  /** World coordinates, from the arrow's start to its end. */
  readonly points: readonly Vec2[];
  /** How far along the path each point is; the last is the path's length. */
  readonly distances: readonly number[];
  readonly length: number;
}

/** The path a packet takes along this arrow, from its start to its end. */
export function arrowFlowPath(arrow: ArrowShape): FlowPath {
  const points = arrowLinePoints(arrow, PATH_STEPS);
  const distances = [0];
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    length += Math.hypot(b[0] - a[0], b[1] - a[1]);
    distances.push(length);
  }
  return { points, distances, length };
}

/**
 * The point `t` of the way along the path, by distance: 0 is its start and 1
 * its end, and values beyond those are held at the ends.
 */
export function pointAlongFlowPath(path: FlowPath, t: number): Vec2 {
  const { points, distances, length } = path;
  const first = points[0];
  if (!first) return [0, 0];
  if (points.length === 1 || length === 0 || !(t > 0)) return first;
  if (t >= 1) return points[points.length - 1]!;

  const target = t * length;
  // The first point at or past the target: the piece it ends is the one the
  // target lies on.
  let low = 1;
  let high = distances.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (distances[mid]! < target) low = mid + 1;
    else high = mid;
  }
  const a = points[low - 1]!;
  const b = points[low]!;
  const span = distances[low]! - distances[low - 1]!;
  const k = span === 0 ? 0 : (target - distances[low - 1]!) / span;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}

/**
 * Where a packet `progress` of the way along its hop is on its arrow's path:
 * a hop back along a two-headed arrow runs the path from its end.
 */
export function hopPoint(
  path: FlowPath,
  hop: { readonly reversed: boolean },
  progress: number,
): Vec2 {
  return pointAlongFlowPath(path, hop.reversed ? 1 - progress : progress);
}
