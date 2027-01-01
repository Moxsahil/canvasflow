import { LANGUAGE_MARKS, type CodeLanguage } from '@canvasflow/canvas-engine';

/** A language's mark, the same one its code block carries in its tab. */
export function LanguageMark({ language }: { language: CodeLanguage }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-3.5 shrink-0"
      strokeLinecap="round"
      strokeLinejoin="round"
      data-language-mark={language}
    >
      {LANGUAGE_MARKS[language].map(({ d, fill = 'none', stroke, width }) => (
        <path key={d} d={d} fill={fill} stroke={stroke} strokeWidth={width} />
      ))}
    </svg>
  );
}
