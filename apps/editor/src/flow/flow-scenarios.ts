import {
  FLAKY_ERROR_RATE,
  findBreakingPoint,
  measureLoad,
  SLOW_FACTOR,
  withFaults,
  type FaultKind,
  type FlowChoices,
  type FlowGraph,
  type Shape,
  type SimFaults,
  type SimModel,
} from '@canvasflow/canvas-engine';
import { formatShortDate, type TranslationValues, type WordKey } from '../i18n';
import { flowShapeName } from './flow-names';
import { formatTimes } from './results-text';
import { sharesFromKept, type LoadSystem } from './useLoadTest';

/**
 * A scenario: a load test set up once — how much traffic, what is made to
 * fail, the arrows broken and the answers decisions are kept on — to be run
 * again any time, and what it found the last time it was.
 *
 * It keeps what is tried on the system, never how the system is built: the
 * boxes' settings stay the board's. Run again after they change, it says
 * whether the change made things better or worse.
 */

/** What is tried on the system: everything a scenario puts in place. */
export interface ScenarioSetup {
  /** How much traffic comes in, as a multiple of what the sources send. */
  readonly traffic: number;
  readonly faults: SimFaults;
  /** The arrows broken, by id. */
  readonly broken: ReadonlySet<string>;
  /** The answers decisions are kept on, by the decision's id. */
  readonly kept: FlowChoices;
}

export type ScenarioVerdict = 'breaks' | 'holds' | 'already' | 'no-traffic';

/** What a run of a scenario found. */
export interface ScenarioResult {
  /** At the scenario's traffic, the share of requests answered, 0–1. */
  readonly answered: number;
  /** At the scenario's traffic, how long the slowest 1 in 20 took, in milliseconds. */
  readonly p95Ms: number;
  /** Where it breaks with what the scenario makes fail. */
  readonly verdict: ScenarioVerdict;
  /** The traffic it breaks at, or holds up to; null for the rest. */
  readonly at: number | null;
  /** The box that gives way first, by shape id; null with none. */
  readonly firstOut: string | null;
  /** When it was found, in milliseconds since 1970. */
  readonly ranAt: number;
}

export type ScenarioChange = 'better' | 'worse' | 'same';

type Translate = (key: WordKey, values?: TranslationValues) => string;

/** How much more of the traffic answered counts as a change: half a percent. */
const ANSWERED_STEP = 0.005;

/** How much further the breaking point moves to count as a change, as a ratio. */
const BREAKING_STEP = 1.05;

/** The system with a scenario in place: what to run, and what to run it with. */
export function scenarioSystem(
  model: SimModel,
  graph: FlowGraph,
  setup: ScenarioSetup,
): LoadSystem {
  const faulted = withFaults(model, setup.faults);
  return {
    model: faulted.model,
    inputs: {
      traffic: setup.traffic,
      broken: setup.broken,
      down: faulted.down,
      shares: sharesFromKept(graph, setup.kept),
      seed: 1,
    },
  };
}

/** A scenario run on the system as it is built now. */
export function measureScenario(
  model: SimModel,
  graph: FlowGraph,
  setup: ScenarioSetup,
  ranAt: number,
): ScenarioResult {
  const system = scenarioSystem(model, graph, setup);
  const load = measureLoad(system.model, system.inputs);
  const point = findBreakingPoint(system.model, system.inputs);
  return {
    answered: load.answered,
    p95Ms: load.p95Ms,
    verdict: point.kind,
    at: point.kind === 'breaks' ? point.at : point.kind === 'holds' ? point.upTo : null,
    firstOut:
      point.kind === 'breaks' ? (point.holdingUp ?? point.outOfRoom[0]?.shapeId ?? null) : null,
    ranAt,
  };
}

/** How much traffic a result says the system takes, to set two side by side. */
function headroom(result: ScenarioResult): number | null {
  switch (result.verdict) {
    case 'breaks':
    case 'holds':
      return result.at;
    case 'already':
      return 0;
    case 'no-traffic':
      return null;
  }
}

/** Whether things went better or worse from one run to the next. */
export function compareResults(before: ScenarioResult, now: ScenarioResult): ScenarioChange {
  const answered = now.answered - before.answered;
  if (answered >= ANSWERED_STEP) return 'better';
  if (answered <= -ANSWERED_STEP) return 'worse';
  const was = headroom(before);
  const is = headroom(now);
  if (was === null || is === null || was === is) return 'same';
  if (was === 0) return is > 0 ? 'better' : 'same';
  if (is / was >= BREAKING_STEP) return 'better';
  if (was / Math.max(is, Number.MIN_VALUE) >= BREAKING_STEP) return 'worse';
  return 'same';
}

