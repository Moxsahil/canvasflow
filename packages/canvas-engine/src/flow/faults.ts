import type { ComponentSettings } from './components.js';
import type { SimModel, SimNode } from './simulate.js';

/**
 * Things going wrong, tried on purpose to see what the rest of the system
 * does about it: a box turned off, slowed right down, with half its copies
 * gone, its cache emptied, or failing a share of what it is sent.
 *
 * A fault changes how a box behaves, never what it is set to: the system is
 * run on a copy of the model with the fault's settings in place, and the
 * box's own settings stay as they were, for when it is mended.
 */

export const FAULT_KINDS = ['off', 'slow', 'fewerCopies', 'coldCache', 'flaky'] as const;

export type FaultKind = (typeof FAULT_KINDS)[number];

/** The faults tried on each box, by its shape's id. */
export type SimFaults = ReadonlyMap<string, ReadonlySet<FaultKind>>;

/** How many times longer a slowed box takes over a request. */
export const SLOW_FACTOR = 10;

/** The share of requests a flaky box fails, at the least. */
export const FLAKY_ERROR_RATE = 0.2;

const NONE: ReadonlySet<string> = new Set();

/**
 * The faults that can be tried on a node: on a box that does work and is
 * sent its traffic — not where traffic starts — and only those that would
 * change something about it.
 */
export function faultsFor(node: SimNode): FaultKind[] {
  if (node.role !== 'component' || node.isSource || !node.shapeId) return [];
  const { settings } = node;
  const kinds: FaultKind[] = ['off'];
  if (settings.latencyMs > 0) kinds.push('slow');
  if (settings.replicas >= 2) kinds.push('fewerCopies');
  if (node.kind === 'cache' && settings.hitRate > 0) kinds.push('coldCache');
  if (settings.errorRate < FLAKY_ERROR_RATE) kinds.push('flaky');
  return kinds;
}

/** A box's settings with these faults in place. */
function faultedSettings(
  settings: ComponentSettings,
  kinds: ReadonlySet<FaultKind>,
): ComponentSettings {
  let next = settings;
  if (kinds.has('slow')) next = { ...next, latencyMs: next.latencyMs * SLOW_FACTOR };
  if (kinds.has('fewerCopies'))
    next = { ...next, replicas: Math.max(1, Math.floor(next.replicas / 2)) };
  if (kinds.has('coldCache')) next = { ...next, hitRate: 0 };
  if (kinds.has('flaky')) next = { ...next, errorRate: Math.max(next.errorRate, FLAKY_ERROR_RATE) };
  return next;
}

/** The system with its faults in: what to run it on, and what to tell the run. */
export interface FaultedSystem {
  readonly model: SimModel;
  /** The boxes turned off, by shape id: what the run is told is down. */
  readonly down: ReadonlySet<string>;
  /** Every box with a fault that does something, by shape id. */
  readonly faulted: ReadonlySet<string>;
}

/**
 * The model with these faults in place. A fault that cannot be tried on its
 * box — one no longer there, or one changed since so it would do nothing —
 * is left out; with nothing left, the model comes back as it was.
 */
export function withFaults(model: SimModel, faults: SimFaults): FaultedSystem {
  if (faults.size === 0) return { model, down: NONE, faulted: NONE };
  let nodes: Map<string, SimNode> | null = null;
  const down = new Set<string>();
  const faulted = new Set<string>();
  for (const [shapeId, kinds] of faults) {
    const node = model.nodes.get(shapeId);
    if (!node || node.shapeId !== shapeId) continue;
    const applied = new Set(faultsFor(node).filter((kind) => kinds.has(kind)));
    if (applied.size === 0) continue;
    faulted.add(shapeId);
    if (applied.has('off')) {
      down.add(shapeId);
      continue;
    }
    nodes ??= new Map(model.nodes);
    nodes.set(node.key, { ...node, settings: faultedSettings(node.settings, applied) });
  }
  return { model: nodes ? { ...model, nodes } : model, down, faulted };
}
