import type { BoardId, WorkspaceId, UserId, BoardVersionId, ISODateString } from './primitives.js';

export type BoardVisibility = 'private' | 'workspace' | 'public-link';

/**
 * How long a deleted board stays in Recently deleted, where its owner or a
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

export interface BoardVersion {
  id: BoardVersionId;
  boardId: BoardId;
  authorId: UserId;
  label: string | null;
  createdAt: ISODateString;
  snapshotUrl: string;
  sizeBytes: number;
}
