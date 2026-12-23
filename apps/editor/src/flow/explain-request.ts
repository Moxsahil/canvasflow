import {
  buildSimModel,
  findBreakingPoint,
  type BreakingPoint,
  type ComponentOverrides,
  type FlowGraph,
  type Shape,
  type SimFaults,
  type SimInputs,
  type SimModel,
  type SimTotals,
} from '@canvasflow/canvas-engine';
import {
  FLOW_EXPLAIN_MAX_ARROWS,
  FLOW_EXPLAIN_MAX_BOXES,
  FLOW_EXPLAIN_NAME_MAX,
  FLOW_EXPLAIN_SETTINGS,
  type FlowExplainBox,
  type FlowExplainBreaking,
  type FlowExplainKind,
  type FlowExplainLine,
  type FlowExplainRequest,
  type FlowExplainSetting,
} from '@canvasflow/types';
import { flowShapeName } from './flow-names';
import type { TranslationKey } from '../i18n';

/**
 * A load test put into words for the AI, and the changes it suggests put to
 * the test.
 *
 * The boxes go by short keys — `b1`, `b2` — rather than their ids, which are
 * long and mean nothing to the model; the keys are mapped back to the boxes
 * for whatever comes back. Only what the test is about is sent: the boxes
 * and arrows the flow runs along, each box's kind and settings, and what the
 * test found. Nothing else on the board goes.
 */

/** A request ready to send, and the way back from its keys to the boxes. */
export interface ExplainRequest {
  readonly request: FlowExplainRequest;
  readonly shapeOf: ReadonlyMap<string, string>;
}

interface ExplainInput {
  readonly boardId: string;
  readonly locale: string;
  readonly model: SimModel;
  readonly graph: FlowGraph;
  readonly shapesById: ReadonlyMap<string, Shape>;
  readonly traffic: number;
  /** How it is doing at that traffic. */
  readonly now: SimTotals | null;
  readonly designed: BreakingPoint;
  /** With what is made to fail; absent with nothing. */
  readonly tried: BreakingPoint | null;
  readonly faults: SimFaults;
  readonly broken: ReadonlySet<string>;
  readonly t: (key: TranslationKey) => string;
}

/** Of the engine's faults, those the request can carry. */
const FAULTS = ['off', 'slow', 'fewerCopies', 'coldCache', 'flaky'] as const;

export function explainRequest(input: ExplainInput): ExplainRequest | null {
  const { model, graph, shapesById, t } = input;
  const keyOf = new Map<string, string>();
  const shapeOf = new Map<string, string>();
  const boxes: FlowExplainBox[] = [];

  for (const node of model.nodes.values()) {
    if (!node.shapeId || node.role === 'outside') continue;
    if (boxes.length >= FLOW_EXPLAIN_MAX_BOXES) break;
    const key = `b${boxes.length + 1}`;
    keyOf.set(node.key, key);
    shapeOf.set(key, node.shapeId);
    const kind: FlowExplainKind =
      node.role === 'decision' ? 'decision' : node.role === 'junction' ? 'branch' : node.kind!;
    const box: FlowExplainBox = {
      key,
      name: flowShapeName(shapesById.get(node.shapeId), t).slice(0, FLOW_EXPLAIN_NAME_MAX),
      kind,
    };
    if (node.role === 'component') {
      const settings: Partial<Record<FlowExplainSetting | 'rate', number>> = {};
      for (const field of [...FLOW_EXPLAIN_SETTINGS, 'rate'] as const) {
        const value = node.settings[field];
        if (Number.isFinite(value)) settings[field] = value;
      }
      box.settings = settings;
    }
    boxes.push(box);
  }
  if (boxes.length === 0) return null;

  const arrows = graph.hops
    .filter((hop) => keyOf.has(hop.from) && keyOf.has(hop.to))
    .slice(0, FLOW_EXPLAIN_MAX_ARROWS)
    .map((hop) => {
      const label = hop.label.replace(/\s+/g, ' ').trim();
      return {
        from: keyOf.get(hop.from)!,
        to: keyOf.get(hop.to)!,
        ...(label ? { label: label.slice(0, FLOW_EXPLAIN_NAME_MAX) } : {}),
      };
    });

  const breaking = (point: BreakingPoint): FlowExplainBreaking => {
    const outOfRoom = (list: readonly { shapeId: string; at: number }[]) =>
      list
        .filter((box) => keyOf.has(box.shapeId))
        .map((box) => ({ box: keyOf.get(box.shapeId)!, at: box.at }));
    switch (point.kind) {
      case 'breaks': {
        const first = point.holdingUp && keyOf.get(point.holdingUp);
        return {
          kind: 'breaks',
          at: point.at,
          ...(first ? { first } : {}),
          outOfRoom: outOfRoom(point.outOfRoom),
        };
      }
      case 'holds':
        return { kind: 'holds', upTo: point.upTo, outOfRoom: outOfRoom(point.outOfRoom) };
      case 'already':
        return { kind: 'already', answered: point.answered };
      case 'no-traffic':
        return { kind: 'no-traffic' };
    }
  };

  const faults = [...input.faults]
    .filter(([shapeId, kinds]) => keyOf.has(shapeId) && kinds.size > 0)
    .map(([shapeId, kinds]) => ({
      box: keyOf.get(shapeId)!,
      faults: FAULTS.filter((fault) => kinds.has(fault)),
    }));

  const now = input.now;
  return {
    shapeOf,
    request: {
      boardId: input.boardId,
      locale: input.locale,
      boxes,
      arrows,
      traffic: input.traffic,
      now: {
        answered: now?.availability ?? 1,
        averageMs: Number.isFinite(now?.latencyMs) ? (now?.latencyMs ?? 0) : 0,
        p95Ms: Number.isFinite(now?.p95Ms) ? (now?.p95Ms ?? 0) : 0,
      },
      designed: breaking(input.designed),
      ...(input.tried
        ? {
            tried: {
              breaking: breaking(input.tried),
              faults,
              brokenArrows: input.broken.size,
            },
          }
        : {}),
    },
  };
}

