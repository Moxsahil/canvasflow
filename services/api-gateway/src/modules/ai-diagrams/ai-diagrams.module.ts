import { Module } from '@nestjs/common';
import { parseEnv } from '../../config/env.js';
import { AiDiagramsController } from './ai-diagrams.controller.js';
import { AiDiagramsService } from './ai-diagrams.service.js';
import { AnthropicDiagramWriter, DIAGRAM_WRITER } from './diagram-writer.js';
import { FlowExplainController } from './flow-explain.controller.js';
import { FlowExplainService } from './flow-explain.service.js';

/**
 * Diagrams generated from a description, and load tests explained. Without
 * an Anthropic key the writer is absent and the routes say so, while every
 * other route carries on.
 */
@Module({
  controllers: [AiDiagramsController, FlowExplainController],
  providers: [
    AiDiagramsService,
    FlowExplainService,
    {
      provide: DIAGRAM_WRITER,
      useFactory: () => {
        const key = parseEnv().ANTHROPIC_API_KEY;
        return key ? new AnthropicDiagramWriter(key) : null;
      },
    },
  ],
})
export class AiDiagramsModule {}
