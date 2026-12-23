import type { Point, Rect } from '../math.js';
import { shapeScale, type ArrowBinding, type JunctionShape } from './shape.js';
import { resolveBaseStyle, type BaseStyleInput } from './style.js';

/**
 * A branch point: the dot an arrow forks at. See `JunctionShape`.
 */

/** A branch point's width at 1:1, on an arrow of the thinnest stroke. */
export const JUNCTION_SIZE = 10;

/** How wide a branch point is, at 1:1, on an arrow of this stroke: a good deal wider than the line. */
export function junctionSizeFor(strokeWidth: number): number {
  return Math.max(JUNCTION_SIZE, strokeWidth * 4);
}

export function createJunction(
  input: BaseStyleInput & {
    id: string;
    /** The middle of the dot. */
    centre: Point;
    /** Its width on the board; by default `junctionSizeFor` its stroke, at its scale. */
    size?: number;
  },
): JunctionShape {
  const style = resolveBaseStyle(input);
  const size = input.size ?? junctionSizeFor(style.strokeWidth) * shapeScale(style);
  return {
    kind: 'junction',
    id: input.id,
    x: input.centre.x - size / 2,
    y: input.centre.y - size / 2,
    width: size,
    height: size,
    ...style,
    // A dot is its stroke colour all through, never filled with another.
    fillColor: null,
    fillStyle: 'solid',
    rotation: 0,
  };
}

export function junctionBounds(shape: JunctionShape): Rect {
  return { x: shape.x, y: shape.y, width: shape.width, height: shape.height };
}

/**
 * How a line other than an elbow attaches to a branch point: to its very
 * middle, so every line into and out of it meets at one spot under the dot.
 */
export function junctionBinding(shape: JunctionShape): ArrowBinding {
  return { shapeId: shape.id, anchor: { x: 0.5, y: 0.5 }, precise: true };
}

/** The middle of a branch point, where its arrows meet. */
export function junctionCentre(shape: JunctionShape): Point {
  return { x: shape.x + shape.width / 2, y: shape.y + shape.height / 2 };
}
