import { Module } from '@nestjs/common';
import { MusicDiscoveryController } from './music-discovery.controller.js';
import { YouTubeDataApiService } from './youtube-data-api.service.js';

@Module({
  controllers: [MusicDiscoveryController],
  providers: [YouTubeDataApiService],
  exports: [YouTubeDataApiService],
})
export class YouTubeDataApiModule {}
