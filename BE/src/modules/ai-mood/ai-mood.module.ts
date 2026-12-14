import { Module } from '@nestjs/common';
import { YouTubeModule } from '../youtube/youtube.module.js';
import { AiMoodController } from './ai-mood.controller.js';
import { AiMoodService } from './ai-mood.service.js';
import { ConversationModule } from './conversation.module.js';
import { MoodFallbackEngine } from './mood-fallback.engine.js';

@Module({
  imports: [YouTubeModule, ConversationModule],
  controllers: [AiMoodController],
  providers: [MoodFallbackEngine, AiMoodService],
  exports: [AiMoodService],
})
export class AiMoodModule {}
