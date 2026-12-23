import type { DiagramUsage } from './diagrams.js';

/**
 * A load test's results explained by the AI: what the editor sends — the
 * system as it is drawn and set up, and what the test found — and what comes
 * back, in plain words, with changes to try.
 *
 * The AI suggests; it never measures. Every change it suggests is a single
 * setting on a single box, so the editor can run the system again with it in
 * place and show what it really does.
 */

/** The settings a suggested change may touch: what a box can be given more of, or less. */
export const FLOW_EXPLAIN_SETTINGS = [
  'capacity',
  'replicas',
  'latencyMs',
  'timeoutMs',
  'retries',
  'hitRate',
  'queueLimit',
  'errorRate',
] as const;

export type FlowExplainSetting = (typeof FLOW_EXPLAIN_SETTINGS)[number];

/** The values a suggested change may set each setting to, inclusive. */
export const FLOW_EXPLAIN_BOUNDS: Readonly<
  Record<FlowExplainSetting, { min: number; max: number; whole: boolean }>
> = {
  capacity: { min: 1, max: 1_000_000, whole: false },
  replicas: { min: 1, max: 100, whole: true },
  latencyMs: { min: 0, max: 60_000, whole: false },
  timeoutMs: { min: 1, max: 600_000, whole: false },
  retries: { min: 0, max: 5, whole: true },
  hitRate: { min: 0, max: 0.99, whole: false },
  queueLimit: { min: 0, max: 1_000_000, whole: true },
  errorRate: { min: 0, max: 1, whole: false },
};

/** What a box is, as the load test reads it. */
export const FLOW_EXPLAIN_KINDS = [
  'client',
  'gateway',
  'service',
  'cache',
  'queue',
  'database',
  'external',
  'decision',
  'branch',
] as const;

export type FlowExplainKind = (typeof FLOW_EXPLAIN_KINDS)[number];

/** The most boxes and arrows sent, and the longest a name may run. */
export const FLOW_EXPLAIN_MAX_BOXES = 80;
export const FLOW_EXPLAIN_MAX_ARROWS = 200;
export const FLOW_EXPLAIN_NAME_MAX = 80;

/** How many of each kind of line an explanation holds at most. */
export const FLOW_EXPLAIN_MAX_WHY = 5;
export const FLOW_EXPLAIN_MAX_FIXES = 3;
export const FLOW_EXPLAIN_MAX_IDEAS = 2;
/** The longest any one line's words run, in characters. */
export const FLOW_EXPLAIN_TEXT_MAX = 400;

/** The faults a box can be made to fail with, as the load test names them. */
export const FLOW_EXPLAIN_FAULTS = ['off', 'slow', 'fewerCopies', 'coldCache', 'flaky'] as const;

export interface FlowExplainBox {
  /** A short key the request names it by: `b1`, `b2`… */
  key: string;
  name: string;
  kind: FlowExplainKind;
  /** Its settings, for a box that does work; a decision or branch point has none. */
  settings?: Partial<Record<FlowExplainSetting | 'rate', number>>;
  /** How much of what it can do it is asked for at the traffic sent now: 1 is all of it. */
  load?: number;
}

export interface FlowExplainArrow {
  from: string;
  to: string;
  label?: string;
}

/** Where the system breaks, as the editor found it. */
export type FlowExplainBreaking =
  | {
      kind: 'breaks';
      /** As a multiple of the traffic set to come in. */
      at: number;
      /** The box that gives way first, by key. */
      first?: string;
      /** Boxes and the traffic each runs out of room at, soonest first. */
      outOfRoom: Array<{ box: string; at: number }>;
    }
  | { kind: 'holds'; upTo: number; outOfRoom: Array<{ box: string; at: number }> }
  | { kind: 'already'; answered: number }
  | { kind: 'no-traffic' };

export interface FlowExplainRequest {
  boardId: string;
  /** The language the editor is in, which the explanation is written in. */
  locale: string;
  boxes: FlowExplainBox[];
  arrows: FlowExplainArrow[];
  /** The traffic sent now, as a multiple of what is set to come in. */
  traffic: number;
  /** How it is doing at that traffic. */
  now: { answered: number; averageMs: number; p95Ms: number };
  /** Where it breaks as it is designed. */
  designed: FlowExplainBreaking;
  /** What is made to fail on purpose, and where it breaks with that; absent with none. */
  tried?: {
    breaking: FlowExplainBreaking;
    faults: Array<{ box: string; faults: Array<(typeof FLOW_EXPLAIN_FAULTS)[number]> }>;
    brokenArrows: number;
  };
}

/** A line of the explanation, as the gateway passes it on. */
export type FlowExplainLine =
  /** A sentence of why it breaks where it does. */
  | { t: 'why'; text: string }
  /** One setting on one box to change, said in words. */
  | { t: 'fix'; box: string; setting: FlowExplainSetting; value: number; text: string }
  /** Something that needs drawing to try: a cache, a queue, another path. */
  | { t: 'idea'; text: string };

export type FlowExplainFailure = 'refused' | 'empty' | 'busy' | 'unavailable';

/** The last line of the stream: how it went, and the month's count. */
export interface FlowExplainEnd {
  t: 'end';
  ok: boolean;
  usage: DiagramUsage;
  reason?: FlowExplainFailure;
}

/** Whether a value is one a suggested change may set a setting to. */
export function isFlowExplainValue(setting: FlowExplainSetting, value: unknown): value is number {
  const bounds = FLOW_EXPLAIN_BOUNDS[setting];
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= bounds.min &&
    value <= bounds.max &&
    (!bounds.whole || Number.isInteger(value))
  );
}
