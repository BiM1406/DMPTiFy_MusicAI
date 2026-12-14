import { Controller, Get, Module, Query, ServiceUnavailableException } from '@nestjs/common';
import { AppConfigModule } from './config/env.config.js';
import { ok } from './common/api-response.js';
import { VPOP_SHOWCASE_SONGS } from './database/seed-data.js';
import { ConversationModule } from './modules/ai-mood/conversation.module.js';
import { YouTubeDataApiModule } from './modules/youtube/youtube-data-api.module.js';

@Controller('v1/health')
class AiOnlyHealthController {
  @Get('live')
  live() { return { status: 'ok', mode: 'ai-only' }; }

  @Get(['', 'ready'])
  ready() { throw new ServiceUnavailableException('MySQL is not started in AI-only mode'); }
}

// These six sources were blocked in the catalog rights and embed audit.
const unavailable = new Set(['vpop-1', 'vpop-2', 'vpop-4', 'vpop-8', 'vpop-10', 'vpop-15']);
const searchText = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('đ', 'd');

@Controller('v1/songs')
class ShowcaseController {
  @Get()
  songs(@Query('q') query?: string, @Query('mood') mood?: string) {
    const text = typeof query === 'string' ? searchText(query.trim().slice(0, 200)) : '';
    return ok(VPOP_SHOWCASE_SONGS
      .filter(song => (!mood || mood === 'all' || song.mood === mood) &&
        searchText(`${song.title} ${song.artist} ${song.album} ${song.moodLabel}`).includes(text))
      .map(song => ({
        id: song.id, title: song.title, artist: song.artist, album: song.album,
        duration: song.duration, mood: song.mood, moodLabel: song.moodLabel, bpm: song.bpm,
        audioUrl: unavailable.has(song.id) ? '' : song.audioUrl,
        coverUrl: song.id === 'vpop-15' ? '' : song.coverUrl,
      })));
  }
}

@Module({
  imports: [AppConfigModule, YouTubeDataApiModule, ConversationModule],
  controllers: [AiOnlyHealthController, ShowcaseController],
})
export class AiOnlyModule {}
