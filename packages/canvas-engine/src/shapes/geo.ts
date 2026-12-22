import type { Rect } from '../math.js';
import { newShapeTextFields, type ShapeTextInput } from './shape-text.js';
import type { GeoKind, GeoShape } from './shape.js';
import { resolveBaseStyle, type BaseStyleInput, type Edges } from './style.js';

export function createGeo(
  input: BaseStyleInput &
    ShapeTextInput & {
      id: string;
      geo: GeoKind;
      x: number;
      y: number;
      width: number;
      height: number;
      edges?: Edges;
      flipX?: boolean;
      flipY?: boolean;
    },
): GeoShape {
  return {
    kind: 'geo',
    id: input.id,
    geo: input.geo,
    x: input.x,
    y: input.y,
    width: input.width,
    height: input.height,
    edges: input.edges ?? 'sharp',
    // Written only when set, as an image's are.
    ...(input.flipX === true && { flipX: true }),
    ...(input.flipY === true && { flipY: true }),
    ...resolveBaseStyle(input),
    ...newShapeTextFields(input),
  };
}

export function geoBounds(s: GeoShape): Rect {
  return {
    x: s.x,
    y: s.y,
    width: s.width,
    height: s.height,
  };
}
