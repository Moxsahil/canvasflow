import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Calendar, Check, ChevronDown } from 'lucide-react';
import {
  CODE_LANGUAGES,
  DATE_FORMATS,
  type CodeLanguage,
  type DateFormat,
  type TextBlock,
} from '@canvasflow/canvas-engine';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { menuButtonRowClasses, menuSurfaceClasses } from '@/components/ui/menu-look';
import { cn } from '@/lib/utils';
import { SCROLLBAR } from '../settings/settings-ui';
import { useI18n, useT, type TranslationKey } from '../i18n';
import {
  chipClasses,
  InspectorRow,
  mutedText,
  SegmentedControl,
  wellOpenClasses,
} from '../properties/inspector';
import { writtenDay } from './block-ops';

/** What the style surfaces can change about the selected quotes, dates or code. */
export interface BlockChoices {
  /** The first selected; the rest are of the same kind. */
  readonly value: TextBlock;
  onChange: (block: TextBlock) => void;
  /** Open the calendar. Absent with more than one selected. */
  onPickDay?: () => void;
}

export const BLOCK_NAMES: Readonly<Record<TextBlock['type'], TranslationKey>> = {
  quote: 'blocks.quote',
  date: 'blocks.date',
  code: 'blocks.code',
};

const LANGUAGES = Object.keys(CODE_LANGUAGES) as CodeLanguage[];

/** The rows a date or code has of its own, for both style surfaces. */
export function BlockRows({ block }: { block: BlockChoices }) {
  const { t, locale } = useI18n();
  const { value, onChange, onPickDay } = block;

  if (value.type === 'date') {
    return (
      <>
        {onPickDay && (
          <InspectorRow label={t('blocks.day')}>
            <button type="button" className={chipClasses} onClick={onPickDay}>
              <Calendar aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="min-w-0 truncate">{writtenDay(value.day, 'medium', locale)}</span>
            </button>
          </InspectorRow>
        )}
        <InspectorRow label={t('blocks.shownAs')}>
          <ListPicker
            label={t('blocks.shownAs')}
            value={value.format}
            options={DATE_FORMATS.map((format) => ({
              value: format,
              name: writtenDay(value.day, format, locale),
            }))}
            onChange={(format: DateFormat) => onChange({ ...value, format })}
          />
        </InspectorRow>
      </>
    );
  }
  if (value.type === 'code') {
    return (
      <>
        <InspectorRow label={t('blocks.language')}>
          <ListPicker
            label={t('blocks.language')}
            value={value.language}
            options={LANGUAGES.map((language) => ({
              value: language,
              name: language === 'text' ? t('blocks.plainText') : CODE_LANGUAGES[language].name,
            }))}
            onChange={(language: CodeLanguage) => onChange({ ...value, language })}
          />
        </InspectorRow>
        <InspectorRow label={t('blocks.numbers')}>
          <SegmentedControl
            label={t('blocks.numbers')}
            value={value.numbers ? 'on' : 'off'}
            options={[
              { value: 'on', labelKey: 'blocks.numbersOn', icon: <Short of="blocks.on" /> },
              { value: 'off', labelKey: 'blocks.numbersOff', icon: <Short of="blocks.off" /> },
            ]}
            onChange={(numbers) => onChange({ ...value, numbers: numbers === 'on' })}
          />
        </InspectorRow>
      </>
    );
  }
  return null;
}

function Short({ of }: { of: TranslationKey }): ReactNode {
  return useT()(of);
}

/** One of a list, by name: a chip with the choice in effect, opening the list under it. */
function ListPicker<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { readonly value: T; readonly name: string }[];
  onChange: (value: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const shown = options.find((option) => option.value === value)?.name ?? '';

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    // Letters and arrows here are the list's, not the board's.
    if (event.key !== 'Escape') event.stopPropagation();
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const rows = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="option"]')];
    const at = rows.indexOf(document.activeElement as HTMLElement);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    rows[Math.max(0, Math.min(rows.length - 1, at + step))]?.focus();
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          ref={trigger}
          type="button"
          aria-label={`${label}: ${shown}`}
          className={cn(chipClasses, open && wellOpenClasses)}
        >
          <span className="min-w-0 flex-1 truncate">{shown}</span>
          <ChevronDown aria-hidden="true" className={cn('size-3 shrink-0', mutedText)} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        container={trigger.current?.closest<HTMLElement>('.cf-editor')}
        side="bottom"
        align="end"
        sideOffset={4}
        collisionPadding={8}
        role="listbox"
        aria-label={label}
        className={cn(
          menuSurfaceClasses,
          SCROLLBAR,
          'flex max-h-64 w-max max-w-64 min-w-40 flex-col gap-0.5 overflow-y-auto p-1 shadow-none data-[state=open]:animate-none',
        )}
        // Opened from inside a style popover, and part of it: a press in here
        // must not read as a press away from that one.
        data-inspector-nested=""
        onKeyDown={onKeyDown}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement)
            .querySelector<HTMLElement>('[aria-selected="true"]')
            ?.focus();
        }}
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="option"
            aria-selected={option.value === value}
            className={cn(menuButtonRowClasses, 'shrink-0')}
            onClick={() => {
              onChange(option.value);
              setOpen(false);
            }}
          >
            <span className="truncate">{option.name}</span>
            {option.value === value && <Check aria-hidden="true" className="size-3.5 shrink-0" />}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
