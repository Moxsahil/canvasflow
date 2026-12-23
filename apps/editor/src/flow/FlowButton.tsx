import { Play, Square } from 'lucide-react';
import { useT } from '../i18n';

/**
 * What plays the flow and stops it again, in the row of buttons at the top
 * right, beside the one that opens the AI panel and built as that one is.
 */
export function FlowButton({ playing, onToggle }: { playing: boolean; onToggle: () => void }) {
  const t = useT();
  const title = playing ? t('flow.stopFlow') : t('flow.button');
  return (
    <button
      type="button"
      onClick={onToggle}
      title={title}
      aria-pressed={playing}
      data-testid="flow-button"
      className="flex h-9 items-center gap-1.5 rounded-[10px] border border-(--default-border-color) bg-(--island-bg-color) pr-3 pl-2.5 text-xs font-medium text-(--text-primary-color) transition-colors hover:bg-(--button-hover-bg) focus-visible:shadow-[0_0_0_2px_var(--focus-highlight-color)] focus-visible:outline-none aria-pressed:bg-(--button-hover-bg)"
    >
      {playing ? (
        <Square aria-hidden="true" className="size-4 text-(--color-primary)" />
      ) : (
        <Play aria-hidden="true" className="size-4 text-(--color-primary)" />
      )}
      <span>{playing ? t('flow.stop') : t('flow.play')}</span>
    </button>
  );
}
