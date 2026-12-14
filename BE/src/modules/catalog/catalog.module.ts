import { Module } from '@nestjs/common';
import { YouTubeModule } from '../youtube/youtube.module.js';
import { CatalogService } from './catalog.service.js';
import { PlaylistsController } from './playlists.controller.js';
import { SongsController } from './songs.controller.js';
import { ListeningController } from './listening.controller.js';
import { ListeningService } from './listening.service.js';

@Module({
  imports: [YouTubeModule],
  controllers: [SongsController, PlaylistsController, ListeningController],
  providers: [CatalogService, ListeningService],
  exports: [CatalogService],
})
export class CatalogModule {}
