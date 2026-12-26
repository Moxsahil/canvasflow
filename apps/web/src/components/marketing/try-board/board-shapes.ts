import {
  DEFAULT_NOTE_SIZE,
  arrowsAffectedBy,
  bindingAt,
  bindingPointOf,
  bindingTargetAt,
  boundArrowPatches,
  createArrow,
  createDiamond,
  createEllipse,
  createFreehand,
  createGeo,
  createLine,
  createNote,
  createRectangle,
  elbowBindingAt,
  geoDefaultSize,
  isArrow,
  minNoteSize,
  withElbowRoute,
  type ArrowShape,
  type BindingHint,
  type Camera,
  type Shape,
  type ShapeUpdate,
} from '@canvasflow/canvas-engine';
import type { BoardStyle } from './board-style';
import type { Tool } from './board-tools';

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A press that moves less than this, in screen pixels, is a click rather than a drag. */
const CLICK_SLOP = 5;
/** What a click with a box tool puts down; a geo outline has proportions of its own. */
const CLICKED_BOX = [140, 88] as const;
/** How near a shape an arrow's end has to be, in screen pixels, to attach to it. */
const ATTACH_REACH = 16;
export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4;

export const newId = () =>
  `shape-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function toWorld(camera: Camera, screen: Point): Point {
  return { x: screen.x / camera.zoom + camera.x, y: screen.y / camera.zoom + camera.y };
}

/** The camera zoomed by `factor`, with the board under `anchor` staying put. */
export function zoomAt(camera: Camera, anchor: Point, factor: number): Camera {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, camera.zoom * factor));
  const held = toWorld(camera, anchor);
  return { x: held.x - anchor.x / zoom, y: held.y - anchor.y / zoom, zoom };
}

/**
 * The shape a drag with this tool makes, or null for a tool that makes none
 * that way. `path` is every point of the gesture, in board coordinates.
 */
export function drawnShape(
  tool: Tool,
  id: string,
  path: readonly Point[],
  style: BoardStyle,
  shapes: readonly Shape[],
  zoom: number,
): Shape | null {
  const start = path[0];
  const end = path[path.length - 1];
  if (!start || !end) return null;
  // One seed for the whole gesture, or a sketchy outline would jump about as
  // it is dragged out.
  const base = { ...style, id, seed: seedOf(id) };

  if (tool === 'freehand') {
    return createFreehand({
      ...base,
      x: start.x,
      y: start.y,
      points: path.map((point) => [point.x - start.x, point.y - start.y] as const),
    });
  }

  const clicked = Math.hypot(end.x - start.x, end.y - start.y) * zoom < CLICK_SLOP;
  const dragged = {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.max(1, Math.abs(end.x - start.x)),
    height: Math.max(1, Math.abs(end.y - start.y)),
  };

  if (tool === 'arrow' || tool === 'line') {
    if (clicked) return null;
    const points = [
      [0, 0],
      [end.x - start.x, end.y - start.y],
    ] as const;
    return tool === 'line'
      ? createLine({ ...base, x: start.x, y: start.y, points })
      : settled(
          attachedAt(createArrow({ ...base, x: start.x, y: start.y, points }), shapes, zoom),
          shapes,
        );
  }

  if (tool === 'note') {
    const note = createNote({
      id,
      seed: base.seed,
      ...dragged,
      strokeColor: style.strokeColor,
      opacity: style.opacity,
      fontFamily: style.fontFamily,
      fillColor: style.noteColor,
      fontSize: style.noteFontSize,
      textAlign: style.noteTextAlign,
    });
    const smallest = minNoteSize(note);
    const width = clicked ? DEFAULT_NOTE_SIZE : Math.max(smallest, dragged.width);
    const height = clicked ? DEFAULT_NOTE_SIZE : Math.max(smallest, dragged.height);
    return {
      ...note,
      x: clicked ? start.x - width / 2 : end.x < start.x ? start.x - width : start.x,
      y: clicked ? start.y - height / 2 : end.y < start.y ? start.y - height : start.y,
      width,
      height,
    };
  }

  const [width, height] = tool === 'geo' ? geoDefaultSize(style.geo) : CLICKED_BOX;
  const box = clicked
    ? { x: start.x - width / 2, y: start.y - height / 2, width, height }
    : dragged;
  switch (tool) {
    case 'rectangle':
      return createRectangle({ ...base, ...box });
    case 'diamond':
      return createDiamond({ ...base, ...box });
    case 'ellipse':
      return createEllipse({ ...base, ...box });
    case 'geo':
      return createGeo({ ...base, ...box });
    default:
      return null;
  }
}

/** The arrow with each end attached to the shape it is on, if it is on one. */
function attachedAt(arrow: ArrowShape, shapes: readonly Shape[], zoom: number): ArrowShape {
  const reach = ATTACH_REACH / zoom;
  const start = endOf(arrow, 0);
  const end = endOf(arrow, arrow.points.length - 1);
  const from = bindingTargetAt(shapes, start, reach, arrow.id);
  const to = bindingTargetAt(shapes, end, reach, arrow.id);
  // Both ends on one shape is an arrow drawn across it, not from it to itself.
  if (from && to && from.id === to.id) return arrow;
  const bind = arrow.arrowType === 'elbow' ? elbowBindingAt : bindingAt;
  return {
    ...arrow,
    startBinding: from ? bind(from, start, end, reach) : null,
    endBinding: to ? bind(to, end, start, reach) : null,
  };
}

/** The same for one end dragged somewhere new; the other keeps hold of what it had. */
export function reattached(
  arrow: ArrowShape,
  index: number,
  shapes: readonly Shape[],
  zoom: number,
): ArrowShape {
  const last = arrow.points.length - 1;
  const elbow = arrow.arrowType === 'elbow';
  // A bend is placed by hand, and an arrow that has one attaches to nothing.
  if ((!elbow && last !== 1) || (index !== 0 && index !== last)) return arrow;
  const reach = ATTACH_REACH / zoom;
  const point = endOf(arrow, index);
  const target = bindingTargetAt(shapes, point, reach, arrow.id);
  const held = index === 0 ? arrow.endBinding : arrow.startBinding;
  const bind = elbow ? elbowBindingAt : bindingAt;
  const binding =
    target && target.id !== held?.shapeId
      ? bind(target, point, endOf(arrow, index === 0 ? last : 0), reach)
      : null;
  return index === 0 ? { ...arrow, startBinding: binding } : { ...arrow, endBinding: binding };
}

/** The arrow drawn to what it is attached to, and routed if it is an elbow one. */
export function settled(arrow: ArrowShape, shapes: readonly Shape[]): ArrowShape {
  const board = byId(shapes);
  if (arrow.arrowType === 'elbow' && !arrow.routeFixed) return withElbowRoute(arrow, board);
  const [patch] = boundArrowPatches([arrow], board);
  return patch ? { ...arrow, ...patch } : arrow;
}

/** The shape an arrow's end would attach to if let go now, and where. */
export function hintFor(
  shape: Shape | null | undefined,
  index: number,
  shapes: readonly Shape[],
): BindingHint | null {
  if (!shape || !isArrow(shape)) return null;
  const binding = index === 0 ? shape.startBinding : shape.endBinding;
  const point = binding && bindingPointOf(binding, byId(shapes));
  return binding && point ? { shapeId: binding.shapeId, point } : null;
}

function endOf(arrow: ArrowShape, index: number): Point {
  const [x, y] = arrow.points[index]!;
  return { x: arrow.x + x, y: arrow.y + y };
}

/** The changes that move these shapes, and keep the arrows attached to them attached. */
export function moveUpdates(
  shapes: readonly Shape[],
  ids: ReadonlySet<string>,
  dx: number,
  dy: number,
): ShapeUpdate[] {
  return followed(
    shapes,
    shapes
      .filter(({ id }) => ids.has(id))
      .map(({ id, x, y }) => ({ id, patch: { x: x + dx, y: y + dy } })),
  );
}

/** These changes, with the ones they mean for the arrows attached to what they change. */
export function followed(shapes: readonly Shape[], changes: readonly ShapeUpdate[]): ShapeUpdate[] {
  const updates = new Map(changes.map(({ id, patch }) => [id, patch]));
  const changed = withUpdates(shapes, changes);
  const arrows = arrowsAffectedBy(changed, new Set(updates.keys()));
  for (const { id, ...patch } of boundArrowPatches(arrows, byId(changed))) {
    updates.set(id, { ...updates.get(id), ...patch } as Partial<Shape>);
  }
  return [...updates].map(([id, patch]) => ({ id, patch }));
}

/** The shapes as they would be with these changes made. */
export function withUpdates(shapes: readonly Shape[], updates: readonly ShapeUpdate[]): Shape[] {
  const patches = new Map(updates.map(({ id, patch }) => [id, patch]));
  return shapes.map((shape) => {
    const patch = patches.get(shape.id);
    return patch ? ({ ...shape, ...patch } as Shape) : shape;
  });
}

export function byId(shapes: readonly Shape[]): Map<string, Shape> {
  return new Map(shapes.map((shape) => [shape.id, shape]));
}

function seedOf(id: string): number {
  let seed = 7;
  for (const letter of id) seed = (seed * 31 + letter.charCodeAt(0)) % 2147483647;
  return seed;
}
