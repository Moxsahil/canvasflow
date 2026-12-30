import type { ReactNode } from 'react';
import { BookmarkPlus, BookmarkX, Copy, Ellipsis, History, Pencil, X } from 'lucide-react';
import { PLAN_NAMES, type BoardVersion, type BoardVersionPage } from '@canvasflow/types';
import { presenceColorFor, presenceTagTextColor } from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';
import {
  InlineDropdownMenu,
  InlineDropdownMenuContent,
  InlineDropdownMenuItem,
  InlineDropdownMenuTrigger,
} from '@/components/ui/inline-dropdown-menu';
import {
  MenuRowIcon,
  menuButtonRowClasses,
  menuChipClasses,
  menuSurfaceClasses,
} from '@/components/ui/menu-look';
import { useT } from '../i18n';
import { relativeTime } from '../comments/comment-time';
import { initialsOf } from '../lib/initials';
import { Tile } from '../settings/phone/icons';
import { Group, Hint, Label, Row, T } from '../settings/phone/shell';
import { ShortSheet } from '../settings/phone/ShortSheet';
import { SCROLLBAR } from '../settings/settings-ui';
import { scrollbarStyle } from '../slides/scrollbar';
import type { SurfaceTheme } from '../ui/surface-palette';
import type { BoardVersions } from './useBoardVersions';
import { byDay, versionMoment, versionTime } from './version-list';
import './version-history.css';

export interface VersionHistoryProps {
  versions: BoardVersions;
  /** The version being looked at; null on the live board. */
  viewedId: string | null;
  onView: (version: BoardVersion) => void;
  /** Back to the live board, as it is now. */
  onCurrent: () => void;
  /** Given to whoever may change the board now: asks for a name to save it under as it is. */
  onSave?: () => void;
  /** Likewise: asks for a name for a version. */
  onName?: (version: BoardVersion) => void;
  onRemoveName?: (version: BoardVersion) => void;
  /** Asks for a name for a new board made of a version. */
  onCopy: (version: BoardVersion) => void;
  /** Given to whoever can change the workspace's plan. */
  onUpgrade?: () => void;
  onClose: () => void;
}

/** The plan above, which keeps more. */
function nextPlan(page: BoardVersionPage) {
  if (page.historyDays === null) return null;
  return page.plan === 'free' ? ('pro' as const) : ('team' as const);
}

/** A version older than this is kept only if it was the last of its day. */
const THINNED_AFTER_DAYS = 7;

/** What the plan keeps, in words. */
function useKeeps(): (page: BoardVersionPage) => string {
  const t = useT();
  return ({ plan, historyDays: days }) => {
    const reach =
      days === null
        ? t('history.keepsAll', { plan: PLAN_NAMES[plan] })
        : t('history.keepsDays', { plan: PLAN_NAMES[plan], days });
    return days === null || days > THINNED_AFTER_DAYS ? `${reach} ${t('history.thinned')}` : reach;
  };
}

/**
 * A board's earlier versions, down the right-hand side under a heading for
 * each day: a click shows the board as it was. The live board is the first
 * row, and the end of the list says how far back the plan goes.
 */
