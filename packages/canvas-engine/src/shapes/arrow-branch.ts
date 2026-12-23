import { pointSegmentDistanceSq, type Vec2 } from '../geometry/segment.js';
import type { Point } from '../math.js';
import { arrowRenderPoints } from '../utils/rough.js';
import { elbowBindingAt } from './arrow-binding.js';
import { createJunction, junctionBinding } from './junction.js';
import type { ArrowBinding, ArrowShape, JunctionShape } from './shape.js';

/**
 * An arrow forked part of the way along: cut in two at a branch point, so
 * that another arrow can leave from the same spot.
 *
 * What was one arrow becomes the trunk, from its start into the branch point,
 * and the rest, from the branch point on to where it went — each an arrow of
 * its own attached to the dot, so the fork holds together wherever the dot
 * or the shapes at either end are moved, as any attached arrow does.
 */

/** How close to an end a fork may be, in world units: any closer, branch from the end instead. */
const NEAR_END = 4;

export interface ArrowFork {
  readonly junction: JunctionShape;
  /**
   * The arrow up to the fork, keeping its id, its start, its start's head and
   * its words — what it says is said of every branch — and running headless
   * into the dot.
   */
  readonly trunk: ArrowShape;
  /** The rest of the arrow, from the dot on, with the end, the end's head and the attachment it had. */
  readonly rest: ArrowShape;
}

/** The point on the arrow's line nearest `point`, with the run of its drawn points it lies on. */
function nearestOnArrow(
  points: readonly Vec2[],
  point: Point,
): { at: Vec2; run: number; distance: number } | null {
  let best: { at: Vec2; run: number; distance: number } | null = null;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const distance = Math.sqrt(pointSegmentDistanceSq([point.x, point.y], a, b));
    if (best && distance >= best.distance) continue;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const lengthSq = dx * dx + dy * dy;
    const t =
      lengthSq === 0
        ? 0
        : Math.max(0, Math.min(1, ((point.x - a[0]) * dx + (point.y - a[1]) * dy) / lengthSq));
    best = { at: [a[0] + dx * t, a[1] + dy * t], run: i, distance };
  }
  return best;
}

/**
 * The arrow forked at the point on its line nearest `point`: a branch point
 * there, and the arrow cut in two at it. Null when that point is at, or right
 * beside, either end, where there is nothing to fork.
 */
export function forkArrowAt(
  arrow: ArrowShape,
  point: Point,
  ids: { readonly junction: string; readonly rest: string },
): ArrowFork | null {
  const points = arrowRenderPoints(arrow);
  const nearest = nearestOnArrow(points, point);
  if (!nearest) return null;
  const { at, run } = nearest;
  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (
    Math.hypot(at[0] - first[0], at[1] - first[1]) < NEAR_END ||
    Math.hypot(at[0] - last[0], at[1] - last[1]) < NEAR_END
  ) {
    return null;
  }

  const junction = createJunction({
    id: ids.junction,
    centre: { x: at[0], y: at[1] },
    strokeColor: arrow.strokeColor,
    strokeWidth: arrow.strokeWidth,
    opacity: arrow.opacity,
    seed: arrow.seed,
    ...(arrow.scale !== undefined && { scale: arrow.scale }),
  });
  const fork = { x: at[0], y: at[1] };

  // An elbow line meets the dot square, on the side it comes from or goes
  // towards, as it meets any shape; any other line meets it in the middle.
  const attach = (towards: Vec2): ArrowBinding =>
    arrow.arrowType === 'elbow'
      ? elbowBindingAt(junction, fork, { x: towards[0], y: towards[1] }, 0)
      : junctionBinding(junction);

  const relative = (p: Vec2) => [p[0] - arrow.x, p[1] - arrow.y] as const;
  const before = points.slice(0, run);
  const after = points.slice(run);

  const trunk: ArrowShape = {
    ...arrow,
    points: [...before, at].map(relative),
    endArrowhead: 'none',
    endBinding: attach(before[before.length - 1]!),
  };
  const rest: ArrowShape = {
    ...arrow,
    id: ids.rest,
    points: [at, ...after].map(relative),
    startArrowhead: 'none',
    startBinding: attach(after[0]!),
    label: '',
    // A link belongs to the arrow that was clicked to set it: the trunk.
    link: null,
    seed: arrow.seed + 1,
  };
  return { junction, trunk, rest };
}
