import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react';
import { formatLocale, useT, type WordKey } from '../i18n';
import {
  HISTORY_SECONDS,
  STEPS_PER_POINT,
  type LoadHistoryStore,
  type LoadMark,
  type LoadMarkKind,
  type LoadPoint,
} from './load-history';
import { formatTimes } from './results-text';

/** How tall each chart is, in pixels. */
const HEIGHT = 36;

/** Room above and below a line, so it is not cut where it touches the edge. */
const PAD = 2;

/** How wide the charts are until they have been measured: the panel's width, less its padding. */
const START_WIDTH = 292;

/** The steps the charts span. */
const SPAN = HISTORY_SECONDS * STEPS_PER_POINT;

/** What each kind of mark is called; a change of traffic says what to. */
const MARK_WORDS = {
  spike: 'flow.results.mark.spike',
  fault: 'flow.results.mark.fault',
  repair: 'flow.results.mark.repair',
} as const satisfies Record<Exclude<LoadMarkKind, 'traffic'>, WordKey>;

/** How far apart two marks' names have to be to both be shown, as a share of the width. */
const NAME_ROOM = 0.24;

interface LoadTimelineProps {
  history: LoadHistoryStore;
}

/**
 * The last minute of the load test as two small charts, one over the other
 * on the same time: how much came back answered, and how slow the slowest
 * one in twenty was. A dashed line marks each thing done to the system, with
 * its name above where there is room; pointing anywhere reads out that
 * second, its marks and both figures.
 */