export function VersionHistoryPanel({
  versions,
  viewedId,
  onView,
  onCurrent,
  onSave,
  onName,
  onRemoveName,
  onCopy,
  onUpgrade,
  onClose,
  dark,
  container,
}: VersionHistoryProps & {
  dark: boolean;
  /** Where the rows' menus are drawn. */
  container: HTMLElement | null;
}) {
  const t = useT();
  const keeps = useKeeps();
  const { list, older, loadOlder, retry } = versions;
  const page = list.status === 'ready' ? list.page : null;
  const next = page && nextPlan(page);

  return (
    <aside
      aria-label={t('menu.versionHistory')}
      className={cn(menuSurfaceClasses, 'cf-history-panel flex flex-col text-xs')}
      style={scrollbarStyle(dark)}
      data-testid="version-history"
    >
      <div className="flex h-11 shrink-0 items-center gap-1.5 pr-1.5 pl-3">
        <h2 className="flex-1 truncate text-sm font-semibold">{t('menu.versionHistory')}</h2>
        <button
          type="button"
          className={menuChipClasses}
          onClick={onClose}
          aria-label={t('history.close')}
          title={t('history.close')}
        >
          <X aria-hidden="true" />
        </button>
      </div>

      <div className={cn('min-h-0 flex-1 overflow-y-auto px-1.5 pb-2', SCROLLBAR)}>
        <VersionRow active={viewedId === null} onClick={onCurrent} testId="version-current">
          <span className="font-medium">{t('history.current')}</span>
        </VersionRow>
        {onSave && (
          <button
            type="button"
            onClick={onSave}
            data-testid="version-save"
            className={cn(menuButtonRowClasses, 'mt-0.5 min-h-8 justify-start gap-2')}
          >
            <MenuRowIcon>
              <BookmarkPlus aria-hidden="true" />
            </MenuRowIcon>
            {t('history.save')}
          </button>
        )}

        {list.status === 'loading' && (
          <p role="status" className="px-2 py-3 text-neutral-500 dark:text-neutral-400">
            {t('common.loading')}
          </p>
        )}

        {list.status === 'error' && (
          <div className="flex flex-col items-start gap-2 px-2 py-3">
            <p role="alert">{list.error}</p>
            <TextButton onClick={retry}>{t('common.tryAgain')}</TextButton>
          </div>
        )}

        {page && page.versions.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
            <History className="size-6 text-neutral-400" aria-hidden="true" />
            <p className="text-sm font-medium">{t('history.empty.title')}</p>
            <p className="text-neutral-500 dark:text-neutral-400">{t('history.empty.body')}</p>
          </div>
        )}

        {page &&
          byDay(page.versions).map((day) => (
            <section key={day.key} aria-label={day.heading}>
              <h3 className="px-2 pt-3 pb-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                {day.heading}
              </h3>
              <ul className="flex flex-col gap-0.5">
                {day.versions.map((version) => (
                  <li key={version.id} className="group relative">
                    <VersionRow
                      active={viewedId === version.id}
                      onClick={() => onView(version)}
                      testId="version-row"
                    >
                      {version.label ? (
                        <span className="flex min-w-0 flex-col gap-0.5 py-0.5 pr-6">
                          <span className="truncate font-medium">{version.label}</span>
                          <span className="truncate text-neutral-500 tabular-nums dark:text-neutral-400">
                            {versionTime(version.savedAt)} · {version.author.name}
                          </span>
                        </span>
                      ) : (
                        <>
                          <span className="shrink-0 font-medium tabular-nums">
                            {versionTime(version.savedAt)}
                          </span>
                          {/* Room for the row's menu, so the name does not move
                              as it comes up. */}
                          <span className="min-w-0 truncate pr-6 text-neutral-500 dark:text-neutral-400">
                            {version.author.name}
                          </span>
                        </>
                      )}
                    </VersionRow>
                    <VersionMenu
                      version={version}
                      onName={onName}
                      onRemoveName={onRemoveName}
                      onCopy={onCopy}
                      container={container}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}

        {page?.nextBefore && (
          <div className="flex flex-col items-start gap-1 px-2 pt-3">
            {older === 'failed' && <p role="alert">{t('common.somethingWentWrong')}</p>}
            <TextButton onClick={loadOlder} disabled={older === 'loading'}>
              {older === 'loading' ? t('common.loading') : t('history.older')}
            </TextButton>
          </div>
        )}
      </div>

      {page && (
        <div
          className="flex shrink-0 flex-col items-start gap-2 border-t border-neutral-300 px-3 py-2.5 text-neutral-500 dark:border-neutral-700 dark:text-neutral-400"
          data-testid="version-plan"
        >
          <p>{keeps(page)}</p>
          {next && onUpgrade && (
            <TextButton onClick={onUpgrade}>
              {t('drawer.upgrade.to', { plan: PLAN_NAMES[next] })}
            </TextButton>
          )}
        </div>
      )}
    </aside>
  );
}

/** What can be done with a version, on its row: shown on hover and focus, and always on a touch screen. */
function VersionMenu({
  version,
  onName,
  onRemoveName,
  onCopy,
  container,
}: Pick<VersionHistoryProps, 'onName' | 'onRemoveName' | 'onCopy'> & {
  version: BoardVersion;
  container: HTMLElement | null;
}) {
  const t = useT();
  return (
    <InlineDropdownMenu modal={false}>
      <InlineDropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t('library.optionsFor', {
            name: version.label ?? versionMoment(version.savedAt),
          })}
          className={cn(
            menuChipClasses,
            'absolute top-1/2 right-1 h-6 min-w-6 -translate-y-1/2 px-1 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 aria-expanded:opacity-100 pointer-coarse:opacity-100',
          )}
          data-testid="version-options"
        >
          <Ellipsis aria-hidden="true" />
        </button>
      </InlineDropdownMenuTrigger>
      <InlineDropdownMenuContent container={container} align="end" sideOffset={4}>
        {onName && (
          <InlineDropdownMenuItem
            icon={<Pencil aria-hidden="true" />}
            onSelect={() => onName(version)}
            data-testid="version-name-row"
          >
            {version.label ? t('common.renameEllipsis') : t('history.nameThis')}
          </InlineDropdownMenuItem>
        )}
        <InlineDropdownMenuItem
          icon={<Copy aria-hidden="true" />}
          onSelect={() => onCopy(version)}
          data-testid="version-copy"
        >
          {t('history.copyThis')}
        </InlineDropdownMenuItem>
        {version.label && onRemoveName && (
          <InlineDropdownMenuItem
            icon={<BookmarkX aria-hidden="true" />}
            onSelect={() => onRemoveName(version)}
            data-testid="version-name-remove"
          >
            {t('history.removeName')}
          </InlineDropdownMenuItem>
        )}
      </InlineDropdownMenuContent>
    </InlineDropdownMenu>
  );
}

function VersionRow({
  active,
  onClick,
  testId,
  children,
}: {
  active: boolean;
  onClick: () => void;
  testId: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
      data-testid={testId}
      className={cn(
        menuButtonRowClasses,
        'min-h-8 gap-3 aria-[current]:bg-neutral-950/10 dark:aria-[current]:bg-neutral-50/10',
      )}
    >
      {children}
    </button>
  );
}

function TextButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-7 items-center rounded-md border border-neutral-300 px-2.5 font-medium text-neutral-950 outline-none hover:bg-neutral-950/5 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--focus-highlight-color) disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-50 dark:hover:bg-neutral-50/7"
    >
      {children}
    </button>
  );
}

