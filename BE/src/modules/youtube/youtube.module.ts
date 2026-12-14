import { Module } from '@nestjs/common';
import { ItunesCoverService } from './itunes-cover.service.js';
import { LrclibLyricsService } from './lrclib-lyrics.service.js';
import { YouTubeDataApiModule } from './youtube-data-api.module.js';
import { YouTubeMusicService } from './youtube-music.service.js';

@Module({
  imports: [YouTubeDataApiModule],
  providers: [ItunesCoverService, LrclibLyricsService, YouTubeMusicService],
  exports: [YouTubeDataApiModule, YouTubeMusicService, ItunesCoverService, LrclibLyricsService],
})
export class YouTubeModule {}
