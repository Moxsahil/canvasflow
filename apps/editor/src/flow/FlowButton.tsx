import { Play, Square } from 'lucide-react';
import { useT } from '../i18n';

/**
 * What plays the flow and stops it again, in the row of buttons at the top
 * right, beside the one that opens the AI panel and built as that one is.
 *
 * It is as wide with one word as with the other, so the buttons to its left
 * stay put when it changes: the other word holds the room, unseen and not part
 * of its text, and the mark and word it shows sit in the middle of that room.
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
      data-other={playing ? t('flow.play') : t('flow.stop')}
      // The unseen word starts as far in as the shown one does: past the
      // mark's 16px and the 6px gap after it.
      className="grid h-9 items-center justify-items-center rounded-[10px] border border-(--default-border-color) bg-(--island-bg-color) pr-3 pl-2.5 text-xs font-medium text-(--text-primary-color) transition-colors *:col-start-1 *:row-start-1 after:invisible after:col-start-1 after:row-start-1 after:pl-5.5 after:content-[attr(data-other)] hover:bg-(--button-hover-bg) focus-visible:shadow-[0_0_0_2px_var(--focus-highlight-color)] focus-visible:outline-none aria-pressed:bg-(--button-hover-bg)"
    >
      <span className="flex items-center gap-1.5">
        {playing ? (
          <Square aria-hidden="true" className="size-4 text-(--color-primary)" />
        ) : (
          <Play aria-hidden="true" className="size-4 text-(--color-primary)" />
        )}
        <span>{playing ? t('flow.stop') : t('flow.play')}</span>
      </span>
    </button>
  );
}
