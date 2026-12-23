import { LocateFixed } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useT } from '../i18n';

/**
 * The way back to the board's content, at the top of the board, centred: in
 * the row of the top chrome where the board is wide enough to keep it clear of
 * the buttons on the right, and just under that row where it is not.
 *
 * Built as the top chrome's buttons are — their height, their small type, the
 * dock's surface — with its ink said here, since the dock's tokens carry none.
 */
export function BackToContentButton({
  onSelect,
  belowTopRow,
  belowFlow = false,
  top,
}: {
  onSelect: () => void;
  belowTopRow: boolean;
  /** A flow's controls stand where this does, so it steps down below them. */
  belowFlow?: boolean;
  /** How far down it stands, in pixels, once where it must clear is measured. */
  top?: number;
}) {
  const t = useT();
  return (
    <Button
      type="button"
      onClick={onSelect}
      data-testid="back-to-content"
      variant="ghost"
      className={cn(
        'absolute left-1/2 z-(--zIndex-layerUI) flex h-9 -translate-x-1/2 items-center gap-1.5 rounded-[10px] border border-(--dock-border-color) bg-(--dock-bg-color) px-3 text-xs font-medium backdrop-blur-xl backdrop-saturate-150',
        'text-neutral-950 dark:text-neutral-50',
        top === undefined &&
          (belowFlow ? (belowTopRow ? 'top-38' : 'top-26') : belowTopRow ? 'top-16' : 'top-4'),
      )}
      style={top === undefined ? undefined : { top }}
    >
      <LocateFixed aria-hidden="true" className="size-4" />
      {t('zoom.backToContent')}
    </Button>
  );
}
