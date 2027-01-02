import { useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { CODE_FONT_FAMILY } from '@canvasflow/canvas-engine';
import { useT } from '../../i18n';
import { cn } from '../../lib/utils';
import { SCROLLBAR } from '../../settings/settings-ui';
import { scrollbarStyle } from '../../slides/scrollbar';
import { RUN_LIMIT_MS, type CodeRun } from './run-code';

/** The most of the output shown before it scrolls, and its gap from the code, in the code's font size. */
const MAX_HEIGHT = 16;
const GAP = 0.5;
const HEADER = 2.15;
/** The furthest below its block the output can reach, in the code's font size. */
export const OUTPUT_REACH = GAP + HEADER + MAX_HEIGHT;

const INK = {
  log: 'text-neutral-950 dark:text-neutral-50',
  warn: 'text-amber-700 dark:text-amber-400',
  error: 'text-red-600 dark:text-red-400',
} as const;

/**
 * What a code block printed when it was run, under the block and as wide as
 * it. Over the canvas like the buttons, so it is neither saved nor in a
 * picture of the board.
 */
export function CodeOutput({
  run,
  changed,
  size,
  dark,
  onClose,
}: {
  run: CodeRun;
  /** The code is no longer what was run. */
  changed: boolean;
  /** The code's font size on screen. */
  size: number;
  dark: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const { status, lines, cut, error } = run;
  const log = useRef<HTMLDivElement>(null);
  // What went wrong comes last, where a long output would have it out of sight.
  useLayoutEffect(() => {
    if (status === 'failed' || status === 'timeout') {
      log.current?.scrollTo({ top: log.current.scrollHeight });
    }
  }, [status]);
  const notes = [
    cut && t('blocks.outputCut', { lines: lines.length }),
    status === 'timeout' && t('blocks.runTimeout', { seconds: RUN_LIMIT_MS / 1000 }),
    status === 'stopped' && t('blocks.runStopped'),
    status === 'done' && lines.length === 0 && t('blocks.runNothing'),
  ].filter((note) => note !== false);

  return (
    <div
      role="region"
      aria-label={t('blocks.output')}
      data-testid="code-output"
      data-status={status}
      className="pointer-events-auto absolute left-0 w-full overflow-hidden border-neutral-200 bg-white text-left dark:border-[#29292b] dark:bg-[#111113]"
      style={{
        top: `calc(100% + ${size * GAP}px)`,
        fontSize: size,
        borderRadius: size * 0.5,
        borderWidth: Math.max(1, size * 0.06),
      }}
      onPointerDown={(event) => {
        if (event.button === 0) event.stopPropagation();
      }}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <div
        className="flex items-center justify-between bg-neutral-100 font-sans text-neutral-500 dark:bg-[#19191b] dark:text-neutral-400"
        style={{ height: size * HEADER, paddingLeft: size * 1.1, paddingRight: size * 0.4 }}
      >
        <span className="truncate" style={{ fontSize: size * 0.8 }}>
          {changed ? t('blocks.outputOld') : t('blocks.output')}
        </span>
        <button
          type="button"
          aria-label={t('blocks.outputClose')}
          data-testid="code-output-close"
          className="flex shrink-0 cursor-pointer items-center rounded-md outline-none hover:bg-neutral-950/10 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-(--focus-highlight-color) dark:hover:bg-neutral-50/10 dark:hover:text-neutral-50"
          style={{ padding: size * 0.4 }}
          onClick={onClose}
        >
          <X aria-hidden="true" style={{ width: size * 0.9, height: size * 0.9 }} />
        </button>
      </div>
      <div
        ref={log}
        // Reachable by keyboard, to scroll it and to copy from it.
        tabIndex={0}
        role="log"
        aria-label={t('blocks.output')}
        className={cn(
          'overflow-auto overscroll-contain outline-none select-text focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--focus-highlight-color)',
          SCROLLBAR,
        )}
        style={{
          ...scrollbarStyle(dark),
          maxHeight: size * MAX_HEIGHT,
          padding: `${size * 0.65}px ${size * 1.1}px`,
          fontFamily: CODE_FONT_FAMILY,
          fontVariantLigatures: 'none',
          lineHeight: 1.55,
        }}
        onKeyDown={(event) => {
          // Copying here copies the words picked out, not the shapes selected.
          if (event.ctrlKey || event.metaKey) event.stopPropagation();
        }}
      >
        {lines.map((line, i) => (
          <div key={i} className={cn('break-words whitespace-pre-wrap', INK[line.kind])}>
            {line.text || ' '}
          </div>
        ))}
        {error && (
          <div
            className={cn('break-words whitespace-pre-wrap', INK.error)}
            data-testid="code-output-error"
          >
            {error.line === null
              ? error.text
              : t('blocks.errorLine', { line: error.line, message: error.text })}
          </div>
        )}
        {status === 'running' && lines.length === 0 && (
          <div className="text-neutral-500 dark:text-neutral-400">{t('blocks.running')}</div>
        )}
        {notes.map((note) => (
          <div key={note} className="font-sans text-neutral-500 dark:text-neutral-400">
            {note}
          </div>
        ))}
      </div>
    </div>
  );
}
