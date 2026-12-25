import { useT } from '../i18n';
import { TOP_ACTION_BUTTON } from '../toolbar/top-actions';
import { DiagramMark } from './DiagramMark';

/**
 * What opens the diagrams panel, one of the buttons in the bar at the top
 * right. How many diagrams are left is the panel's to say, at the foot of its
 * sidebar.
 */
export function DiagramsButton({
  open,
  onToggle,
  onWarm,
}: {
  open: boolean;
  onToggle: () => void;
  /** About to be opened, perhaps: a pointer on it, or focus. */
  onWarm?: () => void;
}) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onToggle}
      onPointerEnter={onWarm}
      onFocus={onWarm}
      aria-label={t('diagrams.button')}
      aria-pressed={open}
      data-testid="diagrams-button"
      className={TOP_ACTION_BUTTON}
    >
      <DiagramMark aria-hidden="true" />
    </button>
  );
}
