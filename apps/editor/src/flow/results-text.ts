import type { BreakingPoint, Shape, SimTotals } from '@canvasflow/canvas-engine';
import type { TranslationValues, WordKey } from '../i18n';
import { flowShapeName } from './flow-names';

/**
 * What the load test's results say, in words: shown in the results panel,
 * and copied as plain text to paste anywhere.
 */

type Translate = (key: WordKey, values?: TranslationValues) => string;

/** How many boxes are named after the one that runs out of room first. */
export const NAMED_AFTER = 2;

export interface Verdict {
  /** What the system takes: where it breaks, that it holds, or that it fails regardless. */
  readonly headline: string;
  /** The same in requests a second, or why it fails regardless. */
  readonly detail: string | null;
  /** The box that gives way first, and the ones after it, as they read. */
  readonly boxes: ReadonlyArray<{ readonly shapeId: string; readonly words: string }>;
}

/** A multiple of the traffic, to two figures: 3.2, 15, 0.3. */
export function formatTimes(times: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumSignificantDigits: 2 }).format(times);
}

/** A rate, to two figures and grouped: 640, 1,500. */
function formatRate(rate: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumSignificantDigits: 2 }).format(rate);
}

/** A breaking point in words. */
export function verdictOf(
  point: BreakingPoint,
  shapesById: ReadonlyMap<string, Shape>,
  t: Translate,
  locale: string,
): Verdict {
  const name = (shapeId: string) => flowShapeName(shapesById.get(shapeId), t);
  switch (point.kind) {
    case 'no-traffic':
      return { headline: t('flow.check.noTraffic'), detail: null, boxes: [] };
    case 'already':
      return {
        headline: t('flow.results.already'),
        detail: t('flow.results.alreadyWhy', {
          percent: new Intl.NumberFormat(locale, {
            style: 'percent',
            maximumFractionDigits: 1,
          }).format(point.answered),
        }),
        boxes: [],
      };
    case 'holds':
      return {
        headline: t('flow.results.holdsUpTo', { times: formatTimes(point.upTo, locale) }),
        detail: t('flow.results.perSecond', { rate: formatRate(point.offered, locale) }),
        boxes: point.outOfRoom.slice(0, NAMED_AFTER).map((box) => ({
          shapeId: box.shapeId,
          words: t('flow.results.outAt', {
            name: name(box.shapeId),
            times: formatTimes(box.at, locale),
          }),
        })),
      };
    case 'breaks': {
      const first = point.holdingUp ?? point.outOfRoom[0]?.shapeId ?? null;
      const after = point.outOfRoom.filter((box) => box.shapeId !== first).slice(0, NAMED_AFTER);
      return {
        headline: t('flow.results.breaksAt', { times: formatTimes(point.at, locale) }),
        detail: t('flow.results.perSecond', { rate: formatRate(point.offered, locale) }),
        boxes: [
          ...(first
            ? [{ shapeId: first, words: t('flow.results.firstOut', { name: name(first) }) }]
            : []),
          ...after.map((box) => ({
            shapeId: box.shapeId,
            words: t('flow.results.then', {
              name: name(box.shapeId),
              times: formatTimes(box.at, locale),
            }),
          })),
        ],
      };
    }
  }
}

interface ResultsTextOptions {
  readonly designed: BreakingPoint;
  /** With what was made to fail, when anything was. */
  readonly tried: BreakingPoint | null;
  /** How the system is doing right now, at the traffic sent in. */
  readonly now: SimTotals | null;
  readonly traffic: number;
  /** The name of the scenario being run, if one is and nothing has been changed since. */
  readonly scenario?: string | null;
  readonly shapesById: ReadonlyMap<string, Shape>;
  readonly t: Translate;
  readonly locale: string;
}

/** The results as plain text, a line a thought, to paste anywhere. */
export function resultsText({
  designed,
  tried,
  now,
  traffic,
  scenario = null,
  shapesById,
  t,
  locale,
}: ResultsTextOptions): string {
  const lineOf = (verdict: Verdict) =>
    [verdict.headline, verdict.detail].filter((part): part is string => Boolean(part)).join(' · ');
  const lines = [
    scenario ? `${t('flow.results.textTitle')} · ${scenario}` : t('flow.results.textTitle'),
  ];

  const plan = verdictOf(designed, shapesById, t, locale);
  lines.push(tried ? `${t('flow.results.designed')}: ${lineOf(plan)}` : lineOf(plan));
  if (plan.boxes.length > 0) lines.push(plan.boxes.map((box) => box.words).join(' · '));
  if (tried) {
    const what = verdictOf(tried, shapesById, t, locale);
    lines.push(`${t('flow.results.tried')}: ${lineOf(what)}`);
    if (what.boxes[0]) lines.push(what.boxes[0].words);
  }

  if (now) {
    const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
    lines.push(
      t('flow.results.rightNow', {
        times: formatTimes(traffic, locale),
        answered: new Intl.NumberFormat(locale, {
          style: 'percent',
          maximumFractionDigits: 1,
        }).format(now.availability),
        average: whole.format(now.latencyMs),
        slowest: whole.format(now.p95Ms),
      }),
    );
  }
  lines.push(t('flow.results.line'));
  return lines.join('\n');
}
