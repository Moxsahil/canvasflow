import type { WorkspacePlan } from '@canvasflow/types';
import { env } from '@/lib/env';
import { t } from '../i18n';

/**
 * Client for the web app's workspace routes.
 *
 * Cross-origin and credentialed, exactly like the share-link and token
 * routes: the editor carries no session of its own, so the browser's cookie
 * for the web app is what authenticates. The editor's own token is scoped to
 * one board and deliberately says nothing about the rest of the account.
 */

export type { WorkspacePlan };
export type WorkspaceRole = 'owner' | 'admin' | 'member';

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  plan: WorkspacePlan;
  logoUrl: string | null;
  /** The caller's role in the workspace, not on any board in it. */
  role: WorkspaceRole;
  boardCount: number;
}

/** The tag colours a board can carry. `gray` is what an untagged board has. */
export type BoardColor = 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'gray';

export interface BoardSummary {
  id: string;
  workspaceId: string;
  title: string;
  visibility: 'private' | 'workspace' | 'public-link';
  color: BoardColor;
  /** ISO-8601, as JSON leaves it. */
  updatedAt: string;
  /** Who made it — with the workspace's admins, who may archive or delete it. */
  ownerId: string;
  /** ISO-8601 while the board is archived: out of the lists, read-only for everyone. */
  archivedAt: string | null;
  /**
   * Your own pin's order key, lowest first, or null when you have not pinned
   * it. Only the board list says; a board a change hands back leaves it out,
   * and whatever the list said stands.
   */
  pin?: string | null;
}

/** A board in the Recycle bin, as its list there shows it. */
export interface DeletedBoard extends BoardSummary {
  /** ISO-8601. */
  deletedAt: string;
  /** ISO-8601: when it is deleted for good. It can be restored until then. */
  purgeAfter: string;
  /** Who deleted it; null for a board deleted before that was recorded. */
  deletedBy: { id: string; name: string } | null;
}

/** A rename, a re-tag, or both. An absent field is left as it is. */
export interface BoardDetailsPatch {
  title?: string;
  color?: BoardColor;
}

/** Carries the status so callers can tell "not signed in" from "went wrong". */
export class WorkspaceApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'WorkspaceApiError';
    this.status = status;
  }
}

function workspacesUrl(path = ''): string {
  return `${env.VITE_WEB_URL}/api/workspaces${path}`;
}

/** A workspace's boards, which the gateway serves. */
function workspaceBoardsUrl(workspaceId: string): string {
  return `${env.VITE_API_URL}/workspaces/${workspaceId}/boards`;
}

/** One board's own record, which the gateway serves. */
export function boardUrl(boardId: string): string {
  return `${env.VITE_API_URL}/boards/${boardId}`;
}

/**
 * Turn a failed response into something worth showing a person.
 *
 * 404 covers both "no such thing" and "not yours" — that ambiguity is
 * deliberate on the server, so this doesn't try to undo it here. `subject`
 * only names what was asked for, since the routes answer for boards as well
 * as workspaces.
 */
export async function failure(
  res: Response,
  subject: 'workspace' | 'board',
): Promise<WorkspaceApiError> {
  if (res.status === 401) {
    return new WorkspaceApiError(t('errors.sessionExpired'), 401);
  }
  if (res.status === 429) {
    return new WorkspaceApiError(t('errors.tooManyTries'), 429);
  }
  if (res.status === 404) {
    return new WorkspaceApiError(
      t(subject === 'board' ? 'errors.boardGone' : 'errors.workspaceGone'),
      404,
    );
  }
  try {
    // The web app's routes answer `error`; the gateway's answer `message`,
    // with `error` as the status's name.
    const body = (await res.json()) as { message?: unknown; error?: unknown };
    const reason = typeof body.message === 'string' ? body.message : body.error;
    if (typeof reason === 'string' && reason) return new WorkspaceApiError(reason, res.status);
  } catch {
    // Fall through to the generic message.
  }
  return new WorkspaceApiError(t('errors.status', { status: res.status }), res.status);
}

export async function listWorkspaces(): Promise<WorkspaceSummary[]> {
  const res = await fetch(workspacesUrl(), { credentials: 'include' });
  if (!res.ok) throw await failure(res, 'workspace');
  const body = (await res.json()) as { data: WorkspaceSummary[] };
  return body.data;
}

export async function listWorkspaceBoards(workspaceId: string): Promise<BoardSummary[]> {
  const res = await fetch(workspaceBoardsUrl(workspaceId), { credentials: 'include' });
  if (!res.ok) throw await failure(res, 'workspace');
  const body = (await res.json()) as { data: BoardSummary[] };
  return body.data;
}

/**
 * Rename a workspace.
 *
 * Refused with 403 for a member who is neither owner nor admin — the switcher
 * hides the control for them, but the server is what actually decides.
 */
