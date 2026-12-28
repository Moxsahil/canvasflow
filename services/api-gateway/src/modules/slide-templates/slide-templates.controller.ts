import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  createSlideTemplate,
  deleteSlideTemplate,
  listSlideTemplates,
  parseLibraryName,
  parseSlideTemplateInput,
  readSlideTemplateShapes,
  renameSlideTemplate,
  type SlideTemplateSummary,
} from '@canvasflow/db';
import { DatabaseService } from '../../infra/database/database.service.js';
import { AccountThrottlerGuard } from '../auth/account-throttler.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { type AuthenticatedUser, JwtAuthGuard } from '../auth/jwt.guard.js';
import { requireAccount } from '../auth/require-account.js';

const SIGN_UP = 'Sign up to save slides as a template';
const NOT_YOURS = 'That template is not one of yours';

/**
 * Slides a person saved to start other presentations from.
 *
 * Every route acts on the caller's own and no one else's: an id that belongs
 * to somebody else answers exactly as one that does not exist.
 */
@Controller('slide-templates')
@UseGuards(JwtAuthGuard, AccountThrottlerGuard)
export class SlideTemplatesController {
  constructor(private readonly database: DatabaseService) {}

  /** The list, without the shapes: those are read a template at a time. */
  @Get()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async list(@CurrentUser() user: AuthenticatedUser): Promise<{ data: SlideTemplateSummary[] }> {
    await requireAccount(this.database.db, user, SIGN_UP);
    return { data: await listSlideTemplates(this.database.db, user.id) };
  }

  @Get(':id')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async read(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ data: { shapes: unknown[] } }> {
    await requireAccount(this.database.db, user, SIGN_UP);
    const shapes = await readSlideTemplateShapes(this.database.db, user.id, id);
    if (!shapes) throw new NotFoundException(NOT_YOURS);
    return { data: { shapes } };
  }

  @Post()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(201)
  async create(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ data: SlideTemplateSummary }> {
    await requireAccount(this.database.db, user, SIGN_UP);
    const parsed = parseSlideTemplateInput(body);
    if (!parsed.ok) throw new BadRequestException(parsed.error);

    const result = await createSlideTemplate(this.database.db, user.id, parsed.value);
    if (!result.ok) {
      throw new ConflictException('There is no room for another template. Delete one first.');
    }
    return { data: result.template };
  }

  @Patch(':id')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async rename(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ data: SlideTemplateSummary }> {
    await requireAccount(this.database.db, user, SIGN_UP);
    const parsed = parseLibraryName((body as { name?: unknown } | null)?.name);
    if (!parsed.ok) throw new BadRequestException(parsed.error);

    const template = await renameSlideTemplate(this.database.db, user.id, id, parsed.name);
    if (!template) throw new NotFoundException(NOT_YOURS);
    return { data: template };
  }

  @Delete(':id')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @HttpCode(204)
  async remove(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    await requireAccount(this.database.db, user, SIGN_UP);
    if (!(await deleteSlideTemplate(this.database.db, user.id, id))) {
      throw new NotFoundException(NOT_YOURS);
    }
  }
}
