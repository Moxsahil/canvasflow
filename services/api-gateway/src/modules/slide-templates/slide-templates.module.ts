import { Module } from '@nestjs/common';
import { SlideTemplatesController } from './slide-templates.controller.js';

@Module({ controllers: [SlideTemplatesController] })
export class SlideTemplatesModule {}
