import { Body, Controller, Post, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AccountThrottlerGuard } from '../auth/account-throttler.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard, type AuthenticatedUser } from '../auth/jwt.guard.js';
import { FlowExplainService } from './flow-explain.service.js';

/**
 * A load test's results explained, for signed-in people who can open the
 * board.
 *
 * The answer is a stream of newline-separated JSON, as a generated diagram
 * is: each line of the explanation as soon as it is written and checked —
 * a sentence of why, a change to try, an idea — and then one `{"t":"end"}`
 * line with the outcome and the month's count.
 */
@Controller('ai/flow')
@UseGuards(JwtAuthGuard, AccountThrottlerGuard)
export class FlowExplainController {
  constructor(private readonly explain: FlowExplainService) {}

  /** Ten a minute: more than anyone reads, and a ceiling on a runaway script. */
  @Post('explain')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async explainResults(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
    @Res() res: Response,
  ): Promise<void> {
    // Somebody who closes the panel stops the writing; listened for before
    // the checks below, which take a few database reads.
    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });
    if (res.socket === null || res.socket.destroyed) controller.abort();

    // Refusals throw from here, before anything is written.
    const start = await this.explain.start(user, body);

    res.status(200);
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const end = await this.explain.write(start, controller.signal, (line) => {
      if (!res.writableEnded) res.write(`${line}\n`);
    });
    if (!res.writableEnded) res.end(`${JSON.stringify(end)}\n`);
  }
}