export async function renameWorkspace(
  workspaceId: string,
  name: string,
): Promise<WorkspaceSummary> {
  const res = await fetch(workspacesUrl(`/${workspaceId}`), {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw await failure(res, 'workspace');
  const body = (await res.json()) as { data: WorkspaceSummary };
  return body.data;
}

/** What a workspace took with it, so the caller can say so afterwards. */
export interface DeleteWorkspaceResult {
  boardsDeleted: number;
}

/** Delete a workspace and every board in it. Owner only, refused with 403. */
export async function deleteWorkspace(workspaceId: string): Promise<DeleteWorkspaceResult> {
  const res = await fetch(workspacesUrl(`/${workspaceId}`), {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) throw await failure(res, 'workspace');
  const body = (await res.json()) as { data: DeleteWorkspaceResult };
  return body.data;
}

export async function createWorkspace(name: string): Promise<WorkspaceSummary> {
  const res = await fetch(workspacesUrl(), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw await failure(res, 'workspace');
  const body = (await res.json()) as { data: WorkspaceSummary };
  return body.data;
}

export async function createBoard(workspaceId: string, title?: string): Promise<BoardSummary> {
  const res = await fetch(workspaceBoardsUrl(workspaceId), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(title ? { title } : {}),
  });
  if (!res.ok) throw await failure(res, 'workspace');
  const body = (await res.json()) as { data: BoardSummary };
  return body.data;
}

/**
 * Rename a board and/or re-tag it.
 *
 * The board is addressed directly rather than through its workspace: the
 * caller's right to edit it comes from the board, not from where it sits, and
 * a guest admitted by share link has no workspace to route through.
 */
export async function updateBoard(
  boardId: string,
  patch: BoardDetailsPatch,
): Promise<BoardSummary> {
  const res = await fetch(boardUrl(boardId), {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw await failure(res, 'board');
  const body = (await res.json()) as { data: BoardSummary };
  return body.data;
}

/**
 * Delete a board.
 *
 * Addressed directly, like the rename above, and held to a higher bar by the
 * server: the board's owner or an admin of its workspace, not merely someone
 * who may edit it. The returned summary is the board as it was, which is what
 * lets the caller name it in the message afterwards.
 */
export async function deleteBoard(boardId: string): Promise<BoardSummary> {
  const res = await fetch(boardUrl(boardId), {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) throw await failure(res, 'board');
  const body = (await res.json()) as { data: BoardSummary };
  return body.data;
}

/**
 * A workspace's Recycle bin, as far as you may restore it: every board in
 * it if you own or run the workspace, only your own boards otherwise. Most
 * recently deleted first.
 */
export async function listDeletedBoards(workspaceId: string): Promise<DeletedBoard[]> {
  const res = await fetch(`${workspaceBoardsUrl(workspaceId)}/deleted`, {
    credentials: 'include',
  });
  if (!res.ok) throw await failure(res, 'workspace');
  const body = (await res.json()) as { data: DeletedBoard[] };
  return body.data;
}

/** Bring a board back from the Recycle bin, as it was. */
export async function restoreBoard(boardId: string): Promise<BoardSummary> {
  const res = await fetch(`${boardUrl(boardId)}/restore`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!res.ok) throw await failure(res, 'board');
  const body = (await res.json()) as { data: BoardSummary };
  return body.data;
}

/** Delete a board in the Recycle bin for good, now. There is no way back. */
export async function eraseBoard(boardId: string): Promise<void> {
  const res = await fetch(`${boardUrl(boardId)}/forever`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) throw await failure(res, 'board');
}

/**
 * Archive a board: out of everyone's lists and read-only for everyone until it
 * is unarchived. The board's owner or a workspace admin; the server decides.
 */
export async function archiveBoard(boardId: string): Promise<BoardSummary> {
  const res = await fetch(`${boardUrl(boardId)}/archive`, {
    method: 'PUT',
    credentials: 'include',
  });
  if (!res.ok) throw await failure(res, 'board');
  const body = (await res.json()) as { data: BoardSummary };
  return body.data;
}

/** Bring an archived board back: listed again, and editable again. */
export async function unarchiveBoard(boardId: string): Promise<BoardSummary> {
  const res = await fetch(`${boardUrl(boardId)}/archive`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) throw await failure(res, 'board');
  const body = (await res.json()) as { data: BoardSummary };
  return body.data;
}

/**
 * Pin a board to the top of your own sidebar, or move your pin. `position`
 * is the order key it should sort by among your pins, lowest first.
 */
export async function pinBoard(boardId: string, position: string): Promise<void> {
  const res = await fetch(`${boardUrl(boardId)}/pin`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ position }),
  });
  if (!res.ok) throw await failure(res, 'board');
}

/** Take a board off your pins. */
export async function unpinBoard(boardId: string): Promise<void> {
  const res = await fetch(`${boardUrl(boardId)}/pin`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) throw await failure(res, 'board');
}
