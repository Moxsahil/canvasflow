import { GlassDock, GlassDockItem } from '@/components/ui/glass-dock';
import { DiceIcon } from '../assets/icons';
import { takesRandomColor } from '../machine/random-colors';
import type { Tool } from '../tools/tool';
import { IconButton } from '../ui';
import { useT } from '../i18n';

interface RandomColorsButtonProps {
  activeTool: Tool;
  on: boolean;
  onToggle: () => void;
}

/**
 * Random colours, beside the tool lock above the toolbar and set out the same
 * way. Like the lock, it is there only while a tool it affects is in hand.
 */
export function RandomColorsButton({ activeTool, on, onToggle }: RandomColorsButtonProps) {
  const t = useT();
  if (!takesRandomColor(activeTool)) return null;

  return (
    <GlassDock
      aria-label={t('preferences.randomColors')}
      className="border-0 bg-transparent p-0 backdrop-blur-none"
    >
      <GlassDockItem id="random-colors" label={on ? t('randomColors.on') : t('randomColors.off')}>
        <IconButton
          icon={DiceIcon}
          onClick={onToggle}
          pressed={on}
          aria-label={t('preferences.randomColors')}
        />
      </GlassDockItem>
    </GlassDock>
  );
}
