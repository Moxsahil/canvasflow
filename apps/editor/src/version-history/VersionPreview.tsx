import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Copy, History, Pencil } from 'lucide-react';
import type { BoardVersion, BoardVersionDrawing } from '@canvasflow/types';
import type { Shape } from '@canvasflow/canvas-engine';
import { Button } from '@/components/ui/button';
import { Component as Loader } from '@/components/ui/loader-1';
import { cn } from '@/lib/utils';
import { BoardViewer, VIEWER_BAR, VIEWER_ICON_BUTTON } from '../board-viewer/BoardViewer';
import { useScenePictures } from '../board-viewer/useScenePictures';
import { useBoardFonts } from '../fonts/useBoardFonts';
import { useT } from '../i18n';
import type { ResolvedTheme } from '../theme/theme';
import { isTypingTarget } from '../tools/shortcuts';
import { RestoreVersionDialog } from './RestoreVersion';
import { useVersionPictureCaches, useVersionScene } from './useBoardVersions';
import { versionMoment } from './version-list';
import './version-history.css';

/** Room the bar takes along the top, which the drawing is fitted under. */
const BAR_ROOM = 48;

/** Room the buttons take along the bottom of a phone, with their margin. */
const FOOT_ROOM = 64;

/** With Ctrl or ⌘: select all, save, open and duplicate. */
const KEPT_FROM_BROWSER: ReadonlySet<string> = new Set(['a', 's', 'o', 'd']);

/**
 * An earlier version laid over the live board, to look at and not change. The
 * board goes on underneath, untouched, and is there again on Back to board.
 */
