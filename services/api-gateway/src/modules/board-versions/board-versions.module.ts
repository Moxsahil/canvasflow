import { Module } from '@nestjs/common';
import { BoardVersionsController } from './board-versions.controller.js';

@Module({
  controllers: [BoardVersionsController],
})
export class BoardVersionsModule {}
