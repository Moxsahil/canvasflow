import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  boardPictures,
  createBoardCopy,
  ensureDefaultWorkspace,
  storageAllowanceGb,
  storageUsage,
  type BoardAccess,
  type BoardSummary,
  type CopiedPicture,
} from '@canvasflow/db';
import type { BoardVersionDrawing } from '@canvasflow/types';
import { DatabaseService } from '../../infra/database/database.service.js';
import { StorageService } from '../../infra/storage/storage.service.js';
import type { AuthenticatedUser } from '../auth/jwt.guard.js';
import { imageObjectKey } from '../images/images.service.js';
import { WorkspaceEventsService } from '../workspaces/workspace-events.service.js';
import { documentOf, picturesIn } from './version-copy.js';

const BYTES_PER_GB = 1024 ** 3;

/** Pictures copied at once: quick for a full board, without crowding storage. */
const COPIES_AT_ONCE = 8;

/**
 * An earlier version as a board of its own, owned by whoever asked.
 *
 * It goes in the same workspace when they are in it, and in their own when
 * they were let onto the board by link. Its pictures are copied, since a
 * board's pictures go when the board does, and count against the new owner.
 */
@Injectable()
export class VersionCopyService {
  private readonly logger = new Logger(VersionCopyService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly storage: StorageService,
    private readonly events: WorkspaceEventsService,
  ) {}

  async copy(
    access: BoardAccess,
    user: AuthenticatedUser,
    drawing: BoardVersionDrawing,
    title: string | undefined,
  ): Promise<BoardSummary> {
    const db = this.database.db;
    const snapshot = documentOf(drawing);
    const pictures = await boardPictures(db, access.boardId, picturesIn(drawing));
    await this.requireRoom(user.id, snapshot.length, pictures);

    const workspaceId =
      access.workspaceRole !== null
        ? access.workspaceId
        : await ensureDefaultWorkspace(db, { userId: user.id, userName: user.name });

    // The files first and the board last, so a board is never made with
    // pictures missing. What a failure leaves behind is in a folder no board
    // has, and is taken away again.
    const id = randomUUID();
    try {
      const copied = await this.copyFiles(access.boardId, id, pictures);
      const board = await createBoardCopy(db, {
        id,
        userId: user.id,
        workspaceId,
        ...(title ? { title } : {}),
        snapshot,
        pictures: copied,
      });
      if (!board) throw new NotFoundException('Workspace not found');
      this.events.changed(workspaceId);
      return board;
    } catch (error) {
      if (pictures.length > 0 && this.storage.isConfigured) {
        await this.storage.deleteObjects(pictures.map(({ fileId }) => imageObjectKey(id, fileId)));
      }
      throw error;
    }
  }

  /** As for adding a picture: a drawing alone is never refused for want of room. */
  private async requireRoom(
    userId: string,
    drawingBytes: number,
    pictures: readonly CopiedPicture[],
  ): Promise<void> {
    if (pictures.length === 0) return;
    const db = this.database.db;
    const [usage, allowanceGb] = await Promise.all([
      storageUsage(db, userId),
      storageAllowanceGb(db, userId),
    ]);
    const needed = pictures.reduce((sum, { sizeBytes }) => sum + sizeBytes, drawingBytes);
    if (usage.totalBytes + needed > allowanceGb * BYTES_PER_GB) {
      throw new ConflictException({
        message: `No room for a copy: its pictures would take you past the ${allowanceGb} GB of your plan's storage. Delete pictures or boards, or upgrade the plan.`,
        error: 'Conflict',
        code: 'storage-full',
      });
    }
  }

  /**
   * The pictures that were copied. One whose file never arrived is left out:
   * the version shows a gap there too, and the copy shows the same.
   */
  private async copyFiles(
    from: string,
    to: string,
    pictures: readonly CopiedPicture[],
  ): Promise<CopiedPicture[]> {
    const copied: CopiedPicture[] = [];
    for (let i = 0; i < pictures.length; i += COPIES_AT_ONCE) {
      const batch = pictures.slice(i, i + COPIES_AT_ONCE);
      // Settled, not raced: nothing may still be arriving when what was
      // copied is taken away again.
      const results = await Promise.allSettled(
        batch.map(({ fileId }) =>
          this.storage.copyObject({
            from: imageObjectKey(from, fileId),
            to: imageObjectKey(to, fileId),
          }),
        ),
      );
      for (const [at, result] of results.entries()) {
        if (result.status === 'rejected') {
          this.logger.error(
            `Copying a picture of board ${from} failed: ${
              result.reason instanceof Error ? result.reason.message : String(result.reason)
            }`,
          );
          throw new ServiceUnavailableException('The pictures could not be copied.');
        }
        if (result.value) copied.push(batch[at]!);
      }
    }
    return copied;
  }
}