const isToday = (savedAt: string) => new Date(savedAt).toDateString() === new Date().toDateString();

/**
 * The same list on a phone, as a sheet; a version then has the screen to
 * itself. Each person is in the colour their cursor has on the board, so whose
 * change it was reads down the list without the names.
 */
export function PhoneVersionHistory({
  versions,
  onView,
  onSave,
  onUpgrade,
  onClose,
  theme,
  container,
}: Omit<VersionHistoryProps, 'viewedId' | 'onCurrent' | 'onName' | 'onRemoveName' | 'onCopy'> & {
  theme: SurfaceTheme;
  container: HTMLElement | null;
}) {
  const t = useT();
  const keeps = useKeeps();
  const { list, older, loadOlder, retry } = versions;
  const page = list.status === 'ready' ? list.page : null;
  const next = page && nextPlan(page);

  return (
    <ShortSheet
      title={t('menu.versionHistory')}
      theme={theme}
      page="list"
      onClose={onClose}
      container={container}
      testId="phone-version-history"
    >
      <div className="cf-history-sheet">
        <Group>
          <Row onClick={onClose} chevron={false} testId="version-current">
            <Tile name="pencil" color="var(--s-acc)" />
            <T>
              {t('history.current')}
              <small className="now">{t('history.live')}</small>
            </T>
          </Row>
          {onSave && (
            <Row onClick={onSave} testId="version-save">
              <Tile name="plus" color="#30b0c7" />
              <T>{t('history.save')}</T>
            </Row>
          )}
        </Group>
        {list.status === 'loading' && <Hint>{t('common.loading')}</Hint>}
        {list.status === 'error' && (
          <>
            <Hint error>{list.error}</Hint>
            <Group noIcons>
              <Row onClick={retry} chevron={false}>
                <T>{t('common.tryAgain')}</T>
              </Row>
            </Group>
          </>
        )}
        {page && page.versions.length === 0 && (
          <Hint>
            {t('history.empty.title')}. {t('history.empty.body')}
          </Hint>
        )}
        {page &&
          byDay(page.versions).map((day) => (
            <section key={day.key} aria-label={day.heading}>
              <Label>{day.heading}</Label>
              <Group>
                {day.versions.map((version) => (
                  <Row
                    key={version.id}
                    onClick={() => onView(version)}
                    testId="version-row"
                    end={
                      isToday(version.savedAt)
                        ? relativeTime(Date.parse(version.savedAt))
                        : undefined
                    }
                  >
                    <span
                      className="st-av s"
                      aria-hidden="true"
                      style={{
                        background: presenceColorFor(version.author.id, theme),
                        color: presenceTagTextColor(theme),
                      }}
                    >
                      {initialsOf(version.author.name)}
                    </span>
                    <T>
                      {version.label ?? versionTime(version.savedAt)}
                      <small>
                        {version.label
                          ? `${versionTime(version.savedAt)} · ${version.author.name}`
                          : version.author.name}
                      </small>
                    </T>
                  </Row>
                ))}
              </Group>
            </section>
          ))}
        {page?.nextBefore && (
          <div style={{ marginTop: 16 }}>
            <Group noIcons>
              <Row onClick={older === 'loading' ? undefined : loadOlder} chevron={false}>
                <T>{older === 'loading' ? t('common.loading') : t('history.older')}</T>
              </Row>
            </Group>
          </div>
        )}
        {older === 'failed' && <Hint error>{t('common.somethingWentWrong')}</Hint>}
        {page &&
          (next && onUpgrade ? (
            <div style={{ marginTop: 24 }}>
              <Group>
                <Row onClick={onUpgrade}>
                  <Tile name="crown" color="#ff9f0a" />
                  <T>
                    {t('drawer.upgrade.to', { plan: PLAN_NAMES[next] })}
                    <small>{keeps(page)}</small>
                  </T>
                </Row>
              </Group>
            </div>
          ) : (
            <Hint>{keeps(page)}</Hint>
          ))}
      </div>
    </ShortSheet>
  );
}
