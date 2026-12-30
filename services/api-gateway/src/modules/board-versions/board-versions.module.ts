import { Module } from '@nestjs/common';
import { WorkspacesModule } from '../workspaces/workspaces.module.js';
import { BoardVersionsController } from './board-versions.controller.js';
import { VersionCopyService } from './version-copy.service.js';

@Module({
  imports: [WorkspacesModule],
  controllers: [BoardVersionsController],
  providers: [VersionCopyService],
})
export class BoardVersionsModule {}
