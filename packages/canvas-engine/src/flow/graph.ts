import { canBindTo } from '../shapes/arrow-binding.js';
import type { ArrowBinding, Shape } from '../shapes/shape.js';
import { hiddenShapeIds } from '../shapes/visibility.js';

/**
 * The board read as a flow: what travels where along its arrows.
 *
 * Every arrow with a head is a hop, from the end without the head to the end
 * with it. An arrow with heads at both ends is two hops, one each way, and a
 * line with no heads is not part of the flow at all — unless one of its ends
 * is a branch point: the trunk of a forked arrow runs into its fork without a
 * head, and carries the flow from its start on into the branches. Each end of a hop is the
 * shape it is attached to, or, where it is attached to nothing, a loose end of
 * its own: an arrow out of a box into empty space still carries something away
 * from the box, and one drawn from nowhere into a box still brings something
 * in.
 *
 * Read fresh from the shapes whenever they change. Nothing here is stored on
 * the board, so the flow is always the drawing as it stands, and a board made
 * before flows existed needs nothing done to it.
 */

/** What follows an arrow's id in the id of its hop the other way. */
export const FLOW_BACK_SUFFIX = ':back';

/** One way along one arrow. */
export interface FlowHop {
  /**
   * Unique in the graph: the arrow's id for the way its end head points, and
   * the arrow's id followed by `FLOW_BACK_SUFFIX` for the way its start head
   * points.
   */
  readonly id: string;
  readonly arrowId: string;
  /** The ends' keys in the graph: a shape's id, or a loose end's own key. */
  readonly from: string;
  readonly to: string;
  /** The shapes at either end, or null for a loose end. */
  readonly fromShapeId: string | null;
  readonly toShapeId: string | null;
  /** Whether the hop runs from the arrow's end back to its start. */
  readonly reversed: boolean;
}

export interface FlowGraph {
  /** In the order the arrows stand on the board, each arrow's way forward first. */
  readonly hops: readonly FlowHop[];
  /** The hops leaving each end, keyed by the end's key. */
  readonly outgoing: ReadonlyMap<string, readonly FlowHop[]>;
  /**
   * Where each wave starts: every end that something leaves and nothing
   * arrives at, and then one end of each loop that none of those lead into —
   * a ring of arrows has no beginning, so one is chosen for it: the end that
   * the first of its arrows in the board's order leaves from.
   */
  readonly sources: readonly string[];
}

/** The flow along the arrows among these shapes. */
export function buildFlowGraph(shapes: readonly Shape[]): FlowGraph {
  const hidden = hiddenShapeIds(shapes);
  const ends = new Map<string, Shape>();
  for (const shape of shapes) {
    if (!hidden.has(shape.id) && canBindTo(shape)) ends.set(shape.id, shape);
  }

  const hops: FlowHop[] = [];
  for (const shape of shapes) {
    if (shape.kind !== 'arrow' || hidden.has(shape.id)) continue;
    const start = attachedShapeId(shape.startBinding, ends);
    const end = attachedShapeId(shape.endBinding, ends);
    const headless = shape.endArrowhead === 'none' && shape.startArrowhead === 'none';
    const forked = [start, end].some((id) => id !== null && ends.get(id)?.kind === 'junction');
    const forward = shape.endArrowhead !== 'none' || (headless && forked);
    const back = shape.startArrowhead !== 'none';
    if (!forward && !back) continue;
    const startKey = start ?? `${shape.id}:start`;
    const endKey = end ?? `${shape.id}:end`;
    if (forward) {
      hops.push({
        id: shape.id,
        arrowId: shape.id,
        from: startKey,
        to: endKey,
        fromShapeId: start,
        toShapeId: end,
        reversed: false,
      });
    }
    if (back) {
      hops.push({
        id: shape.id + FLOW_BACK_SUFFIX,
        arrowId: shape.id,
        from: endKey,
        to: startKey,
        fromShapeId: end,
        toShapeId: start,
        reversed: true,
      });
    }
  }

  const outgoing = new Map<string, FlowHop[]>();
  const arrivals = new Set<string>();
  for (const hop of hops) {
    const leaving = outgoing.get(hop.from);
    if (leaving) leaving.push(hop);
    else outgoing.set(hop.from, [hop]);
    arrivals.add(hop.to);
  }

  const sources = [...outgoing.keys()].filter((key) => !arrivals.has(key));
  const reached = new Set<string>();
  walk(sources, outgoing, reached);
  for (const key of outgoing.keys()) {
    if (reached.has(key)) continue;
    sources.push(key);
    walk([key], outgoing, reached);
  }

  return { hops, outgoing, sources };
}

/**
 * The shape a bound end is attached to, if it is still on the board, still
 * shown and still a kind an arrow attaches to; otherwise the end is loose.
 */
function attachedShapeId(
  binding: ArrowBinding | null,
  ends: ReadonlyMap<string, Shape>,
): string | null {
  return binding && ends.has(binding.shapeId) ? binding.shapeId : null;
}

/** Add to `reached` every end these lead to along the hops, themselves included. */
function walk(
  from: readonly string[],
  outgoing: ReadonlyMap<string, readonly FlowHop[]>,
  reached: Set<string>,
): void {
  const stack = [...from];
  while (stack.length > 0) {
    const key = stack.pop()!;
    if (reached.has(key)) continue;
    reached.add(key);
    for (const hop of outgoing.get(key) ?? []) stack.push(hop.to);
  }
}