export function LoadTimeline({ history }: LoadTimelineProps) {
  const t = useT();
  const { points, marks } = useSyncExternalStore(history.subscribe, history.get, history.get);
  const [pointedAt, setPointedAt] = useState<number | null>(null);
  const [width, setWidth] = useState(START_WIDTH);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (box.clientWidth > 0) setWidth(box.clientWidth);
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const locale = formatLocale();
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const title = (
    <h3 className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
      {t('flow.results.timeline', { seconds: whole.format(HISTORY_SECONDS) })}
    </h3>
  );

  if (points.length < 2) {
    return (
      <section data-testid="load-timeline" ref={boxRef} className="flex flex-col gap-1">
        {title}
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          {t('flow.results.fillsIn')}
        </p>
      </section>
    );
  }

  const now = points.at(-1)!.step;
  const from = now - SPAN;
  const xOf = (step: number) => Math.max(0, Math.min(1, (step - from) / SPAN)) * width;
  const shown: LoadMark[] = marks.filter((mark) => mark.step > from);
  const pointed = pointedAt === null ? null : points[pointedAt];
  const at = pointed ?? points.at(-1)!;

  const slowest = Math.max(1, ...points.map((point) => point.p95Ms));
  const yAnswered = (point: LoadPoint) => PAD + (1 - point.answered) * (HEIGHT - PAD * 2);
  const yP95 = (point: LoadPoint) => PAD + (1 - point.p95Ms / slowest) * (HEIGHT - PAD * 2);
  const lineOf = (y: (point: LoadPoint) => number) =>
    points
      .map(
        (point, i) => `${i === 0 ? 'M' : 'L'}${xOf(point.step).toFixed(1)} ${y(point).toFixed(1)}`,
      )
      .join(' ');

  const markName = (mark: LoadMark) =>
    mark.kind === 'traffic'
      ? t('flow.results.mark.traffic', { times: formatTimes(mark.traffic ?? 1, locale) })
      : t(MARK_WORDS[mark.kind]);

  // Names above their lines, left to right, each where the one before leaves room.
  const named: LoadMark[] = [];
  for (const mark of [...shown].sort((a, b) => a.step - b.step)) {
    const last = named.at(-1);
    if (!last || xOf(mark.step) - xOf(last.step) >= NAME_ROOM * width) named.push(mark);
  }

  const point = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const step = from + ((event.clientX - rect.left) / Math.max(1, rect.width)) * SPAN;
    let nearest = 0;
    for (let i = 1; i < points.length; i++) {
      if (Math.abs(points[i]!.step - step) < Math.abs(points[nearest]!.step - step)) nearest = i;
    }
    setPointedAt(nearest);
  };

  const pointedMarks = pointed
    ? shown.filter((mark) => Math.abs(mark.step - pointed.step) < STEPS_PER_POINT)
    : [];
  const readout = pointed
    ? [
        t('flow.results.secondsAgo', {
          seconds: whole.format(Math.round((now - pointed.step) / STEPS_PER_POINT)),
        }),
        ...pointedMarks.map(markName),
      ].join(' · ')
    : null;

  const lowest = Math.min(...points.map((each) => each.answered));

  const chart = (label: string, value: string, y: (point: LoadPoint) => number, testId: string) => (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-baseline justify-between text-[11px]">
        <span className="text-neutral-500 dark:text-neutral-400">{label}</span>
        <span className="font-semibold tabular-nums" data-testid={`${testId}-value`}>
          {value}
        </span>
      </div>
      <svg
        width={width}
        height={HEIGHT}
        viewBox={`0 0 ${width} ${HEIGHT}`}
        aria-hidden="true"
        data-testid={testId}
        className="block overflow-visible"
      >
        <line
          x1={0}
          x2={width}
          y1={HEIGHT - 0.5}
          y2={HEIGHT - 0.5}
          className="stroke-neutral-200 dark:stroke-neutral-700"
          strokeWidth={1}
        />
        {shown.map((mark) => (
          <line
            key={`${mark.kind}-${mark.step}`}
            x1={xOf(mark.step)}
            x2={xOf(mark.step)}
            y1={0}
            y2={HEIGHT}
            className="stroke-neutral-400 dark:stroke-neutral-500"
            strokeWidth={1}
            strokeDasharray="3 3"
            data-mark={mark.kind}
          />
        ))}
        {pointed && (
          <line
            x1={xOf(pointed.step)}
            x2={xOf(pointed.step)}
            y1={0}
            y2={HEIGHT}
            className="stroke-neutral-500 dark:stroke-neutral-400"
            strokeWidth={1}
          />
        )}
        <path
          d={lineOf(y)}
          fill="none"
          stroke="var(--color-primary)"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {pointed && (
          <circle
            cx={xOf(pointed.step)}
            cy={y(pointed)}
            r={4}
            fill="var(--color-primary)"
            className="stroke-(--dock-bg-color)"
            strokeWidth={2}
          />
        )}
      </svg>
    </div>
  );

  return (
    <section data-testid="load-timeline" ref={boxRef} className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2">
        {title}
        {readout && (
          <span
            data-testid="load-timeline-readout"
            className="truncate text-[11px] text-neutral-500 tabular-nums dark:text-neutral-400"
          >
            {readout}
          </span>
        )}
      </div>
      <p className="sr-only">
        {t('flow.results.summary', {
          answered: percent.format(lowest),
          ms: whole.format(slowest),
        })}
      </p>
      <div
        onPointerMove={point}
        onPointerLeave={() => setPointedAt(null)}
        className="flex cursor-crosshair flex-col gap-1.5"
      >
        {named.length > 0 && (
          <div aria-hidden="true" className="relative h-3.5 text-[10px] leading-none">
            {named.map((mark) => {
              const x = xOf(mark.step);
              const late = x > width * 0.7;
              return (
                <span
                  key={`${mark.kind}-${mark.step}`}
                  data-testid="load-mark-name"
                  className="absolute top-0.5 whitespace-nowrap text-neutral-500 dark:text-neutral-400"
                  style={late ? { right: width - x + 3 } : { left: x + 3 }}
                >
                  {markName(mark)}
                </span>
              );
            })}
          </div>
        )}
        {chart(t('flow.metrics.answered'), percent.format(at.answered), yAnswered, 'load-answered')}
        {chart(t('flow.metrics.slowest'), `${whole.format(at.p95Ms)} ms`, yP95, 'load-slowest')}
      </div>
      <div
        aria-hidden="true"
        className="flex justify-between text-[10px] text-neutral-500 tabular-nums dark:text-neutral-400"
      >
        <span>{t('flow.results.secondsAgo', { seconds: whole.format(HISTORY_SECONDS) })}</span>
        <span>{t('flow.results.now')}</span>
      </div>
    </section>
  );
}
