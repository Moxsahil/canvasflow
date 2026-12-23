import { runSim, type SimInputs, type SimModel, type SimNode } from './simulate.js';

/**
 * A look over the system before it is run: what is bound to go wrong, or
 * would go wrong the moment anything did, said plainly enough to fix before
 * the first request goes in.
 */

export type SimFindingCode =
  /** Nothing sends requests in, so there is nothing to run. */
  | 'no-traffic'
  /** More is sent to a component than it can get through. */
  | 'over-capacity'
  /** One copy of a component, which every request goes through. */
  | 'single-point-of-failure'
  /** A component takes longer to answer than the one calling it will wait. */
  | 'timeout-too-short'
  /** A queue nothing reads from, which only ever fills. */
  | 'unread-queue';

export interface SimFinding {
  readonly code: SimFindingCode;
  /** A problem will go wrong as things stand; a warning is a risk. */
  readonly severity: 'problem' | 'warning';
  /** The box it is about; null for the system as a whole. */
  readonly shapeId: string | null;
  /** The box on the other end, for what is between two. */
  readonly otherShapeId?: string | null;
  /** The figure that is wrong — requests per second, or milliseconds — and what it should be within. */
  readonly value?: number;
  readonly limit?: number;
}

/** How long the system is run, in its own seconds, to see where its load settles. */
const SETTLE_S = 10;

/** How far past what it can take a component has to be asked before it is over capacity. */
const OVER = 1.001;

function isWorker(node: SimNode): boolean {
  return node.role === 'component' && !node.isSource;
}

/**
 * Whether any of the sources can still get a request to somewhere it ends
 * without going through `without`.
 */
function reachesAnEndWithout(model: SimModel, without: string): boolean {
  const seen = new Set<string>();
  const stack = [...model.nodes.values()]
    .filter((node) => node.isSource && node.key !== without)
    .map((node) => node.key);
  while (stack.length > 0) {
    const key = stack.pop()!;
    if (seen.has(key)) continue;
    seen.add(key);
    const node = model.nodes.get(key)!;
    if (node.outgoing.length === 0 && !node.isSource) return true;
    for (const hop of node.outgoing) {
      if (hop.to !== without) stack.push(hop.to);
    }
  }
  return false;
}

/** Everything found wrong with the system, problems first. */
export function checkDesign(model: SimModel, inputs: SimInputs): SimFinding[] {
  const findings: SimFinding[] = [];
  const sources = [...model.nodes.values()].filter(
    (node) => node.isSource && node.role === 'component',
  );
  const offered = sources.reduce((sum, node) => sum + node.settings.rate, 0) * inputs.traffic;
  if (offered <= 0) {
    findings.push({ code: 'no-traffic', severity: 'problem', shapeId: null });
    return findings;
  }

  // Where the load settles once the system has run a while, retries and all.
  const settled = runSim(model, inputs, SETTLE_S);
  for (const node of model.nodes.values()) {
    if (!isWorker(node)) continue;
    const now = settled.nodes.get(node.key)!;
    const capacity = node.settings.capacity * node.settings.replicas;
    if (now.load > OVER) {
      findings.push({
        code: 'over-capacity',
        severity: 'problem',
        shapeId: node.shapeId,
        value: now.arriving,
        limit: capacity,
      });
    }
  }

  for (const node of model.nodes.values()) {
    if (!isWorker(node) || node.kind === 'external') continue;
    if (node.settings.replicas <= 1 && !reachesAnEndWithout(model, node.key)) {
      findings.push({
        code: 'single-point-of-failure',
        severity: 'warning',
        shapeId: node.shapeId,
      });
    }
    if (node.kind === 'queue' && node.outgoing.length === 0) {
      findings.push({ code: 'unread-queue', severity: 'warning', shapeId: node.shapeId });
    }
  }

  for (const hop of model.hops) {
    const caller = model.nodes.get(hop.from);
    const callee = model.nodes.get(hop.to);
    if (!caller || !callee || caller.role !== 'component' || callee.role !== 'component') continue;
    if (callee.settings.latencyMs >= caller.settings.timeoutMs) {
      findings.push({
        code: 'timeout-too-short',
        severity: 'warning',
        shapeId: callee.shapeId,
        otherShapeId: caller.shapeId,
        value: callee.settings.latencyMs,
        limit: caller.settings.timeoutMs,
      });
    }
  }

  return [
    ...findings.filter((finding) => finding.severity === 'problem'),
    ...findings.filter((finding) => finding.severity === 'warning'),
  ];
}
