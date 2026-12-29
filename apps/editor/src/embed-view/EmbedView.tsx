import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Expand, Shrink } from 'lucide-react';
import { ImageCache, type Shape } from '@canvasflow/canvas-engine';
import { Button } from '@/components/ui/button';
import { Component as Loader } from '@/components/ui/loader-1';
import { cn } from '@/lib/utils';
import { BoardViewer, VIEWER_BAR, VIEWER_ICON_BUTTON } from '../board-viewer/BoardViewer';
import { sceneShapes } from '../board-viewer/scene-shapes';
import { useScenePictures } from '../board-viewer/useScenePictures';
import { isMac } from '../help/platform';
import { useT } from '../i18n';
import { env } from '../lib/env';
import { CANVAS_BACKGROUND } from '../properties/palette';
import { darkThemeMediaQuery, getSystemTheme, type ResolvedTheme } from '../theme/theme';
import {
  EmbedMissingError,
  fetchEmbedPicture,
  fetchEmbeddedBoard,
  type EmbeddedBoard,
} from './embed-client';

/** How often an open embed asks whether the board has changed, while it can be seen. */
const REFRESH_MS = 30_000;
/** How long the "hold Ctrl to zoom" hint stays after the last plain scroll. */
const HINT_MS = 1500;

type Load =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'failed' }
  | { status: 'ready'; board: EmbeddedBoard; shapes: Shape[] };

