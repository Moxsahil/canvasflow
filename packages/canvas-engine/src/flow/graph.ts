import { canBindTo } from '../shapes/arrow-binding.js';
import { arrowLabelOf } from '../shapes/arrow-label.js';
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
 * A diamond with more than one answer is a decision. Its arrows are its
 * answers, grouped by the words on them: every arrow saying "yes" is the one
 * answer yes, and an arrow with no words is an answer of its own. Each wave
 * takes one answer, down all of that answer's arrows, where any other shape
 * sends something down every arrow it has. Which answer is up to `FlowChoices`:
 * kept on one, or taking turns wave by wave.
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
  /** The words on its arrow, as written; empty for none. */
  readonly label: string;
}

/** One answer of a decision: the arrows out of it that say the same thing. */
export interface FlowAnswer {
  /**
   * What tells it from the decision's other answers: its words, without
   * capitals or extra spaces, or for an arrow with no words, the hop's id.
   */
  readonly key: string;
  /** Its words as written on the first of its arrows; empty for an arrow with none. */
  readonly label: string;
  readonly hops: readonly FlowHop[];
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
  /**
   * The decisions: each diamond with more than one answer, by its id, with its
   * answers in the order their first arrows stand in the graph.
   */
  readonly decisions: ReadonlyMap<string, readonly FlowAnswer[]>;
}

/**
 * An answer for each of some decisions, by the decision's id, as the answer's
 * key. A decision left out, or given a key it has no answer for, takes its
 * first answer.
 */
export type FlowChoices = ReadonlyMap<string, string>;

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
        label: arrowLabelOf(shape),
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
        label: arrowLabelOf(shape),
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

  const decisions = new Map<string, readonly FlowAnswer[]>();
  for (const [key, leaving] of outgoing) {
    if (ends.get(key)?.kind !== 'diamond') continue;
    const answers = answersOf(leaving);
    if (answers.length > 1) decisions.set(key, answers);
  }

  return { hops, outgoing, sources, decisions };
}

/** A decision's arrows grouped into its answers by their words. */
function answersOf(leaving: readonly FlowHop[]): FlowAnswer[] {
  const answers = new Map<string, { label: string; hops: FlowHop[] }>();
  for (const hop of leaving) {
    const words = hop.label.replace(/\s+/g, ' ').trim();
    const key = words === '' ? `#${hop.id}` : words.toLowerCase();
    const answer = answers.get(key);
    if (answer) answer.hops.push(hop);
    else answers.set(key, { label: words, hops: [hop] });
  }
  return [...answers].map(([key, { label, hops }]) => ({ key, label, hops }));
}

/** The answer a decision takes with these choices: the one chosen, or else its first. Null for no decision. */
export function decisionAnswer(
  graph: FlowGraph,
  choices: FlowChoices,
  decisionId: string,
): FlowAnswer | null {
  const answers = graph.decisions.get(decisionId);
  if (!answers) return null;
  const chosen = choices.get(decisionId);
  return answers.find((answer) => answer.key === chosen) ?? answers[0]!;
}

/**
 * The answer every decision takes on one round of the flow: the one it is kept
 * on, if it is kept on one, and otherwise its answers in turn — the first on
 * round 0, the next on round 1, and round again.
 */
export function choicesForRound(graph: FlowGraph, kept: FlowChoices, round: number): FlowChoices {
  const choices = new Map<string, string>();
  for (const [decisionId, answers] of graph.decisions) {
    const keptOn = kept.get(decisionId);
    const turn = answers[((round % answers.length) + answers.length) % answers.length]!;
    choices.set(decisionId, answers.some((answer) => answer.key === keptOn) ? keptOn! : turn.key);
  }
  return choices;
}

/**
 * What a click on a decision makes of the answers it is kept on: kept on the
 * answer after the one it takes on this round; and once it is kept on its
 * last, back to taking turns.
 */
export function withNextKept(
  graph: FlowGraph,
  kept: FlowChoices,
  decisionId: string,
  round: number,
): FlowChoices {
  const answers = graph.decisions.get(decisionId);
  if (!answers) return kept;
  const showing = decisionAnswer(graph, choicesForRound(graph, kept, round), decisionId)!;
  const index = answers.indexOf(showing);
  const next = new Map(kept);
  if (kept.has(decisionId) && index === answers.length - 1) next.delete(decisionId);
  else next.set(decisionId, answers[(index + 1) % answers.length]!.key);
  return next;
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
