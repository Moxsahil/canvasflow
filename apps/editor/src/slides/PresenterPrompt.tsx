import { Presentation } from 'lucide-react';
import { cn } from '@/lib/utils';
import { menuSurfaceClasses } from '@/components/ui/menu-look';
import { useT } from '../i18n';

/**
 * Someone on the board is presenting: an offer to watch, under the top row,
 * centred. Join puts their slides on this screen, following along; Not now
 * folds the offer to one button that stays for as long as they present, so
 * anyone who looked away can come back.
 */
export function PresenterPrompt({
  name,
  folded,
  onJoin,
  onDismiss,
}: {
  name: string;
  /** Turned down once: just the way back in. */
  folded: boolean;
  onJoin: () => void;
  onDismiss: () => void;
}) {
  const t = useT();
  return (
    <div
      role="status"
      data-testid="presenter-prompt"
      className={cn(
        menuSurfaceClasses,
        'absolute top-16 left-1/2 z-(--zIndex-layerUI) flex -translate-x-1/2 items-center gap-2 py-1.5 pr-1.5 pl-3 text-xs whitespace-nowrap shadow-lg',
      )}
    >
      <Presentation className="size-4 shrink-0 text-(--color-primary)" aria-hidden="true" />
      <span className="max-w-60 truncate">{t('present.someone', { name })}</span>
      <button
        type="button"
        onClick={onJoin}
        data-testid="presenter-join"
        className="h-7 rounded-md bg-(--color-primary) px-3 font-semibold text-white outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus-highlight-color)"
      >
        {t('present.join')}
      </button>
      {!folded && (
        <button
          type="button"
          onClick={onDismiss}
          data-testid="presenter-dismiss"
          className="h-7 rounded-md px-2.5 outline-none hover:bg-neutral-950/10 focus-visible:outline-2 focus-visible:outline-(--focus-highlight-color) dark:hover:bg-neutral-50/10"
        >
          {t('present.notNow')}
        </button>
      )}
    </div>
  );
}
