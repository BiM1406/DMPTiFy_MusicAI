import {
  Controller,
  Body,
  Headers,
  Put,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ok } from '../../common/api-response.js';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators.js';
import type { AuthenticatedUser } from '../../common/types/domain.types.js';
import { CatalogService, type CatalogView } from './catalog.service.js';
import { ListeningService } from './listening.service.js';
import { RateLimit } from '../../common/decorators/rate-limit.decorator.js';

@Controller('v1/songs')
export class SongsController {
  constructor(
    @Inject(CatalogService) private readonly catalogService: CatalogService,
    @Inject(ListeningService) private readonly listening: ListeningService,
  ) {}

  @Public()
  @Get()
  async getSongs(
    @Query('mood') mood?: string,
    @Query('q') q?: string,
    @Query('view') view?: CatalogView,
    @CurrentUser() user?: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const songs = await this.catalogService.getSongs({ mood, q, view }, user?.id);
    const paginated = this.catalogService.paginateSongs(songs, page, limit);
    return paginated.meta
      ? ok(paginated.items, { ...paginated.meta })
      : ok(paginated.items);
  }

  @Public()
  @Get('charts')
  async getCharts(
    @CurrentUser() user?: AuthenticatedUser,
    @Query('period') period?: string,
    @Query('mood') mood?: string,
  ) {
    const songs = await this.catalogService.getCharts(user?.id, { period, mood });
    return ok(songs);
  }

  @Public()
  @Get('youtube-search')
  async searchYouTube(
    @Query('q') q?: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const songs = await this.catalogService.searchYouTube(q ?? '', user?.id);
    return ok(songs);
  }

  @Public()
  @Get(':id/lyrics')
  async getLyrics(@Param('id') id: string, @CurrentUser() user?: AuthenticatedUser) {
    const lyrics = await this.catalogService.getSongLyrics(id, user?.id);
    return ok(lyrics);
  }

  @Public()
  @Get(':id/sources')
  async sources(@Param('id') id: string, @CurrentUser() user?: AuthenticatedUser) {
    return ok(await this.catalogService.getSongSources(id, user?.id));
  }

  @Public()
  @Get(':id')
  async getSongById(@Param('id') id: string, @CurrentUser() user?: AuthenticatedUser) {
    const song = await this.catalogService.getSongById(id, user?.id);
    return ok(song);
  }

  @Public()
  @RateLimit({ limit: 40, windowMs: 60_000 })
  @Post(':id/play')
  @HttpCode(HttpStatus.OK)
  async recordPlay(@Param('id') id: string, @Body() body: { requestKey?: unknown },
    @Headers('x-guest-id') guest: string | undefined, @CurrentUser() user?: AuthenticatedUser) {
    return ok(await this.listening.start(id, body?.requestKey, this.listening.actor(user, guest), user));
  }

  @Post(':id/like')
  @HttpCode(HttpStatus.OK)
  async toggleLike(@Param('id') id: string, @CurrentUser() user?: AuthenticatedUser) {
    const result = await this.catalogService.toggleLike(id, user?.id);
    return ok(result);
  }

  @Put(':id/like')
  async setLike(@Param('id') id: string, @Body() body: { liked?: unknown }, @CurrentUser() user: AuthenticatedUser) {
    return ok(await this.catalogService.setLike(id, user.id, body?.liked));
  }

  @Public()
  @Post(':id/resolve-embeddable')
  @HttpCode(HttpStatus.OK)
  async resolveEmbeddable(
    @Param('id') id: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const song = await this.catalogService.resolveEmbeddable(id, user?.id);
    return ok(song);
  }
}
