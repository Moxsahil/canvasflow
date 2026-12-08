import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { Shape } from '@canvasflow/canvas-engine';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import { formatShortcut } from '../help/platform';
import { useT } from '../i18n';
import {
  ManageDialog,
  RenameBoardDialog,
  WorkspaceSwitcher,
  type BoardSwitcherState,
} from '../workspace';
import { type PreferencesState } from '../preferences';
import type { ThemePreference } from '../theme';
import type { SurfaceTheme } from '../ui/surface-palette';
import { BoardList } from './BoardList';
import { NavUser, type SidebarUser } from './NavUser';
import { PhoneDrawer, type PhoneDrawerLibrary } from './PhoneDrawer';
import { SidebarNav } from './SidebarNav';
import { type MenuActions } from './menu-items';

const NO_SHAPES: readonly Shape[] = [];

/**
 * How far down the sidebar was scrolled, for as long as the tab is open. The
 * sidebar is built again for every board opened from it, and opening one far
 * down the list would otherwise throw it back to the top.
 */
let lastScrollTop = 0;

interface AppSidebarProps {
  /** The board on screen, and the workspaces and boards it can be swapped for. */
  boardSwitcher: BoardSwitcherState;
  /** Signed-in user, for the account row at the foot. */
  user: SidebarUser | null;
  /** Theme preference, including `system` — see theme/useAppTheme. */
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
  /**
   * That preference resolved to what is actually on screen. The dialogs opened
   * from here paint their own surface, which has a light and a dark form and no
   * notion of following the system.
   */
  surfaceTheme: SurfaceTheme;
  /** What the preferences menu is showing, and how to change it. */
  preferences: PreferencesState;
  /** Only the items with a handler here are usable; the rest read as "Soon". */
  actions?: MenuActions;
  /**
   * The editor root, which every popup opened here portals into. Not <body>:
   * each colour in them is a token declared on that element, so a body-level
   * popup would paint with unresolved var()s and ignore the dark theme.
   */
  portalContainer: HTMLElement | null;
  /** Opens Settings at Billing on a workspace, for a delete that waits on its plan. */
  onOpenBilling?: (workspaceId: string) => void;
  /** Opens the upgrade page for a workspace, from the phone's account sheet. */
  onUpgrade?: (workspaceId: string) => void;
  /** What the open board holds: the phone drawer shows it on the board's card. */
  boardShapes?: readonly Shape[];
  /** Everyone on the open board right now, oneself included. */
  peopleHere?: number;
  /** The library, which a phone opens from its drawer; left out where it is not one. */
  library?: PhoneDrawerLibrary;
  /**
   * The library's row at the top of the sidebar, opening the same panel as
   * the button over the board. Left out where there is no library: a guest,
   * the board kept in this browser.
   */
  libraryRow?: ReactNode;
}

/**
 * The editor's sidebar: the workspace at the top and the account at the foot,
 * whose menu holds help, the theme and the preferences. Between them, in one
 * scroll, the board search, a new board, the library and the open board's
 * actions, then the workspace's boards, pinned and recent.
 *
 * Everything in it is drawn from the sidebar's own palette — no chrome tokens,
 * no hand-rolled rows — so it reads as one surface with the popups it opens.
 * Collapses to an icon rail and back by the button beside the workspace or ⌘B;
 * the state persists in the cookie the sidebar writes for itself.
 */