export function VersionPreview({
  boardId,
  version,
  token,
  theme,
  background,
  insetRight,
  onBack,
  onShowList,
  onRestore,
  onName,
  onCopy,
  paused,
  connected,
  phone,
}: {
  boardId: string;
  version: BoardVersion;
  token: string | null;
  theme: ResolvedTheme;
  background: string;
  /** What the list covers on the right. */
  insetRight: number;
  onBack: () => void;
  /** Back to the list, where the preview has the screen to itself. */
  onShowList?: () => void;
  /** Given to whoever may change the board now: brings the version back to it. */
  onRestore?: (version: BoardVersion, drawing: BoardVersionDrawing) => void;
  /** Asks for a name for it, where there is no list beside it to do that from. */
  onName?: (version: BoardVersion) => void;
  /** Asks for a name for a new board made of it. */
  onCopy: (version: BoardVersion) => void;
  /** A window of its own is over it, and has the keys. */
  paused: boolean;
  connected: boolean;
  /** The bar has no room for Restore, which goes along the bottom instead. */
  phone: boolean;
}) {
  const t = useT();
  const { scene, retry } = useVersionScene(boardId, version);
  // Kept from one version to the next, which mostly show the same pictures.
  const caches = useVersionPictureCaches(boardId, token);
  const when = versionMoment(version.savedAt);
  const [asking, setAsking] = useState(false);
  const stopAsking = useCallback(() => setAsking(false), []);
  const drawing = scene.status === 'ready' ? scene.drawing : null;

  useEffect(() => {
    // Escape is the question's while there is one.
    if (asking || paused) return;
    const onKey = (event: KeyboardEvent) => {
      // A menu or a window that took the key for itself has the first say.
      if (event.defaultPrevented || isTypingTarget(event.target)) return;
      if (event.key === 'Escape') onBack();
      // The editor's own shortcuts are off, and the browser's are not what was
      // meant: selecting the page's words, or saving it as a file.
      if ((event.ctrlKey || event.metaKey) && KEPT_FROM_BROWSER.has(event.key.toLowerCase())) {
        event.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack, asking, paused]);

  return (
    <section
      aria-label={t('history.viewing', { when })}
      className="cf-version-preview"
      style={{ background }}
      data-testid="version-preview"
      data-version-id={version.id}
    >
      {scene.status === 'ready' ? (
        <VersionBoard
          key={version.id}
          shapes={scene.shapes}
          caches={caches}
          theme={theme}
          label={t('history.viewing', { when })}
          insetRight={insetRight}
          insetBottom={phone ? FOOT_ROOM : 0}
        />
      ) : (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center"
          style={{ right: insetRight }}
        >
          {scene.status === 'loading' ? (
            <div role="status" aria-label={t('common.loading')} className="text-[#9f9fa9]">
              <Loader className="size-20" />
            </div>
          ) : (
            <>
              <p role="alert" className="text-sm font-medium text-sidebar-foreground">
                {scene.error}
              </p>
              <Button variant="outline" size="sm" onClick={retry}>
                {t('common.tryAgain')}
              </Button>
            </>
          )}
        </div>
      )}

      <div className="cf-version-bar" style={{ right: insetRight }}>
        {/* One width whatever it says, so going from version to version does not
            resize it or move Back to board from under the pointer. */}
        <div
          className={cn(
            VIEWER_BAR,
            'pointer-events-auto static max-w-full text-xs',
            onRestore && !phone ? 'w-[28rem]' : 'w-[23rem]',
          )}
        >
          <Button
            variant="ghost"
            className="h-(--default-button-size) shrink-0 gap-1.5 px-2 text-xs font-medium text-sidebar-foreground"
            onClick={onBack}
            data-testid="version-back"
          >
            <ArrowLeft aria-hidden="true" />
            {t('history.back')}
          </Button>
          <span aria-hidden="true" className="h-4 w-px shrink-0 bg-(--dock-separator-color)" />
          <p role="status" className="min-w-0 flex-1 truncate px-2 text-center tabular-nums">
            <span className="font-medium">{version.label ?? when}</span>
            <span className="text-muted-foreground"> · {version.author.name}</span>
          </p>
          {onShowList && (
            <Button
              variant="ghost"
              size="icon"
              className={cn(VIEWER_ICON_BUTTON, 'shrink-0')}
              onClick={onShowList}
              aria-label={t('menu.versionHistory')}
              title={t('menu.versionHistory')}
              data-testid="version-show-list"
            >
              <History />
            </Button>
          )}
          {onRestore && !phone && (
            <Button
              className="h-(--default-button-size) shrink-0 px-2.5 text-xs"
              disabled={!drawing}
              onClick={() => setAsking(true)}
              data-testid="version-restore"
            >
              {t('history.restore')}
            </Button>
          )}
        </div>
      </div>

      {phone && (
        <div className="cf-version-foot">
          {onName && (
            <Button
              variant="outline"
              size="icon"
              className="size-12 shrink-0 rounded-full [&_svg]:size-5"
              onClick={() => onName(version)}
              aria-label={version.label ? t('history.renameTitle') : t('history.nameTitle')}
              data-testid="version-name-row"
            >
              <Pencil aria-hidden="true" />
            </Button>
          )}
          <Button
            variant="outline"
            size="icon"
            className="size-12 shrink-0 rounded-full [&_svg]:size-5"
            onClick={() => onCopy(version)}
            aria-label={t('history.copyTitle')}
            data-testid="version-copy"
          >
            <Copy aria-hidden="true" />
          </Button>
          {onRestore && (
            <Button
              className="h-12 min-w-0 flex-1 rounded-full text-base font-semibold"
              disabled={!drawing}
              onClick={() => setAsking(true)}
              aria-label={t('history.restoreThis')}
              data-testid="version-restore"
            >
              {t('history.restore')}
            </Button>
          )}
        </div>
      )}
      {onRestore && drawing && (
        <RestoreVersionDialog
          open={asking}
          boardId={boardId}
          version={version}
          when={when}
          drawing={drawing}
          connected={connected}
          theme={theme}
          onRestore={onRestore}
          onClose={stopAsking}
        />
      )}
    </section>
  );
}

function VersionBoard({
  shapes,
  caches,
  theme,
  label,
  insetRight,
  insetBottom,
}: {
  shapes: Shape[];
  caches: ReturnType<typeof useVersionPictureCaches>;
  theme: ResolvedTheme;
  label: string;
  insetRight: number;
  insetBottom: number;
}) {
  const t = useT();
  const { pictures, revision } = useScenePictures(shapes, caches.images, caches.previews);
  const fontRevision = useBoardFonts(shapes);
  return (
    <BoardViewer
      shapes={shapes}
      images={pictures}
      imageRevision={revision}
      fontRevision={fontRevision}
      theme={theme}
      label={label}
      emptyLabel={t('history.blank')}
      insetRight={insetRight}
      insetTop={BAR_ROOM}
      insetBottom={insetBottom}
      keys
    />
  );
}
