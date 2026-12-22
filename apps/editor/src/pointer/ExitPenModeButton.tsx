import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useT } from '../i18n';

/**
 * The way out of pen mode, at the top left of the board while it is on: a
 * finger draws again until the pen is next pressed onto the screen, which
 * puts pen mode back on. On a phone it sits under the top bar, whose left
 * end holds the menu.
 *
 * Built as the top chrome's buttons are — their height, their small type, the
 * dock's surface — with its ink said here, since the dock's tokens carry none.
 */
export function ExitPenModeButton({
  onExit,
  belowTopRow,
}: {
  onExit: () => void;
  belowTopRow: boolean;
}) {
  const t = useT();
  return (
    <Button
      type="button"
      onClick={onExit}
      data-testid="exit-pen-mode"
      variant="ghost"
      className={cn(
        'absolute left-4 z-(--zIndex-layerUI) flex h-9 items-center gap-1.5 rounded-[10px] border border-(--dock-border-color) bg-(--dock-bg-color) px-3 text-xs font-medium backdrop-blur-xl backdrop-saturate-150',
        'text-neutral-950 dark:text-neutral-50',
        belowTopRow ? 'top-16' : 'top-4',
      )}
    >
      <X aria-hidden="true" className="size-4" />
      {t('penMode.exit')}
    </Button>
  );
}
