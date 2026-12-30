import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BoardVersion, BoardVersionDrawing, BoardVersionPage } from '@canvasflow/types';
import { ImageCache, type Shape } from '@canvasflow/canvas-engine';
import { sceneShapes } from '../board-viewer/scene-shapes';
import { t } from '../i18n';
import { downloadImage } from '../images/image-client';
import { fetchPreviewImage } from '../link-cards/preview-client';
import { listVersions, openVersion } from './version-api';
import { withChanged, withNewest, withOlder } from './version-list';

/** How often an open history asks for new versions, while the page can be seen. */
const REFRESH_MS = 60_000;

export type VersionList =
  | { status: 'loading' }
  | { status: 'error'; error: string }
  | { status: 'ready'; page: BoardVersionPage };

export interface BoardVersions {
  list: VersionList;
  /** An older page is on its way, or the last one asked for did not come. */
  older: 'idle' | 'loading' | 'failed';
  loadOlder: () => void;
  retry: () => void;
  /** Read the newest again now, for a version that has just been added. */
  refresh: () => void;
  /** Show a version as it has just become: named, or without its name. */
  change: (version: BoardVersion) => void;
}

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : t('common.somethingWentWrong');

/** A board's earlier versions, read when `open` and kept current while it stays so. */
export function useBoardVersions(boardId: string, open: boolean): BoardVersions {
  const [list, setList] = useState<VersionList>({ status: 'loading' });
  const [older, setOlder] = useState<BoardVersions['older']>('idle');
  // Goes up on each opening, so an answer to an earlier one is let go.
  const visit = useRef(0);

  const readNewest = useCallback(async () => {
    const mine = visit.current;
    try {
      const first = await listVersions(boardId);
      if (visit.current !== mine) return;
      setList((held) => ({
        status: 'ready',
        page: held.status === 'ready' ? withNewest(held.page, first) : first,
      }));
    } catch (error) {
      if (visit.current !== mine) return;
      // A list on screen stays there until the next try.
      setList((held) =>
        held.status === 'ready' ? held : { status: 'error', error: messageOf(error) },
      );
    }
  }, [boardId]);

  useEffect(() => {
    if (!open) return;
    visit.current += 1;
    setList({ status: 'loading' });
    setOlder('idle');
    void readNewest();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void readNewest();
    }, REFRESH_MS);
    return () => {
      visit.current += 1;
      window.clearInterval(timer);
    };
  }, [open, readNewest]);

  const nextBefore = list.status === 'ready' ? list.page.nextBefore : null;
  const loadOlder = useCallback(() => {
    if (!nextBefore) return;
    const mine = visit.current;
    setOlder('loading');
    listVersions(boardId, nextBefore).then(
      (next) => {
        if (visit.current !== mine) return;
        setList((held) =>
          held.status === 'ready' ? { status: 'ready', page: withOlder(held.page, next) } : held,
        );
        setOlder('idle');
      },
      () => {
        if (visit.current === mine) setOlder('failed');
      },
    );
  }, [boardId, nextBefore]);

  const retry = useCallback(() => {
    setList({ status: 'loading' });
    void readNewest();
  }, [readNewest]);

  const refresh = useCallback(() => void readNewest(), [readNewest]);

  const change = useCallback((version: BoardVersion) => {
    setList((held) =>
      held.status === 'ready' ? { status: 'ready', page: withChanged(held.page, version) } : held,
    );
  }, []);

  return { list, older, loadOlder, retry, refresh, change };
}

export type VersionScene =
  | { status: 'loading' }
  | { status: 'error'; error: string }
  | { status: 'ready'; shapes: Shape[]; drawing: BoardVersionDrawing };

/** What was drawn on `version`, fetched as it is chosen. */
export function useVersionScene(
  boardId: string,
  version: BoardVersion,
): { scene: VersionScene; retry: () => void } {
  const [held, setHeld] = useState<{ id: string; scene: VersionScene } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const { id } = version;

  useEffect(() => {
    let current = true;
    openVersion(boardId, id).then(
      (drawing) => {
        if (current) {
          setHeld({ id, scene: { status: 'ready', shapes: sceneShapes(drawing.shapes), drawing } });
        }
      },
      (error: unknown) => {
        if (current) setHeld({ id, scene: { status: 'error', error: messageOf(error) } });
      },
    );
    return () => {
      current = false;
    };
  }, [boardId, id, attempt]);

  const retry = useCallback(() => {
    setHeld(null);
    setAttempt((n) => n + 1);
  }, []);
  return { scene: held?.id === id ? held.scene : { status: 'loading' }, retry };
}

/**
 * Caches for a version's pictures, apart from the live board's: that one marks
 * a picture it cannot fetch as broken on the board itself, and nothing about
 * looking back may write to the board.
 */
export function useVersionPictureCaches(boardId: string, token: string | null) {
  const tokenRef = useRef(token);
  tokenRef.current = token;
  return useMemo(
    () => ({
      images: new ImageCache({
        fetch: async (fileId) =>
          tokenRef.current ? downloadImage(boardId, tokenRef.current, fileId) : null,
      }),
      previews: new ImageCache({
        fetch: async (name) =>
          tokenRef.current ? fetchPreviewImage(tokenRef.current, name) : null,
      }),
    }),
    [boardId],
  );
}
