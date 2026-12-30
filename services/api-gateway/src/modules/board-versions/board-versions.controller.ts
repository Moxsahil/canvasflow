import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Headers,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  canEdit,
  listBoardVersions,
  nameBoardVersion,
  parseVersionName,
  readBoardVersion,
  resolveBoardAccess,
  workspacePlan,
  type BoardAccess,
  type BoardSummary,
} from '@canvasflow/db';
import {
  PLAN_ALLOWANCES,
  type BoardVersion,
  type BoardVersionDrawing,
  type BoardVersionPage,
  type WorkspacePlan,
} from '@canvasflow/types';
import { isAllowedOrigin } from '../../common/allowed-origins.js';
import { parseEnv } from '../../config/env.js';
import { DatabaseService } from '../../infra/database/database.service.js';
import { SYNC_PURPOSE, SyncInternalService } from '../../infra/sync/sync-internal.service.js';
import { AccountThrottlerGuard } from '../auth/account-throttler.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard, type AuthenticatedUser } from '../auth/jwt.guard.js';
import { requireAccount } from '../auth/require-account.js';
import { MAX_BOARD_TITLE } from '../boards/board-details.js';
import { VersionCopyService } from './version-copy.service.js';

const BOARD_ID = new ParseUUIDPipe({ version: '4' });

/** Longer than the sync-server usually gets: a large board takes a moment to read and compress. */
const KEEP_TIMEOUT_MS = 10_000;

/**
 * A board's version history: the list of earlier versions, one of them,
 * keeping the board as it is now, naming versions, and making a new board of
 * one.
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
  private readonly env = parseEnv();

  constructor(
    private readonly database: DatabaseService,
    private readonly sync: SyncInternalService,
    private readonly copies: VersionCopyService,
  ) {}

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
    const { shapes, flowSettings, flowScenarios } = found.drawing as BoardVersionDrawing;
    return {
      data: {
        ...found.version,
        shapes,
        ...(flowSettings && { flowSettings }),
        ...(flowScenarios && { flowScenarios }),
      },
    };
  }

  /**
   * Keep the board as it is now as a version nothing writes over. The editor
   * asks before it brings an earlier one back, and leaves the board alone
   * unless this worked. Bringing it back is an edit like any other, made in
   * the editor, so this needs whoever asks to be able to edit now: an archived
   * board is looked at and no more.
   *
   * With a `label`, the board is kept under that name, which is how somebody
   * saves a version themselves.
   */
  @Post()
  @HttpCode(204)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async keep(
    @Param('boardId', BOARD_ID) boardId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    const given = labelIn(body);
    const label = given === undefined ? null : readName(given);
    await this.enterToChange(boardId, user);
    const kept = await this.sync.ask<{ ok: true }>(
      '/internal/keep-version',
      SYNC_PURPOSE.keepVersion,
      { boardId, userId: user.id, ...(label === null ? {} : { label }) },
      KEEP_TIMEOUT_MS,
    );
    if (!kept) {
      throw new ServiceUnavailableException('The board as it is now could not be saved.');
    }
  }

  /** Name a version, or with a null `label` take its name away. */
  @Patch(':versionId')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async name(
    @Param('boardId', BOARD_ID) boardId: string,
    @Param('versionId', BOARD_ID) versionId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ data: BoardVersion }> {
    const given = labelIn(body);
    const label = given === null ? null : readName(given);
    const { historyDays } = await this.enterToChange(boardId, user);
    const version = await nameBoardVersion(this.database.db, {
      boardId,
      versionId,
      historyDays,
      label,
    });
    if (!version) throw new NotFoundException('This version is no longer available.');
    return { data: version };
  }

  /**
   * Make a new board of a version, leaving this one alone — so, like looking,
   * it can be done on an archived board. Ten a minute: each may copy a board's
   * worth of pictures.
   */
  @Post(':versionId/copy')
  @HttpCode(201)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async copy(
    @Param('boardId', BOARD_ID) boardId: string,
    @Param('versionId', BOARD_ID) versionId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
    @Headers('origin') origin: string | undefined,
  ): Promise<{ data: BoardSummary }> {
    if (!isAllowedOrigin(origin, this.env)) {
      throw new ForbiddenException('Cross-origin requests are not allowed');
    }
    const { access, historyDays } = await this.enter(boardId, user);
    const found = await readBoardVersion(this.database.db, { boardId, versionId, historyDays });
    if (!found) throw new NotFoundException('This version is no longer available.');

    // No title, or an unusable one, is an untitled board, as for a new one.
    const raw = (body as { title?: unknown } | null | undefined)?.title;
    const title = typeof raw === 'string' ? raw.trim().slice(0, MAX_BOARD_TITLE) : '';
    const drawing = found.drawing as BoardVersionDrawing;
    return { data: await this.copies.copy(access, user, drawing, title || undefined) };
  }

  private async enterToChange(boardId: string, user: AuthenticatedUser) {
    const entered = await this.enter(boardId, user);
    if (!canEdit(entered.access)) {
      throw new ForbiddenException('This board is archived, so it can’t be changed.');
    }
    return entered;
  }

  private async enter(
    boardId: string,
    user: AuthenticatedUser,
  ): Promise<{ plan: WorkspacePlan; historyDays: number | null; access: BoardAccess }> {
    const db = this.database.db;
    const access = await resolveBoardAccess(db, user.id, boardId);
    if (!access) throw new NotFoundException(`Board ${boardId} not found`);
    if (access.role === 'viewer') {
      throw new ForbiddenException('Only people who can edit this board can see its history.');
    }
    await requireAccount(db, user, 'Create an account to see a board’s history.');
    const plan = await workspacePlan(db, access.workspaceId);
    return { plan, historyDays: PLAN_ALLOWANCES[plan].historyDays, access };
  }
}

const labelIn = (body: unknown) => (body as { label?: unknown } | null | undefined)?.label;

function readName(value: unknown): string {
  const parsed = parseVersionName(value);
  if (!parsed.ok) throw new BadRequestException(parsed.error);
  return parsed.name;
}

function readBefore(value: unknown): Date | null {
  if (value === undefined) return null;
  const date = typeof value === 'string' ? new Date(value) : new Date(NaN);
  if (Number.isNaN(date.getTime())) throw new BadRequestException('`before` must be a date.');
  return date;
}
