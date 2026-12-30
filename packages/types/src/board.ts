import type { WorkspacePlan } from './plans.js';
import type { BoardId, WorkspaceId, UserId, ISODateString } from './primitives.js';

export type BoardVisibility = 'private' | 'workspace' | 'public-link';

/**
 * How long a deleted board stays in the Recycle bin, where its owner or a
 * workspace admin can restore it, before it is erased for good.
 */
export const BOARD_TRASH_DAYS = 30;

/** The tag colour beside a board in the switcher. `gray` means untagged. */
export type BoardColor = 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'gray';

export interface Board {
  id: BoardId;
  workspaceId: WorkspaceId;
  title: string;
  ownerId: UserId;
  visibility: BoardVisibility;
  color: BoardColor;
  thumbnailUrl: string | null;
  createdAt: ISODateString;
  updatedAt: ISODateString;
  deletedAt: ISODateString | null;
}

/** The longest a version's name can be. */
export const BOARD_VERSION_NAME_MAX = 80;

/** One version in a board's history, as the list shows it. */
export interface BoardVersion {
  id: string;
  /** A name somebody gave it; null for one saved by itself. */
  label: string | null;
  /** When the board looked like this, as an ISO date. */
  savedAt: string;
  /** Whose change was the last in it. */
  author: { id: string; name: string };
}

/** `GET /boards/:id/versions`: newest first. */
export interface BoardVersionPage {
  versions: BoardVersion[];
  /** Ask again with `?before=` this for older ones; null at the end. */
  nextBefore: string | null;
  plan: WorkspacePlan;
  /** How far back the plan lets a board's history go, in days; null for all of it. */
  historyDays: number | null;
}

/** `GET /boards/:id/versions/:versionId`: the version and what was drawn. */
export interface BoardVersionDrawing extends BoardVersion {
  /** Plain shapes, as the board's document stores them. */
  shapes: Record<string, unknown>[];
  /** Each box's load test settings; absent from a version that kept none. */
  flowSettings?: Record<string, unknown>;
  /** The board's saved load test scenarios, likewise. */
  flowScenarios?: Record<string, unknown>;
}
