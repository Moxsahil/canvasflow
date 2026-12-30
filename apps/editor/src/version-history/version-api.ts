import type { BoardVersionDrawing, BoardVersionPage } from '@canvasflow/types';
import { t } from '../i18n';
import { WorkspaceApiError, boardUrl, failure } from '../workspace/workspace-api';

/** A board's earlier versions, newest first: the first page, or the one after `before`. */
export async function listVersions(
  boardId: string,
  before?: string | null,
): Promise<BoardVersionPage> {
  const query = before ? `?${new URLSearchParams({ before }).toString()}` : '';
  const res = await fetch(`${boardUrl(boardId)}/versions${query}`, { credentials: 'include' });
  // The board is open on screen, so "no longer available" would be untrue of
  // it: what is missing is the history, from a gateway without these routes.
  if (res.status === 404) throw new WorkspaceApiError(t('history.unavailable'), 404);
  if (!res.ok) throw await failure(res, 'board');
  return ((await res.json()) as { data: BoardVersionPage }).data;
}

/** Keep the board as it is now as a version nothing writes over; throws unless it was. */
export async function keepCurrent(boardId: string): Promise<void> {
  const res = await fetch(`${boardUrl(boardId)}/versions`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!res.ok) throw await failure(res, 'board');
}

/** One version, with what was drawn on it. */
export async function openVersion(
  boardId: string,
  versionId: string,
): Promise<BoardVersionDrawing> {
  const res = await fetch(`${boardUrl(boardId)}/versions/${versionId}`, {
    credentials: 'include',
  });
  // The board is open, so what is missing is the version: past what the plan
  // keeps, or tidied away since the list was read.
  if (res.status === 404) throw new WorkspaceApiError(t('history.gone'), 404);
  if (!res.ok) throw await failure(res, 'board');
  return ((await res.json()) as { data: BoardVersionDrawing }).data;
}
