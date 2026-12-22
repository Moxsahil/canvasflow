import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { MenuShortcut, menuButtonRowClasses, menuSurfaceClasses } from '@/components/ui/menu-look';
import { cn } from '@/lib/utils';
import { DiagramMark } from '../diagrams/DiagramMark';
import { formatShortcutKeys } from '../help/platform';
import { useT } from '../i18n';
import { MENU_ITEMS } from '../menu';
import { LOGO_PATH } from '../ui/CornerMark';
import { HelpArrow, MenuArrow } from './arrows';
// The board's hand-drawn font, which the welcome's words are written in.
import '../fonts/excalifont.css';
import './welcome.css';

export interface WelcomeScreenProps {
  /** The phone layout: the middle alone, with nothing to point at round the edges. */
  phone: boolean;
  /** The board kept in this browser, rather than one in an account. */
  local: boolean;
  /** On the local board: someone signed in, who is offered their own boards. */
  signedIn: boolean;
  onOpen: () => void;
  onHelp: () => void;
  onLiveCollaboration: () => void;
  /** The AI panel, on an account's board. */
  onAskAi?: () => void;
  /** On the local board, for someone signed out. */
  onSignUp?: () => void;
  /** On the local board, for someone signed in. */
  onYourBoards?: () => void;
}

/** A note on the board, written by hand, as a label beside its guide line. */
export const welcomeNoteClasses =
  'cf-welcome-hand text-base leading-snug whitespace-nowrap text-neutral-500 dark:text-neutral-400';

/** The guide lines' colour: there, but quieter than the labels they start from. */
export const welcomeArrowClasses = 'text-neutral-400 dark:text-neutral-500';

/**
 * What an empty board shows until something is put on it: the product's
 * name, where the drawing is kept, a few ways in, and — round the edges —
 * labels with guide lines to the sidebar and the account button.
 *
 * Only its rows take clicks; everything else lets them through to the board,
 * so drawing can start anywhere, over the words included.
 */
export function WelcomeScreen({
  phone,
  local,
  signedIn,
  onOpen,
  onHelp,
  onLiveCollaboration,
  onAskAi,
  onSignUp,
  onYourBoards,
}: WelcomeScreenProps) {
  const t = useT();
  return (
    <>
      <div className="cf-welcome-center" data-testid="welcome-screen">
        <div className="flex items-center gap-2.5 text-neutral-950 select-none dark:text-neutral-50">
          <svg viewBox="0 0 120 120" className="size-8 shrink-0" aria-hidden="true">
            <path d={LOGO_PATH} fill="currentColor" fillRule="evenodd" />
          </svg>
          <span className="text-2xl font-semibold tracking-tight">CanvasFlow</span>
        </div>

        {/* A line each, so each wraps evenly on its own where it has to. */}
        <p className="cf-welcome-heading cf-welcome-hand m-0 max-w-md text-center text-lg leading-7 text-neutral-500 select-none dark:text-neutral-400 [&>span]:block [&>span]:text-balance">
          {local ? (
            <>
              <span>{t('welcome.local.saved')}</span>
              <span>{t('welcome.local.cleared')}</span>
              {!signedIn && <span>{t('welcome.local.signUp')}</span>}
            </>
          ) : (
            <>
              <span>{t('welcome.board.saves')}</span>
              <span>{t('welcome.board.share')}</span>
            </>
          )}
        </p>

        <div
          className={cn(
            menuSurfaceClasses,
            'pointer-events-auto flex w-72 max-w-full flex-col gap-y-0.5 p-1.5 shadow-[0_1px_2px_rgb(0_0_0/0.12)]',
          )}
        >
          <WelcomeRow
            icon={MENU_ITEMS.open.icon}
            shortcut={phone ? null : formatShortcutKeys('mod+o').join('+')}
            onSelect={onOpen}
            testId="welcome-open"
          >
            {t('menu.open')}
          </WelcomeRow>
          {onAskAi && (
            <WelcomeRow
              mark={<DiagramMark className="size-4" />}
              onSelect={onAskAi}
              testId="welcome-ask-ai"
            >
              {t('diagrams.button')}
            </WelcomeRow>
          )}
          <WelcomeRow
            icon={MENU_ITEMS.help.icon}
            shortcut={phone ? null : '?'}
            onSelect={onHelp}
            testId="welcome-help"
          >
            {t('menu.help')}
          </WelcomeRow>
          <WelcomeRow
            icon={MENU_ITEMS.liveCollaboration.icon}
            onSelect={onLiveCollaboration}
            testId="welcome-live-collaboration"
          >
            {t('menu.liveCollaboration')}
          </WelcomeRow>
          {onSignUp && (
            <WelcomeRow icon={MENU_ITEMS.signUp.icon} onSelect={onSignUp} testId="welcome-sign-up">
              {t('menu.signUp')}
            </WelcomeRow>
          )}
          {onYourBoards && (
            <WelcomeRow
              icon={MENU_ITEMS.yourBoards.icon}
              onSelect={onYourBoards}
              testId="welcome-your-boards"
            >
              {t('menu.yourBoards')}
            </WelcomeRow>
          )}
        </div>
      </div>

      {!phone && (
        <>
          <div className="cf-welcome-hint cf-welcome-hint--menu">
            <span className={welcomeArrowClasses}>
              <MenuArrow />
            </span>
            <span className={welcomeNoteClasses}>{t('welcome.menuHint')}</span>
          </div>
          <div className="cf-welcome-hint cf-welcome-hint--help">
            <span className={welcomeArrowClasses}>
              <HelpArrow />
            </span>
            <span className={welcomeNoteClasses}>{t('welcome.helpHint')}</span>
          </div>
        </>
      )}
    </>
  );
}

function WelcomeRow({
  icon: Icon,
  mark,
  shortcut,
  onSelect,
  testId,
  children,
}: {
  icon?: LucideIcon;
  /** A mark of its own, for a row whose icon is not one of the set. */
  mark?: ReactNode;
  shortcut?: string | null;
  onSelect: () => void;
  testId: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={cn(menuButtonRowClasses, 'cursor-pointer')}
      onClick={onSelect}
      data-testid={testId}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="flex size-4 shrink-0 text-neutral-500 dark:text-neutral-400 [&_svg]:size-4">
          {Icon ? <Icon aria-hidden="true" /> : mark}
        </span>
        <span className="truncate">{children}</span>
      </span>
      {shortcut && <MenuShortcut>{shortcut}</MenuShortcut>}
    </button>
  );
}