export function AppSidebar({
  boardSwitcher,
  user,
  theme,
  onThemeChange,
  surfaceTheme,
  preferences,
  actions,
  portalContainer,
  onOpenBilling,
  onUpgrade,
  boardShapes = NO_SHAPES,
  peopleHere = 1,
  library,
  libraryRow,
}: AppSidebarProps) {
  const { isMobile, setOpenMobile } = useSidebar();
  // Shared by the search field at the top and the lists it narrows below.
  const [query, setQuery] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  // Back to where it was, before the first paint, so it never shows the top.
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = lastScrollTop;
  }, []);
  const plan =
    boardSwitcher.workspaces?.find((workspace) => workspace.id === boardSwitcher.listedId)?.plan ??
    null;
  return (
    <>
      {/* Floating: a panel of its own on the board's ground, so the board runs
        right up to it with no rule down the edge. */}
      <Sidebar
        variant="floating"
        collapsible="icon"
        className="group-data-[side=left]:border-r-0"
        portalContainer={portalContainer}
      >
        {isMobile ? (
          // A phone: a drawer for getting around, bottom sheets for the rest.
          <PhoneDrawer
            state={boardSwitcher}
            user={user}
            actions={actions}
            theme={theme}
            onThemeChange={onThemeChange}
            preferences={preferences}
            surfaceTheme={surfaceTheme}
            portalContainer={portalContainer}
            boardShapes={boardShapes}
            peopleHere={peopleHere}
            onUpgrade={onUpgrade}
            library={library}
          />
        ) : (
          <>
            <SidebarHeader className="flex-row items-center gap-1 group-data-[collapsible=icon]:flex-col">
              {/* The rail starts at the button that opens it again: the workspace
            has nothing to show there that the open sidebar doesn't. */}
              <SidebarMenu className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
                <WorkspaceSwitcher state={boardSwitcher} portalContainer={portalContainer} />
              </SidebarMenu>
              <CollapseButton />
            </SidebarHeader>

            {/* The one scroll in the sidebar: the rows at the top and every
                list under them move together, as far as the lists run. The
                rail scrolls too, with no bar, rather than cutting its dots off. */}
            <SidebarContent
              ref={scrollRef}
              onScroll={(event) => {
                lastScrollTop = event.currentTarget.scrollTop;
              }}
              className="gap-0 [scrollbar-width:thin] group-data-[collapsible=icon]:overflow-x-hidden group-data-[collapsible=icon]:overflow-y-auto group-data-[collapsible=icon]:[scrollbar-width:none]"
            >
              <SidebarNav
                state={boardSwitcher}
                actions={actions}
                portalContainer={portalContainer}
                query={query}
                onQueryChange={setQuery}
                library={libraryRow}
              />
              <BoardList
                state={boardSwitcher}
                portalContainer={portalContainer}
                theme={surfaceTheme}
                query={query}
              />
            </SidebarContent>

            <SidebarFooter>
              <SidebarMenu>
                <NavUser
                  user={user}
                  actions={actions}
                  theme={theme}
                  onThemeChange={onThemeChange}
                  preferences={preferences}
                  portalContainer={portalContainer}
                  plan={plan}
                />
              </SidebarMenu>
            </SidebarFooter>
          </>
        )}
      </Sidebar>
      {/* Mounted beside the sidebar rather than inside the list or the card,
          because both open it — and a menu that closes as the dialog opens
          would take a dialog living inside it down with it. Outside the
          sidebar itself too: on a phone it is a drawer whose contents go
          when it closes, and both are opened from it as it closes. */}
      <RenameBoardDialog
        target={boardSwitcher.renameTarget}
        onOpenChange={(open) => {
          if (!open) boardSwitcher.endRename();
        }}
        onSubmit={boardSwitcher.renameBoard}
        busy={boardSwitcher.busy}
        theme={surfaceTheme}
      />

      {/* Same reasoning: opened from the workspace menu and from the list. */}
      <ManageDialog
        state={boardSwitcher}
        theme={surfaceTheme}
        onOpenBilling={onOpenBilling}
        onShowBoards={() => setOpenMobile(true)}
      />
    </>
  );
}

/**
 * Beside the workspace, where the sidebar can be put away from; above the rail
 * once it has been, where it comes back from. Named for what it will do.
 */
function CollapseButton() {
  const t = useT();
  const { state, isMobile } = useSidebar();
  const label = state === 'collapsed' ? t('sidebar.expand') : t('sidebar.collapse');

  return (
    <SidebarTrigger
      // On a phone the sidebar is a sheet over the board: it closes, with ×.
      icon={isMobile ? <X aria-hidden="true" /> : undefined}
      title={`${label} · ${formatShortcut('mod+b')}`}
      aria-label={label}
      data-testid="sidebar-collapse"
      className="shrink-0 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
    />
  );
}
