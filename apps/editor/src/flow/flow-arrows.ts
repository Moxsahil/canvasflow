import {
  arrowFlowPath,
  arrowLabelLayout,
  DEFAULT_STROKE_COLOR,
  pointSegmentDistance,
  strokeColorFor,
  type ArrowShape,
  type FlowGraph,
  type FlowPath,
  type Rect,
  type Shape,
} from '@canvasflow/canvas-engine';
import type { Point } from '../machine/tool-machine.types';

/**
 * The arrows a flow runs along, as the flow layer draws them and a press
 * finds them: each arrow's measured path and the box its words sit in.
 */

/** The speeds the flow can run at, slowest first; 1 is normal. */
export const FLOW_SPEEDS = [0.5, 1, 2, 4] as const;

export type FlowSpeed = (typeof FLOW_SPEEDS)[number];

/**
 * How far from an arrow's line a press may land, in screen pixels, and still
 * break it: a mouse lands where it is aimed, a finger or a pen's broad end
 * covers more.
 */
export const FLOW_REACH_MOUSE = 10;
export const FLOW_REACH_COARSE = 22;

/** An arrow the flow runs along. */
export interface FlowArrow {
  readonly shape: ArrowShape;
  readonly path: FlowPath;
  /** Where its words sit, which a press on counts as a press on the arrow. */
  readonly labelBox: Rect | null;
}

/** Every arrow in the graph, by id, measured once. */
export function flowArrows(
  graph: FlowGraph,
  shapesById: ReadonlyMap<string, Shape>,
): Map<string, FlowArrow> {
  const arrows = new Map<string, FlowArrow>();
  for (const hop of graph.hops) {
    if (arrows.has(hop.arrowId)) continue;
    const shape = shapesById.get(hop.arrowId);
    if (shape?.kind !== 'arrow') continue;
    arrows.set(hop.arrowId, {
      shape,
      path: arrowFlowPath(shape),
      labelBox: arrowLabelLayout(shape)?.box ?? null,
    });
  }
  return arrows;
}

/**
 * The arrow a press at `point` is on: the one whose line is nearest, within
 * `reach` world units of it, or whose words the press landed on. Null when the
 * press is on none of them.
 */
export function flowArrowAt(
  arrows: ReadonlyMap<string, FlowArrow>,
  point: Point,
  reach: number,
): string | null {
  const p = [point.x, point.y] as const;
  let nearest: string | null = null;
  let nearestDistance = reach;
  for (const [id, { path, labelBox }] of arrows) {
    if (
      labelBox &&
      point.x >= labelBox.x &&
      point.x <= labelBox.x + labelBox.width &&
      point.y >= labelBox.y &&
      point.y <= labelBox.y + labelBox.height
    ) {
      return id;
    }
    const { points } = path;
    for (let i = 1; i < points.length; i++) {
      const distance = pointSegmentDistance(p, points[i - 1]!, points[i]!);
      if (distance <= nearestDistance) {
        nearest = id;
        nearestDistance = distance;
      }
    }
  }
  return nearest;
}

/**
 * The colour a packet is drawn in: the colour of the shape it is heading
 * for, so what arrives at the red box is red. A shape in the default ink has
 * no colour of its own to give, and neither does an end attached to nothing;
 * the packet then takes its arrow's colour, and failing that the accent.
 */
export function packetColor(
  target: Shape | undefined,
  arrow: Shape | undefined,
  accent: string,
  darkMode: boolean,
): string {
  for (const shape of [target, arrow]) {
    const colour = shape?.strokeColor;
    if (colour && colour !== DEFAULT_STROKE_COLOR && colour !== 'transparent') {
      return strokeColorFor(colour, darkMode);
    }
  }
  return accent;
}
