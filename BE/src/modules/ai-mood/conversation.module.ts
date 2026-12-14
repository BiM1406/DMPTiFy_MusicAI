import { Module } from '@nestjs/common';
import { AppConfigModule } from '../../config/env.config.js';
import { YouTubeDataApiModule } from '../youtube/youtube-data-api.module.js';
import { ConversationController } from './conversation.controller.js';
import { GeminiClient } from './gemini.client.js';

@Module({
  imports: [AppConfigModule, YouTubeDataApiModule],
  controllers: [ConversationController],
  providers: [GeminiClient],
  exports: [GeminiClient],
})
export class ConversationModule {}
