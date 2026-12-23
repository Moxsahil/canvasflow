import { KeyCaps } from '../help/KeyCaps';
import { rich, useT } from '../i18n';
import { windowThemeVars, type SurfaceTheme } from '../ui/surface-palette';
import { ToolbarArrow, TopArrow } from './arrows';
import { welcomeArrowClasses, welcomeNoteClasses } from './WelcomeScreen';
import './welcome.css';

/**
 * The welcome's label over the toolbar, with a guide line down to it. Drawn
 * inside the dock, so it stays centred over the bar whatever its width.
 */
export function WelcomeToolbarHint() {
  const t = useT();
  return (
    <div className="cf-welcome-hint cf-welcome-hint--toolbar">
      <span className={welcomeNoteClasses}>{t('welcome.toolbarHint')}</span>
      <span className={welcomeArrowClasses}>
        <ToolbarArrow />
      </span>
    </div>
  );
}

/**
 * The welcome's label under the buttons at the top right, with a guide line up
 * to them. Drawn inside their dock, so it follows however many there are.
 */
export function WelcomeTopHint() {
  const t = useT();
  return (
    <div className="cf-welcome-hint cf-welcome-hint--top">
      <span className={welcomeNoteClasses}>{t('welcome.topHint')}</span>
      <span className={welcomeArrowClasses}>
        <TopArrow />
      </span>
    </div>
  );
}

/**
 * The line just over the toolbar on how to move around the board, with the
 * keys as the Shortcuts window shows them.
 */
export function PanningHint({ theme }: { theme: SurfaceTheme }) {
  const t = useT();
  return (
    <div
      className="cf-panning-hint text-xs text-neutral-500 dark:text-neutral-400"
      // The key caps' own colours, which a window sets for what is inside it.
      style={windowThemeVars(theme)}
      data-testid="panning-hint"
    >
      {rich(t('hints.canvasPanning'), {
        scroll: <KeyCaps keys="scroll" size="sm" />,
        spaceDrag: <KeyCaps keys="space+drag" size="sm" />,
      })}
    </div>
  );
}

/**
 * The line just over the toolbar while the arrow tool is in hand on a board
 * with arrows on it: how to fork one, which nothing on screen otherwise says.
 */
export function BranchHint({ theme }: { theme: SurfaceTheme }) {
  const t = useT();
  return (
    <div
      className="cf-panning-hint text-xs text-neutral-500 dark:text-neutral-400"
      style={windowThemeVars(theme)}
      data-testid="branch-hint"
    >
      {t('hints.arrowBranch')}
    </div>
  );
}