/** The same setup, written the same way whatever order it was put together in. */
export function setupKey(setup: ScenarioSetup): string {
  const faults = [...setup.faults]
    .filter(([, kinds]) => kinds.size > 0)
    .map(([id, kinds]) => `${id}:${[...kinds].sort().join(',')}`)
    .sort();
  const kept = [...setup.kept].map(([id, answer]) => `${id}=${answer}`).sort();
  return JSON.stringify([setup.traffic, faults, [...setup.broken].sort(), kept]);
}

export function sameSetup(a: ScenarioSetup, b: ScenarioSetup): boolean {
  return setupKey(a) === setupKey(b);
}

/** A fault's own words, as the box's What if list gives them. */
function faultWords(kind: FaultKind, t: Translate, locale: string): string {
  switch (kind) {
    case 'off':
      return t('flow.fault.off');
    case 'slow':
      return t('flow.fault.slow', { times: SLOW_FACTOR });
    case 'fewerCopies':
      return t('flow.fault.fewerCopies');
    case 'coldCache':
      return t('flow.fault.coldCache');
    case 'flaky':
      return t('flow.fault.flaky', {
        percent: new Intl.NumberFormat(locale, { style: 'percent' }).format(FLAKY_ERROR_RATE),
      });
  }
}

/** What a scenario tries, in a line: its traffic, what fails, what is broken and kept. */
export function describeSetup(
  setup: ScenarioSetup,
  shapesById: ReadonlyMap<string, Shape>,
  graph: FlowGraph,
  t: Translate,
  locale: string,
): string {
  const parts = [`${formatTimes(setup.traffic, locale)}×`];
  const tries: string[] = [];
  for (const [shapeId, kinds] of setup.faults) {
    const shape = shapesById.get(shapeId);
    if (!shape) continue;
    for (const kind of kinds) {
      tries.push(
        t('flow.scenarios.fault', {
          name: flowShapeName(shape, t),
          fault: faultWords(kind, t, locale),
        }),
      );
    }
  }
  const brokenHere = [...setup.broken].filter((id) => shapesById.has(id)).length;
  if (brokenHere > 0) tries.push(t('flow.broken', { count: brokenHere }));
  for (const [decisionId, key] of setup.kept) {
    const shape = shapesById.get(decisionId);
    if (!shape) continue;
    const answer = graph.decisions.get(decisionId)?.find((each) => each.key === key);
    const name = flowShapeName(shape, t);
    tries.push(
      answer?.label
        ? t('flow.scenarios.kept', { name, answer: answer.label })
        : t('flow.scenarios.keptWay', { name }),
    );
  }
  parts.push(...(tries.length > 0 ? tries : [t('flow.scenarios.nothingFails')]));
  return parts.join(' · ');
}

/** How many of the boxes and arrows a scenario names are no longer on the board. */
export function goneFrom(setup: ScenarioSetup, shapesById: ReadonlyMap<string, Shape>): number {
  const named = new Set([...setup.faults.keys(), ...setup.broken, ...setup.kept.keys()]);
  let gone = 0;
  for (const id of named) if (!shapesById.has(id)) gone++;
  return gone;
}

/** What a run found, in a line: how it did at its traffic, and where it breaks. */
export function resultLine(
  result: ScenarioResult,
  traffic: number,
  t: Translate,
  locale: string,
): string {
  const answered = t('flow.scenarios.atTraffic', {
    times: formatTimes(traffic, locale),
    answered: new Intl.NumberFormat(locale, {
      style: 'percent',
      maximumFractionDigits: 1,
    }).format(result.answered),
  });
  const times = formatTimes(result.at ?? 0, locale);
  const where =
    result.verdict === 'breaks'
      ? t('flow.scenarios.breaksAt', { times })
      : result.verdict === 'holds'
        ? t('flow.scenarios.holdsUpTo', { times })
        : result.verdict === 'already'
          ? t('flow.scenarios.failsAnyway')
          : t('flow.scenarios.noTraffic');
  return `${answered} · ${where}`;
}

/** When a run was, as a date. */
export function ranOn(result: ScenarioResult): string {
  return formatShortDate(new Date(result.ranAt));
}
