import type { BoardVersion, BoardVersionDrawing, BoardVersionPage } from '@canvasflow/types';
import { t } from '../i18n';
import {
  WorkspaceApiError,
  boardUrl,
  failure,
  type BoardSummary,
} from '../workspace/workspace-api';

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

/** Refusals that say something a person can act on; any other is told in our own words. */
const TELLING: ReadonlySet<number> = new Set([401, 429]);

/** What to say of a failure if it says something useful itself. */
export function tellingMessage(cause: unknown): string | null {
  return cause instanceof WorkspaceApiError && TELLING.has(cause.status) ? cause.message : null;
}

const labelled = (label: string | null) => ({
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ label }),
});

/**
 * Keep the board as it is now as a version nothing writes over, under a name
 * if it is given one; throws unless it was.
 */
export async function keepCurrent(boardId: string, label?: string): Promise<void> {
  const res = await fetch(`${boardUrl(boardId)}/versions`, {
    method: 'POST',
    credentials: 'include',
    ...(label !== undefined && labelled(label)),
  });
  if (!res.ok) throw await failure(res, 'board');
}

/** Name a version, or with null take its name away; it comes back as it then is. */
export async function nameVersion(
  boardId: string,
  versionId: string,
  label: string | null,
): Promise<BoardVersion> {
  const res = await fetch(`${boardUrl(boardId)}/versions/${versionId}`, {
    method: 'PATCH',
    credentials: 'include',
    ...labelled(label),
  });
  if (!res.ok) throw await failure(res, 'board');
  return ((await res.json()) as { data: BoardVersion }).data;
}

/** Make a new board of a version, with its pictures; this board is left as it is. */
export async function copyVersion(
  boardId: string,
  versionId: string,
  title: string,
): Promise<BoardSummary> {
  const res = await fetch(`${boardUrl(boardId)}/versions/${versionId}/copy`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  });
  if (!res.ok) throw await failure(res, 'board');
  return ((await res.json()) as { data: BoardSummary }).data;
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
