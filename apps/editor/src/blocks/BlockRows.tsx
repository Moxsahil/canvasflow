import { type ReactNode } from 'react';
import { Calendar } from 'lucide-react';
import {
  CODE_LANGUAGES,
  DATE_FORMATS,
  type CodeLanguage,
  type DateFormat,
  type TextBlock,
} from '@canvasflow/canvas-engine';
import { FlowSelect } from '../flow/FlowSelect';
import { useI18n, useT, type TranslationKey } from '../i18n';
import { chipClasses, InspectorRow, SegmentedControl } from '../properties/inspector';
import { writtenDay } from './block-ops';
import { LanguageMark } from './LanguageMark';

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
          <FlowSelect
            label={t('blocks.shownAs')}
            value={value.format}
            options={DATE_FORMATS.map((format) => ({
              value: format,
              label: writtenDay(value.day, format, locale),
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
          <FlowSelect
            label={t('blocks.language')}
            value={value.language}
            options={LANGUAGES.map((language) => ({
              value: language,
              label: language === 'text' ? t('blocks.plainText') : CODE_LANGUAGES[language].name,
              icon: <LanguageMark language={language} />,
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
