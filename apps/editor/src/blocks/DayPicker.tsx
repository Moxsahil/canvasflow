import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { menuSurfaceClasses } from '@/components/ui/menu-look';
import { cn } from '@/lib/utils';
import { FlowSelect } from '../flow/FlowSelect';
import { useI18n } from '../i18n';
import {
  calendarYears,
  dayAlong,
  dayIn,
  dayOf,
  firstWeekday,
  monthWeeks,
  writtenDay,
  yearFirst,
} from './block-ops';

const KEY_STEPS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [-7, 0],
  ArrowDown: [7, 0],
  PageUp: [0, -1],
  PageDown: [0, 1],
};

const navClasses =
  'grid size-8 place-items-center rounded-md outline-none hover:bg-neutral-950/10 focus-visible:outline-2 focus-visible:outline-(--focus-highlight-color) dark:hover:bg-neutral-50/10';

/** The calendar a date opens, hung from the date on the board. */
export function DayPicker({
  day,
  anchor,
  container,
  onPick,
  onClose,
}: {
  day: string;
  /** The date on screen. */
  anchor: { left: number; top: number; width: number; height: number };
  /** Where the calendar portals. Outside `.cf-editor` its tokens are empty. */
  container: HTMLElement | null;
  onPick: (day: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <Popover open onOpenChange={(open) => !open && onClose()}>
      <PopoverAnchor asChild>
        <span aria-hidden="true" className="pointer-events-none absolute" style={anchor} />
      </PopoverAnchor>
      <PopoverContent
        container={container}
        side="bottom"
        align="center"
        sideOffset={8}
        collisionPadding={12}
        aria-label={t('blocks.pickDay')}
        data-testid="day-picker"
        className={cn(menuSurfaceClasses, 'w-auto p-2 text-xs shadow-none')}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement)
            .querySelector<HTMLElement>('[data-current]')
            ?.focus({ preventScroll: true });
        }}
        // The keys here walk the calendar, not the shapes behind it.
        onKeyDown={(event) => {
          if (event.key !== 'Escape') event.stopPropagation();
        }}
      >
        <Month day={day} onPick={onPick} />
      </PopoverContent>
    </Popover>
  );
}

function Month({ day, onPick }: { day: string; onPick: (day: string) => void }) {
  const { t, locale } = useI18n();
  /** The day the keys are on; its month is the one shown. */
  const [at, setAt] = useState(day);
  const grid = useRef<HTMLDivElement>(null);
  const byKey = useRef(false);
  const [year, month] = at.split('-').map(Number) as [number, number];
  const weeks = useMemo(
    () => monthWeeks(year, month - 1, firstWeekday(locale)),
    [year, month, locale],
  );
  const title = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, 1),
  );
  // Any full week names the columns.
  const names = useMemo(() => {
    const short = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
    return weeks[1]!.map((it) => short.format(new Date(`${it}T00:00:00Z`)));
  }, [weeks, locale]);
  const today = dayOf(new Date());
  const months = useMemo(() => {
    const long = new Intl.DateTimeFormat(locale, { month: 'long' });
    return Array.from({ length: 12 }, (_, value) => ({
      value,
      label: long.format(new Date(2027, value, 1)),
    }));
  }, [locale]);
  const years = useMemo(
    () => calendarYears(year).map((value) => ({ value, label: String(value) })),
    [year],
  );

  useEffect(() => {
    if (!byKey.current) return;
    byKey.current = false;
    grid.current?.querySelector<HTMLElement>('[data-current]')?.focus({ preventScroll: true });
  }, [at]);

  const onKeyDown = (event: KeyboardEvent) => {
    const step = KEY_STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    byKey.current = true;
    setAt(dayAlong(at, ...step));
  };

  return (
    <>
      <div className="flex items-center justify-between pb-1">
        <button
          type="button"
          className={navClasses}
          aria-label={t('blocks.previousMonth')}
          title={t('blocks.previousMonth')}
          onClick={() => setAt(dayAlong(at, 0, -1))}
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
        </button>
        <div className={cn('flex gap-1', yearFirst(locale) && 'flex-row-reverse')}>
          <FlowSelect
            label={t('blocks.month')}
            value={month - 1}
            options={months}
            onChange={(value) => setAt(dayIn(at, year, value))}
            width="w-auto gap-1 font-semibold"
            scrollBar={false}
            testId="day-picker-month"
          />
          <FlowSelect
            label={t('blocks.year')}
            value={year}
            options={years}
            onChange={(value) => setAt(dayIn(at, value, month - 1))}
            width="w-auto gap-1 font-semibold"
            testId="day-picker-year"
          />
        </div>
        <span aria-live="polite" className="sr-only">
          {title}
        </span>
        <button
          type="button"
          className={navClasses}
          aria-label={t('blocks.nextMonth')}
          title={t('blocks.nextMonth')}
          onClick={() => setAt(dayAlong(at, 0, 1))}
        >
          <ArrowRight aria-hidden="true" className="size-4" />
        </button>
      </div>
      <div ref={grid} role="group" aria-label={title} onKeyDown={onKeyDown}>
        <div aria-hidden="true" className="grid grid-cols-7">
          {names.map((name) => (
            <span
              key={name}
              className="grid h-7 w-8 place-items-center text-[11px] text-neutral-500 pointer-coarse:w-10 dark:text-neutral-400"
            >
              {name}
            </span>
          ))}
        </div>
        {weeks.map((week, i) => (
          <div key={i} className="grid grid-cols-7">
            {week.map((it, column) =>
              it === null ? (
                <span key={column} />
              ) : (
                <button
                  key={it}
                  type="button"
                  aria-label={writtenDay(it, 'long', locale)}
                  aria-pressed={it === day}
                  aria-current={it === today ? 'date' : undefined}
                  data-current={it === at || undefined}
                  tabIndex={it === at ? 0 : -1}
                  className={cn(
                    'grid size-8 place-items-center rounded-md tabular-nums outline-none focus-visible:outline-2 focus-visible:outline-(--focus-highlight-color) pointer-coarse:size-10',
                    it === day
                      ? 'bg-(--color-primary) font-semibold text-white'
                      : 'hover:bg-neutral-950/10 dark:hover:bg-neutral-50/10',
                    it === today && it !== day && 'font-semibold text-(--color-primary)',
                  )}
                  onClick={() => onPick(it)}
                >
                  {Number(it.slice(8))}
                </button>
              ),
            )}
          </div>
        ))}
      </div>
    </>
  );
}
