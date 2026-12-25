import { Play, Square } from 'lucide-react';
import { useT } from '../i18n';
import { TOP_ACTION_BUTTON } from '../toolbar/top-actions';

/**
 * What plays the flow and stops it again, one of the buttons in the bar at the
 * top right. Its name, in the bar's tooltip, says which it will do; the icon
 * turns from play to stop, and the button stays lit while the flow runs.
 */
export function FlowButton({ playing, onToggle }: { playing: boolean; onToggle: () => void }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={playing ? t('flow.stop') : t('flow.play')}
      aria-pressed={playing}
      data-testid="flow-button"
      className={TOP_ACTION_BUTTON}
    >
      {playing ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}
    </button>
  );
}
