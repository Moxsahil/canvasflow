import type { Vec2 } from './segment.js';

/**
 * The curve a rounded line or a curved arrow is drawn along, as close-set
 * points: the same spline through its points the renderer draws, each span a
 * cubic whose handles point along the line from the point before to the point
 * after. `steps` is how many pieces each span is cut into.
 *
 * Two points or fewer have no curve to follow, and come back as they are.
 */
export function splineThrough(points: readonly Vec2[], steps: number): Vec2[] {
  if (points.length < 3) return [...points];
  const out: Vec2[] = [points[0]!];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[i + 2] ?? p2;
    const c1: Vec2 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Vec2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    for (let step = 1; step <= steps; step++) {
      const t = step / steps;
      const u = 1 - t;
      const a = u * u * u;
      const b = 3 * u * u * t;
      const c = 3 * u * t * t;
      const d = t * t * t;
      out.push([
        a * p1[0] + b * c1[0] + c * c2[0] + d * p2[0],
        a * p1[1] + b * c1[1] + c * c2[1] + d * p2[1],
      ]);
    }
  }
  return out;
}