/** A change the AI suggested, as the editor holds it: on a box, by its shape's id. */
export interface SuggestedFix {
  readonly shapeId: string;
  readonly setting: FlowExplainSetting;
  /** What the setting is now, as it was sent; null if it was not. */
  readonly from: number | null;
  readonly value: number;
  readonly text: string;
}

/** A suggested change from the stream, mapped back to its box; null if it names none sent. */
export function fixOf(line: FlowExplainLine, sent: ExplainRequest): SuggestedFix | null {
  if (line.t !== 'fix') return null;
  const shapeId = sent.shapeOf.get(line.box);
  if (!shapeId) return null;
  const from = sent.request.boxes.find((box) => box.key === line.box)?.settings?.[line.setting];
  return {
    shapeId,
    setting: line.setting,
    from: from ?? null,
    value: line.value,
    text: line.text,
  };
}

/** What a change was found to do, run on the system as designed. */
export interface FixTest {
  readonly point: BreakingPoint;
  /** It lets the system take more than it does now. */
  readonly helps: boolean;
}

/** How much traffic a breaking point says the system takes, to set two side by side. */
function headroom(point: BreakingPoint): number {
  switch (point.kind) {
    case 'breaks':
      return point.at;
    case 'holds':
      return point.upTo;
    default:
      return 0;
  }
}

/** How much further the breaking point has to move to count as help, as a ratio. */
const HELPS = 1.05;

/** The board's settings with these changes on top. */
export function withFixes(
  overrides: ComponentOverrides,
  fixes: readonly SuggestedFix[],
): ComponentOverrides {
  const next = new Map(overrides);
  for (const fix of fixes) {
    next.set(fix.shapeId, { ...next.get(fix.shapeId), [fix.setting]: fix.value });
  }
  return next;
}

/**
 * Each change run on the system as it is designed, on its own, and all of
 * them together: what each really does, whatever the AI expected.
 */
export function testFixes(input: {
  readonly graph: FlowGraph;
  readonly shapesById: ReadonlyMap<string, Shape>;
  readonly overrides: ComponentOverrides;
  readonly inputs: SimInputs;
  readonly baseline: BreakingPoint;
  readonly fixes: readonly SuggestedFix[];
}): { readonly each: readonly FixTest[]; readonly together: BreakingPoint | null } {
  const { graph, shapesById, overrides, inputs, baseline, fixes } = input;
  const run = (changes: readonly SuggestedFix[]) =>
    findBreakingPoint(buildSimModel(graph, shapesById, withFixes(overrides, changes)), inputs);
  const before = headroom(baseline);
  const each = fixes.map((fix) => {
    const point = run([fix]);
    const after = headroom(point);
    return { point, helps: before === 0 ? after > 0 : after / before >= HELPS };
  });
  // All of them at once — one can need another first: more copies of the
  // API do nothing while the database behind it is full — shown only where
  // that goes further than the best of them alone.
  if (fixes.length < 2) return { each, together: null };
  const together = run(fixes);
  const best = Math.max(before, ...each.map((test) => headroom(test.point)));
  return { each, together: best > 0 && headroom(together) / best < HELPS ? null : together };
}
