import { Presentation } from 'lucide-react';
import { useT } from '../i18n';
import { TOP_ACTION_BUTTON } from '../toolbar/top-actions';

/**
 * What opens the slides panel and puts it away again, one of the buttons in
 * the bar at the top right. Lit while the panel is up, as Ask AI is.
 */
export function SlidesButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={t('slides.title')}
      aria-pressed={open}
      data-testid="slides-button"
      className={TOP_ACTION_BUTTON}
    >
      <Presentation aria-hidden="true" />
    </button>
  );
}
