import { segmentsIntersect } from '../geometry/segment.js';
import { descendantsOf, frameChain } from '../frames/membership.js';
import { rectsIntersect, shapeBounds } from './bounds.js';
import { shapeContainsPoint, shapeOutlineSegments } from './outline.js';
import { isFrame, type FrameShape, type Shape } from './shape.js';
import { hiddenShapeIds } from './visibility.js';

/** Where in the pile shapes are sent: all the way up or down, or one step. */
export type LayerMove = 'front' | 'forward' | 'backward' | 'back';

/** Whether two shapes lie over each other anywhere, so that which is on top shows. */
export function shapesOverlap(a: Shape, b: Shape): boolean {
  if (!rectsIntersect(shapeBounds(a), shapeBounds(b))) return false;
  const edgesA = shapeOutlineSegments(a);
  const edgesB = shapeOutlineSegments(b);
  // One wholly inside the other has no edges that cross.
  const startA = edgesA[0]?.[0];
  const startB = edgesB[0]?.[0];
  if (startA && shapeContainsPoint(b, startA[0], startA[1])) return true;
  if (startB && shapeContainsPoint(a, startB[0], startB[1])) return true;
  return edgesA.some((edge) => edgesB.some((other) => segmentsIntersect(edge, other)));
}

/** The shapes an arrange moves: those named, and everything standing in a frame among them. */
export function shapesMovedInLayers(
  shapes: readonly Shape[],
  ids: Iterable<string>,
): ReadonlySet<string> {
  const moving = new Set(ids);
  for (const shape of shapes) {
    if (!isFrame(shape) || !moving.has(shape.id)) continue;
    for (const member of descendantsOf(shape.id, shapes)) moving.add(member.id);
  }
  return moving;
}

/**
 * The board's ids, bottom first, once `moving` has been sent where `move`
 * says. `shapes` is the board as it is drawn, bottom first. Null when nothing
 * changes places.
 *
 * The shapes moved keep their order among themselves. A step goes past the
 * next shape that lies over or under one of them, rather than the next on the
 * board: passing one that is somewhere else entirely changes nothing anyone
 * can see, and on a full board that is most of them.
 *
 * What stands in a frame stops just above it on the way down. Under its own
 * frame it would be painted over by it.
 */
export function layerOrderAfter(
  shapes: readonly Shape[],
  moving: ReadonlySet<string>,
  move: LayerMove,
): string[] | null {
  const byId = new Map(shapes.map((shape) => [shape.id, shape]));
  const before = shapes.map((shape) => shape.id);
  const moved = before.filter((id) => moving.has(id));
  if (moved.length === 0) return null;
  const rest = before.filter((id) => !moving.has(id));

  let after: string[];
  if (move === 'front') after = [...rest, ...moved];
  else if (move === 'back') after = [...moved, ...rest];
  else {
    const past = nextOverlapping(shapes, moving, move, byId);
    if (past === -1) return null;
    const passes = (id: string, index: number) =>
      moving.has(id) && (move === 'forward' ? index < past : index > past);
    const group = before.filter(passes);
    after = before.filter((id, index) => !passes(id, index));
    const at = after.indexOf(before[past]!);
    after.splice(move === 'forward' ? at + 1 : at, 0, ...group);
  }

  after = withMembersAboveFrames(after, moved, byId);
  return after.every((id, index) => id === before[index]) ? null : after;
}

/** The index of the nearest shape a step goes past, or -1 when there is none. */
function nextOverlapping(
  shapes: readonly Shape[],
  moving: ReadonlySet<string>,
  move: 'forward' | 'backward',
  byId: ReadonlyMap<string, Shape>,
): number {
  const hidden = hiddenShapeIds(shapes);
  const step = move === 'forward' ? 1 : -1;
  const behind: Shape[] = [];
  for (let i = step === 1 ? 0 : shapes.length - 1; i >= 0 && i < shapes.length; i += step) {
    const shape = shapes[i]!;
    if (hidden.has(shape.id)) continue;
    if (moving.has(shape.id)) {
      behind.push(shape);
      continue;
    }
    const passed = behind.some(
      (each) =>
        !(move === 'backward' && framesAround(each, byId).some((f) => f.id === shape.id)) &&
        shapesOverlap(each, shape),
    );
    if (passed) return i;
  }
  return -1;
}

function framesAround(shape: Shape, byId: ReadonlyMap<string, Shape>): FrameShape[] {
  if (!shape.frameId) return [];
  return frameChain(shape, byId as ReadonlyMap<string, FrameShape>).filter(isFrame);
}

/** Every moved shape that ended up under its own frame, put back just above it. */
function withMembersAboveFrames(
  order: string[],
  moved: readonly string[],
  byId: ReadonlyMap<string, Shape>,
): string[] {
  const members = moved
    .map((id) => ({ id, frames: framesAround(byId.get(id)!, byId) }))
    .filter(({ frames }) => frames.length > 0)
    // The outermost first, so a frame is where it will stay before what
    // stands in it is measured against it.
    .sort((a, b) => a.frames.length - b.frames.length);
  const after = [...order];
  const lastAbove = new Map<string, string>();
  for (const { id } of members) {
    const frameId = byId.get(id)!.frameId!;
    if (after.indexOf(id) > after.indexOf(frameId)) continue;
    after.splice(after.indexOf(id), 1);
    after.splice(after.indexOf(lastAbove.get(frameId) ?? frameId) + 1, 0, id);
    lastAbove.set(frameId, id);
  }
  return after;
}
