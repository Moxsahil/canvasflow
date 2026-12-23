import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  nextUsageMonth,
  refundDiagram,
  reserveDiagram,
  resolveBoardAccess,
  workspacePlan,
  type BoardAccess,
} from '@canvasflow/db';
import {
  DIAGRAM_LIMIT_REACHED,
  PLAN_ALLOWANCES,
  PLAN_NAMES,
  type DiagramUsage,
  type FlowExplainEnd,
  type FlowExplainRequest,
} from '@canvasflow/types';
import { DatabaseService } from '../../infra/database/database.service.js';
import type { AuthenticatedUser } from '../auth/jwt.guard.js';
import { DIAGRAM_WRITER, type DiagramWriter } from './diagram-writer.js';
import { readExplainRequest, runFlowExplain } from './flow-explain-run.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An explanation that has been counted and may now be written. */
export interface FlowExplainStart {
  userId: string;
  request: FlowExplainRequest;
  /** The month it was counted in, which is the one a refund goes back to. */
  month: string;
  usage: DiagramUsage;
}

/**
 * A load test's results explained by the AI, for anyone signed in who can
 * open the board — reading a test's results is not changing the board, so a
 * viewer may ask what they mean. It is one of the month's AI uses, the same
 * allowance generated diagrams count against, given back when no
 * explanation comes.
 */
@Injectable()
export class FlowExplainService {
  private readonly logger = new Logger(FlowExplainService.name);

  constructor(
    private readonly database: DatabaseService,
    @Inject(DIAGRAM_WRITER) private readonly writer: DiagramWriter | null,
  ) {}

  /** Check everything and count the explanation, or refuse before anything is sent. */
  async start(user: AuthenticatedUser, body: unknown): Promise<FlowExplainStart> {
    const request = readExplainRequest(body);
    const access = await this.boardFor(user, request.boardId);
    if (!this.writer) {
      throw new ServiceUnavailableException({
        message: 'The AI isn’t set up on this server.',
        error: 'Service Unavailable',
        code: 'diagrams-unavailable',
      });
    }

    const now = new Date();
    const plan = await workspacePlan(this.database.db, access.workspaceId);
    const limit = PLAN_ALLOWANCES[plan].diagramsPerMonth;
    const reserved = await reserveDiagram(this.database.db, {
      userId: user.id,
      limit,
      now,
      cost: 1,
    });
    if (!reserved.ok) {
      throw new HttpException(
        {
          message: `You’ve used all ${limit} AI uses included with ${PLAN_NAMES[plan]} this month. Upgrade for more, or wait until the 1st.`,
          error: 'Payment Required',
          code: DIAGRAM_LIMIT_REACHED,
        },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }
    return {
      userId: user.id,
      request,
      month: reserved.month,
      usage: { plan, used: reserved.used, limit, resetsAt: nextUsageMonth(now).toISOString() },
    };
  }

  /**
   * Write the explanation, a checked line at a time through `emit`, and say
   * how it went. With no sentence of it passed on — the model failed, said
   * nothing usable, or the person left first — the use is given back.
   */
  async write(
    start: FlowExplainStart,
    signal: AbortSignal,
    emit: (line: string) => void,
  ): Promise<FlowExplainEnd> {
    let why = 0;
    let failure: FlowExplainEnd['reason'] | null;
    try {
      if (signal.aborted) throw new Error('caller left');
      const result = await runFlowExplain({
        writer: this.writer!,
        request: start.request,
        signal,
        emit,
      });
      why = result.why;
      failure = result.failure;
    } catch (error) {
      if (!signal.aborted) this.logger.error(`Explanation failed: ${String(error)}`);
      failure = 'unavailable';
    }

    if (why === 0) {
      try {
        await refundDiagram(this.database.db, {
          userId: start.userId,
          month: start.month,
          cost: 1,
        });
      } catch (error) {
        this.logger.error(`Explanation refund failed for ${start.userId}: ${String(error)}`);
      }
      return {
        t: 'end',
        ok: false,
        usage: { ...start.usage, used: Math.max(start.usage.used - 1, 0) },
        reason: failure ?? 'unavailable',
      };
    }
    return { t: 'end', ok: true, usage: start.usage };
  }

  /** The board, for somebody signed in to an account who may at least see it. */
  private async boardFor(user: AuthenticatedUser, boardId: string): Promise<BoardAccess> {
    if (!user.sessionId) {
      throw new ForbiddenException({
        message: 'Sign in to use the AI.',
        error: 'Forbidden',
        code: 'sign-in-required',
      });
    }
    if (!UUID.test(boardId)) {
      throw new BadRequestException('Say which board the load test is on.');
    }
    const access = await resolveBoardAccess(this.database.db, user.id, boardId);
    // 404 rather than 403 for "exists but not yours": board ids are not probeable.
    if (!access) throw new NotFoundException(`Board ${boardId} not found`);
    return access;
  }
}
