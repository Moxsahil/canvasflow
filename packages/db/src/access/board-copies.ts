import { and, eq, inArray } from 'drizzle-orm';
import type { Database } from '../client.js';
import { boardImages, type BoardImageRow } from '../schema/board-images.js';
import { boardUpdates } from '../schema/board-updates.js';
import { createBoardInWorkspace, type BoardSummary } from './workspaces.js';

/** A picture as a copy of a board needs it: everything but whose it was. */
export type CopiedPicture = Pick<BoardImageRow, 'fileId' | 'mimeType' | 'sizeBytes'>;

/** Which of these pictures the board has a record of. */
export async function boardPictures(
  db: Database,
  boardId: string,
  fileIds: readonly string[],
): Promise<CopiedPicture[]> {
  if (fileIds.length === 0) return [];
  return db
    .select({
      fileId: boardImages.fileId,
      mimeType: boardImages.mimeType,
      sizeBytes: boardImages.sizeBytes,
    })
    .from(boardImages)
    .where(and(eq(boardImages.boardId, boardId), inArray(boardImages.fileId, [...fileIds])));
}

/**
 * A new board that starts with a drawing and its pictures, all of it or none.
 * The pictures' files are already in the new board's folder, which is why its
 * id is chosen before it exists.
 *
 * Null for a workspace the caller isn't in, as `createBoardInWorkspace`
 * answers.
 */
export async function createBoardCopy(
  db: Database,
  input: {
    id: string;
    userId: string;
    workspaceId: string;
    title?: string;
    /** The whole document, as one Yjs update. */
    snapshot: Uint8Array;
    pictures: readonly CopiedPicture[];
  },
): Promise<BoardSummary | null> {
  const { id, userId, snapshot, pictures } = input;
  return db.transaction(async (tx) => {
    const board = await createBoardInWorkspace(tx, input);
    if (!board) return null;
    await tx.insert(boardUpdates).values({
      boardId: id,
      authorId: userId,
      update: snapshot,
      sizeBytes: snapshot.length,
    });
    if (pictures.length > 0) {
      await tx.insert(boardImages).values(
        pictures.map(({ fileId, mimeType, sizeBytes }) => ({
          boardId: id,
          fileId,
          mimeType,
          sizeBytes,
          uploadedBy: userId,
        })),
      );
    }
    return board;
  });
}
