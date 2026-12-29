import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  listBoardVersions,
  readBoardVersion,
  resolveBoardAccess,
  workspacePlan,
} from '@canvasflow/db';
import {
  PLAN_ALLOWANCES,
  type BoardVersionDrawing,
  type BoardVersionPage,
  type WorkspacePlan,
} from '@canvasflow/types';
import { DatabaseService } from '../../infra/database/database.service.js';
import { AccountThrottlerGuard } from '../auth/account-throttler.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard, type AuthenticatedUser } from '../auth/jwt.guard.js';
import { requireAccount } from '../auth/require-account.js';

const BOARD_ID = new ParseUUIDPipe({ version: '4' });

/**
 * A board's version history: the list of earlier versions, and one of them.
 *
 * For people with an account who are the board's owner or an editor of it. An
 * old version can hold what somebody has since erased on purpose, so a viewer
 * and a guest are told no; anyone who cannot open the board at all gets 404.
 * Being archived does not matter here: nothing is changed by looking.
 *
 * How far back it goes is the workspace's plan, asked on every request, for
 * the list and for a version opened by its id alike.
 */
@Controller('boards/:boardId/versions')
@UseGuards(JwtAuthGuard, AccountThrottlerGuard)
export class BoardVersionsController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Header('Cache-Control', 'private, no-store')
  async list(
    @Param('boardId', BOARD_ID) boardId: string,
    @Query('before') before: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ data: BoardVersionPage }> {
    const from = readBefore(before);
    const { plan, historyDays } = await this.enter(boardId, user);
    const page = await listBoardVersions(this.database.db, {
      boardId,
      historyDays,
      ...(from ? { before: from } : {}),
    });
    return {
      data: {
        versions: page.versions,
        nextBefore: page.nextBefore?.toISOString() ?? null,
        plan,
        historyDays,
      },
    };
  }

  @Get(':versionId')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @Header('Cache-Control', 'private, no-store')
  async open(
    @Param('boardId', BOARD_ID) boardId: string,
    @Param('versionId', BOARD_ID) versionId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ data: BoardVersionDrawing }> {
    const { historyDays } = await this.enter(boardId, user);
    const found = await readBoardVersion(this.database.db, { boardId, versionId, historyDays });
    // One answer for a version that never was, one of another board's, and one
    // the plan no longer reaches.
    if (!found) throw new NotFoundException('This version is no longer available.');
    const { shapes } = found.drawing as Pick<BoardVersionDrawing, 'shapes'>;
    return { data: { ...found.version, shapes } };
  }

  private async enter(
    boardId: string,
    user: AuthenticatedUser,
  ): Promise<{ plan: WorkspacePlan; historyDays: number | null }> {
    const db = this.database.db;
    const access = await resolveBoardAccess(db, user.id, boardId);
    if (!access) throw new NotFoundException(`Board ${boardId} not found`);
    if (access.role === 'viewer') {
      throw new ForbiddenException('Only people who can edit this board can see its history.');
    }
    await requireAccount(db, user, 'Create an account to see a board’s history.');
    const plan = await workspacePlan(db, access.workspaceId);
    return { plan, historyDays: PLAN_ALLOWANCES[plan].historyDays };
  }
}

function readBefore(value: unknown): Date | null {
  if (value === undefined) return null;
  const date = typeof value === 'string' ? new Date(value) : new Date(NaN);
  if (Number.isNaN(date.getTime())) throw new BadRequestException('`before` must be a date.');
  return date;
}
