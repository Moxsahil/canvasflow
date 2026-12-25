import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { menuChipClasses, menuSurfaceClasses } from '@/components/ui/menu-look';
import { useT } from '../i18n';
import { SCROLLBAR } from '../settings/settings-ui';
import { scrollbarStyle } from './scrollbar';

/**
 * The speaker notes for the slide on screen, in the bottom-left corner while
 * presenting: N, or Notes on the bar, puts them up and away. They stay when
 * the bar goes, as they are read while talking, not while reaching for it.
 */
export function PresentNotes({
  notes,
  dark,
  onClose,
}: {
  notes: string | undefined;
  dark: boolean;
  onClose: () => void;
}) {
  const t = useT();
  return (
    <aside
      aria-label={t('present.notesTitle')}
      data-testid="present-notes"
      style={scrollbarStyle(dark)}
      className={cn(
        menuSurfaceClasses,
        'absolute bottom-16 left-4 z-(--zIndex-layerUI) flex max-h-[45%] w-[min(24rem,calc(100%-2rem))] flex-col shadow-lg',
      )}
    >
      <div className="flex h-9 shrink-0 items-center gap-2 pr-1 pl-3">
        <h2 className="flex-1 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
          {t('present.notesTitle')}
        </h2>
        <button
          type="button"
          className={menuChipClasses}
          onClick={onClose}
          aria-label={t('present.hideNotes')}
          title={`${t('present.hideNotes')} · N`}
        >
          <X aria-hidden="true" />
        </button>
      </div>
      <div
        className={cn(
          'min-h-0 overflow-auto px-3 pb-3 text-sm leading-relaxed whitespace-pre-wrap',
          SCROLLBAR,
        )}
      >
        {notes ?? (
          <span className="text-neutral-500 dark:text-neutral-400">{t('present.noNotes')}</span>
        )}
      </div>
    </aside>
  );
}
