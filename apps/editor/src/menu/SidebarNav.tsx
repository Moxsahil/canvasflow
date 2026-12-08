import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { Ellipsis, Plus, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { menuDangerRowClasses } from '@/components/ui/menu-look';
import {
  InlineDropdownMenu,
  InlineDropdownMenuBadge,
  InlineDropdownMenuContent,
  InlineDropdownMenuItem,
  InlineDropdownMenuLabel,
  InlineDropdownMenuSeparator,
  InlineDropdownMenuTrigger,
} from '@/components/ui/inline-dropdown-menu';
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { ariaKeyShortcut } from '../help/platform';
import { useT } from '../i18n';
import { SHARED_WITH_YOU, type BoardSwitcherState } from '../workspace';
import { useBoardName } from '../workspace/useBoardName';
import {
  liveAction,
  MENU_ITEMS,
  SIDEBAR_BOARD_ACTIONS,
  SIDEBAR_MORE_GROUPS,
  type MenuActions,
  type MenuItemId,
} from './menu-items';

interface SidebarNavProps {
  state: BoardSwitcherState;
  /** Only the items with a handler here are usable; the rest read as "Soon". */
  actions?: MenuActions;
  /** Where the More menu portals to — see InlineDropdownMenuContent's `container`. */
  portalContainer: HTMLElement | null;
  /** What the board search holds, which the lists below are narrowed by. */
  query: string;
  onQueryChange: (query: string) => void;
  /** The library's row, for an account; left out where there is none. */
  library?: ReactNode;
}

/**
 * The top of the sidebar: the search through the boards listed below, then a
 * new board, the library, and what can be done to the open board, a row each,
 * with the less used of those behind More.
 *
 * Rows rather than a card of icons, so each says what it does, and the board
 * lists start straight under them in the same scroll. Collapsed to the rail,
 * each row is its icon, named by a tooltip, and the search opens the sidebar
 * with its field ready to type in.
 */
export function SidebarNav({
  state,
  actions,
  portalContainer,
  query,
  onQueryChange,
  library,
}: SidebarNavProps) {
  const t = useT();
  const { state: sidebarState, isMobile, setOpen } = useSidebar();
  const collapsed = sidebarState === 'collapsed' && !isMobile;
  const inputRef = useRef<HTMLInputElement>(null);
  const [findRequested, setFindRequested] = useState(false);

  // Focused once the sidebar has opened: the field is not on screen in the
  // rail, and a hidden input cannot take focus.
  useEffect(() => {
    if (!findRequested || collapsed) return;
    inputRef.current?.focus();
    setFindRequested(false);
  }, [findRequested, collapsed]);

  const workspaceId = state.listedId;
  // A guest let in by a link, and the board kept in this browser, list no boards.
  const listed = state.available && workspaceId !== null;
  // Boards shared with you belong to other people's workspaces: none is made there.
  const creates = listed && workspaceId !== SHARED_WITH_YOU;

  return (
    <SidebarGroup>
      <SidebarGroupContent className="flex flex-col gap-1">
        {listed && (
          <div className="relative group-data-[collapsible=icon]:hidden">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 text-sidebar-foreground/50"
            />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              onKeyDown={(event) => {
                // Clears the field first; only an empty field lets Escape reach
                // the board, where it cancels the tool as it always has.
                if (event.key === 'Escape' && query) {
                  event.stopPropagation();
                  onQueryChange('');
                }
              }}
              placeholder={t('boards.find')}
              aria-label={t('boards.find')}
              data-testid="sidebar-find-board"
              className="h-8 w-full rounded-md bg-sidebar-accent/60 pr-2 pl-8 text-sm text-sidebar-foreground outline-hidden ring-sidebar-ring placeholder:text-sidebar-foreground/50 focus-visible:ring-2 [&::-webkit-search-cancel-button]:hidden"
            />
          </div>
        )}

        <SidebarMenu>
          {listed && (
            <SidebarMenuItem className="hidden group-data-[collapsible=icon]:block">
              <SidebarMenuButton
                tooltip={t('boards.find')}
                onClick={() => {
                  setOpen(true);
                  setFindRequested(true);
                }}
              >
                <Search aria-hidden="true" />
                <span>{t('boards.find')}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          {creates && (
            <SidebarMenuItem>
              <SidebarMenuButton
                tooltip={t('boards.new')}
                disabled={state.busy}
                onClick={() => state.createBoard(workspaceId)}
                data-testid="sidebar-new-board"
              >
                <Plus aria-hidden="true" />
                <span>{t('boards.new')}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
        </SidebarMenu>

        <SidebarMenu>
          {library}
          {SIDEBAR_BOARD_ACTIONS.map((id) =>
            actions?.[id] === false ? null : <ActionRow key={id} id={id} action={actions?.[id]} />,
          )}
          <MoreRow state={state} actions={actions} portalContainer={portalContainer} />
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

/** One of the open board's actions, as a row: disabled where it does not apply now. */
function ActionRow({ id, action }: { id: MenuItemId; action: MenuActions[MenuItemId] }) {
  const t = useT();
  const { labelKey, icon: Icon, shortcut } = MENU_ITEMS[id];
  const onSelect = liveAction(action);
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        tooltip={t(labelKey)}
        disabled={!onSelect}
        onClick={onSelect ?? undefined}
        aria-keyshortcuts={onSelect && shortcut ? ariaKeyShortcut(shortcut) : undefined}
        data-testid={`menu-item-${id}`}
      >
        <Icon aria-hidden="true" />
        <span>{t(labelKey)}</span>
      </SidebarMenuButton>
      {onSelect === undefined && <SidebarMenuBadge>{t('common.soon')}</SidebarMenuBadge>}
    </SidebarMenuItem>
  );
}

/**
 * The rest of the open board's actions, beside the sidebar over the board as
 * its other menus open, under the board's name: with the board's own card
 * gone, this is where it is named alongside what can be done to it.
 */
function MoreRow({
  state,
  actions,
  portalContainer,
}: {
  state: BoardSwitcherState;
  actions?: MenuActions;
  portalContainer: HTMLElement | null;
}) {
  const t = useT();
  const name = useBoardName(state.title, state.boardId);
  return (
    <SidebarMenuItem>
      <InlineDropdownMenu>
        <SidebarMenuButton asChild tooltip={t('common.more')}>
          <InlineDropdownMenuTrigger
            aria-label={t('board.moreActions')}
            data-testid="menu-board-more"
          >
            <Ellipsis aria-hidden="true" />
            <span>{t('common.more')}</span>
          </InlineDropdownMenuTrigger>
        </SidebarMenuButton>
        <InlineDropdownMenuContent
          side="right"
          align="start"
          // Flush with the sidebar's edge, as the board rows' menus open: the
          // row ends 8px in from it.
          sideOffset={8}
          collisionPadding={8}
          container={portalContainer}
          aria-label={t('board.actions')}
        >
          {name !== 'pending' && (
            <InlineDropdownMenuLabel className="truncate">
              {name === 'unnamed' ? t('board.thisBoard') : state.title}
            </InlineDropdownMenuLabel>
          )}
          {SIDEBAR_MORE_GROUPS.map((group, index) => (
            <Fragment key={index}>
              {index > 0 && <InlineDropdownMenuSeparator />}
              {group.map((id) =>
                actions?.[id] === false ? null : (
                  <MoreItem key={id} id={id} onSelect={liveAction(actions?.[id])} />
                ),
              )}
            </Fragment>
          ))}
        </InlineDropdownMenuContent>
      </InlineDropdownMenu>
    </SidebarMenuItem>
  );
}

function MoreItem({ id, onSelect }: { id: MenuItemId; onSelect?: (() => void) | null }) {
  const t = useT();
  const { labelKey, icon: Icon, shortcut, destructive } = MENU_ITEMS[id];
  return (
    <InlineDropdownMenuItem
      disabled={!onSelect}
      onSelect={onSelect ?? undefined}
      icon={<Icon aria-hidden="true" />}
      badge={
        onSelect === undefined ? (
          <InlineDropdownMenuBadge>{t('common.soon')}</InlineDropdownMenuBadge>
        ) : null
      }
      aria-keyshortcuts={onSelect && shortcut ? ariaKeyShortcut(shortcut) : undefined}
      data-testid={`menu-item-${id}`}
      className={cn(destructive && menuDangerRowClasses)}
    >
      {t(labelKey)}
    </InlineDropdownMenuItem>
  );
}