/** `?theme=light` or `?theme=dark` in the embed code, or the reader's own setting. */
function useEmbedTheme(): ResolvedTheme {
  const asked = useMemo(() => {
    const value = new URLSearchParams(window.location.search).get('theme');
    return value === 'light' || value === 'dark' ? value : null;
  }, []);
  const [system, setSystem] = useState<ResolvedTheme>(getSystemTheme);
  useEffect(() => {
    const query = darkThemeMediaQuery();
    if (!query) return;
    const update = () => setSystem(getSystemTheme());
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return asked ?? system;
}

/** Whether the page is the one on screen, so a tab in the background asks nothing. */
function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible');
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return visible;
}

/**
 * A board shown on another site: Share → Embed on a website.
 *
 * Read-only, and only what the board draws — the gateway sends its shapes and
 * nothing else in its document. The reader can look around it: drag to move,
 * pinch or Ctrl + scroll to zoom, and a plain scroll is left to the page it
 * sits in, so the board is not a trap for someone reading past it. A click on
 * a link card, an embed or a shape with a link opens its page in a new tab,
 * and Open in CanvasFlow opens the board itself.
 *
 * It stays current by asking again every little while the page is on screen;
 * the gateway answers "not changed" when the board has not.
 */
export function EmbedView({ embedId }: { embedId: string }) {
  const t = useT();
  const theme = useEmbedTheme();
  const visible = usePageVisible();
  const [load, setLoad] = useState<Load>({ status: 'loading' });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const refresh = useCallback(async () => {
    try {
      const board = await fetchEmbeddedBoard(embedId);
      setLoad((current) =>
        // The same board as last time keeps the same shapes, so nothing repaints.
        current.status === 'ready' && JSON.stringify(current.board) === JSON.stringify(board)
          ? current
          : { status: 'ready', board, shapes: sceneShapes(board.shapes) },
      );
    } catch (error) {
      if (error instanceof EmbedMissingError) {
        setLoad({ status: 'missing' });
        return;
      }
      // A blip while the board is on screen leaves it there until the next try.
      setLoad((current) => (current.status === 'ready' ? current : { status: 'failed' }));
    }
  }, [embedId]);

  useEffect(() => {
    if (!visible) return;
    void refresh();
    const timer = window.setInterval(() => void refresh(), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [visible, refresh]);

  const title = load.status === 'ready' ? load.board.title : null;
  useEffect(() => {
    document.title = title ? `${title} · CanvasFlow` : 'CanvasFlow';
  }, [title]);

  return (
    <div
      className="cf-editor"
      data-theme={theme}
      style={{
        position: 'fixed',
        inset: 0,
        overflow: 'hidden',
        background: CANVAS_BACKGROUND[theme],
      }}
    >
      {load.status === 'ready' ? (
        <Board embedId={embedId} board={load.board} shapes={load.shapes} theme={theme} />
      ) : load.status === 'loading' ? (
        <div role="status" className="flex h-full items-center justify-center text-[#9f9fa9]">
          <Loader className="size-20" />
        </div>
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
          <p className="text-sm font-medium text-sidebar-foreground">
            {load.status === 'missing' ? t('embedView.missingTitle') : t('embedView.failed')}
          </p>
          {load.status === 'missing' ? (
            <p className="max-w-sm text-xs text-muted-foreground">{t('embedView.missingHint')}</p>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setLoad({ status: 'loading' });
                void refresh();
              }}
            >
              {t('embedView.retry')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function Board({
  embedId,
  board,
  shapes,
  theme,
}: {
  embedId: string;
  board: EmbeddedBoard;
  shapes: Shape[];
  theme: ResolvedTheme;
}) {
  const t = useT();
  const images = useMemo(
    () => new ImageCache({ fetch: (id) => fetchEmbedPicture(embedId, 'images', id) }),
    [embedId],
  );
  const previews = useMemo(
    () => new ImageCache({ fetch: (name) => fetchEmbedPicture(embedId, 'previews', name) }),
    [embedId],
  );
  const { pictures, revision } = useScenePictures(shapes, images, previews);

  // A plain scroll is the page's, and says how to zoom instead.
  const [hint, setHint] = useState(false);
  const hideTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(hideTimer.current), []);
  const showHint = useCallback(() => {
    setHint(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setHint(false), HINT_MS);
  }, []);
  const hideHint = useCallback(() => setHint(false), []);

  // --- full screen ---------------------------------------------------------
  const canFullscreen =
    typeof document.documentElement.requestFullscreen === 'function' && document.fullscreenEnabled;
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const update = () => setFullscreen(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen().catch(() => {});
  };

  const openUrl = `${window.location.origin}/boards/${encodeURIComponent(board.boardId)}`;

  return (
    <BoardViewer
      shapes={shapes}
      images={pictures}
      imageRevision={revision}
      theme={theme}
      label={t('embedView.label', { name: board.title })}
      emptyLabel={t('embedView.empty')}
      onPageScroll={showHint}
      onWheelZoom={hideHint}
      zoomBarEnd={
        canFullscreen && (
          <Button
            variant="ghost"
            size="icon"
            className={VIEWER_ICON_BUTTON}
            aria-label={fullscreen ? t('embedView.exitFullscreen') : t('embedView.fullscreen')}
            title={fullscreen ? t('embedView.exitFullscreen') : t('embedView.fullscreen')}
            onClick={toggleFullscreen}
          >
            {fullscreen ? <Shrink /> : <Expand />}
          </Button>
        )
      }
    >
      {(width) => {
        // The pill and the zoom bar share the bottom edge. Narrower, the pill
        // drops the board's name; narrower still, the zoom bar goes.
        const narrow = width > 0 && width < 480;
        return (
          <>
            <div
              aria-hidden={!hint}
              className={cn(
                'pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-center transition-opacity duration-200',
                hint ? 'opacity-100' : 'opacity-0',
              )}
            >
              <p className="rounded-card bg-black/70 px-3 py-2 text-xs text-white">
                {t('embedView.zoomHint', { key: isMac() ? '⌘' : 'Ctrl' })}
              </p>
            </div>

            <a
              href={openUrl}
              target="_blank"
              rel="noopener"
              title={t('embedView.open')}
              className={cn(
                VIEWER_BAR,
                'left-3 h-[38px] max-w-[calc(100%-1.5rem)] gap-2 pr-2.5 pl-2 text-xs no-underline transition-colors hover:bg-(--button-hover-bg) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              )}
            >
              <img
                src="/brand/apple-touch-icon.png"
                alt=""
                className="size-5 shrink-0 rounded-[5px]"
              />
              {!narrow && <span className="min-w-0 truncate font-medium">{board.title}</span>}
              {!narrow && (
                <span
                  aria-hidden="true"
                  className="h-4 w-px shrink-0 bg-(--dock-separator-color)"
                />
              )}
              <span className="shrink-0 whitespace-nowrap text-muted-foreground">
                {t('embedView.open')}
              </span>
              <ArrowUpRight
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </a>

            {/* Free plans carry the badge; a paid workspace's embeds are its own. */}
            {board.badge !== false && (
              <a
                href={env.VITE_WEB_URL}
                target="_blank"
                rel="noopener"
                className={cn(
                  VIEWER_BAR,
                  'top-3 right-3 bottom-auto h-[30px] gap-1.5 pr-2.5 pl-1.5 text-[11px] whitespace-nowrap text-muted-foreground no-underline transition-colors hover:bg-(--button-hover-bg) hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                )}
              >
                <img
                  src="/brand/apple-touch-icon.png"
                  alt=""
                  className="size-4 shrink-0 rounded-[4px]"
                />
                {t('embedView.madeWith')}
              </a>
            )}
          </>
        );
      }}
    </BoardViewer>
  );
}
