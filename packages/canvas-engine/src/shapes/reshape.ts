import {
  GEO_KINDS,
  isGeoKind,
  type DiamondShape,
  type EllipseShape,
  type GeoKind,
  type GeoShape,
  type RectangleShape,
  type TextContainerShape,
} from './shape.js';
import type { Edges } from './style.js';

/**
 * Every outline a box-like shape can be turned into: the three boxes with
 * kinds of their own, and every geo outline. In the order they are offered.
 */
export type BoxOutline = 'rectangle' | 'diamond' | 'ellipse' | GeoKind;

export const BOX_OUTLINES: readonly BoxOutline[] = [
  'rectangle',
  'diamond',
  'ellipse',
  ...GEO_KINDS,
];

export function isBoxOutline(value: unknown): value is BoxOutline {
  return value === 'rectangle' || value === 'diamond' || value === 'ellipse' || isGeoKind(value);
}

/** The outline a box-like shape is drawn as. */
export function boxOutlineOf(shape: TextContainerShape): BoxOutline {
  return shape.kind === 'geo' ? shape.geo : shape.kind;
}

/**
 * The same shape drawn as another outline: a box turned into a cloud, a
 * triangle into an ellipse.
 *
 * Everything but the outline is kept — its id, so arrows and comments stay
 * attached and it stays selected; where it stands and how big it is; its
 * colours, line and look; its words and their type; its frame, link, lock and
 * visibility. Its corners carry over where both outlines have them, and come
 * from `edges` — what the panel would draw a new shape with — where the old
 * one had none. A geo outline turned into another keeps its mirroring.
 *
 * Returns the shape itself when it is already that outline.
 */
export function reshapeBox(
  shape: TextContainerShape,
  outline: BoxOutline,
  edges: Edges,
): TextContainerShape {
  if (boxOutlineOf(shape) === outline) return shape;

  // What every box shares, without what belongs to one kind of outline.
  const common: Record<string, unknown> = { ...shape };
  for (const key of ['kind', 'edges', 'geo', 'flipX', 'flipY']) delete common[key];
  const keptEdges = shape.kind === 'ellipse' ? edges : shape.edges;

  switch (outline) {
    case 'ellipse':
      return { ...common, kind: 'ellipse' } as unknown as EllipseShape;
    case 'rectangle':
      return { ...common, kind: 'rectangle', edges: keptEdges } as unknown as RectangleShape;
    case 'diamond':
      return { ...common, kind: 'diamond', edges: keptEdges } as unknown as DiamondShape;
    default:
      return {
        ...common,
        kind: 'geo',
        geo: outline,
        edges: keptEdges,
        ...(shape.kind === 'geo' && shape.flipX === true && { flipX: true }),
        ...(shape.kind === 'geo' && shape.flipY === true && { flipY: true }),
      } as unknown as GeoShape;
  }
}
