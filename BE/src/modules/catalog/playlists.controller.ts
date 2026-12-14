import { Body, Controller, Get, Inject, Param, Patch, Post } from '@nestjs/common';
import { ok } from '../../common/api-response.js';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators.js';
import type { AuthenticatedUser } from '../../common/types/domain.types.js';
import { CatalogService, type CreatePlaylistInput } from './catalog.service.js';

interface UpdatePlaylistSongsBody {
  songIds: string[];
  revision?: number;
}

@Controller('v1/playlists')
export class PlaylistsController {
  constructor(
    @Inject(CatalogService) private readonly catalogService: CatalogService,
  ) {}

  @Public()
  @Get()
  async getPlaylists(@CurrentUser() user?: AuthenticatedUser) {
    const playlists = await this.catalogService.getPlaylists(user?.id);
    return ok(playlists);
  }

  @Public()
  @Get(':id')
  async getPlaylistById(@Param('id') id: string, @CurrentUser() user?: AuthenticatedUser) {
    const playlist = await this.catalogService.getPlaylistById(id, user?.id);
    return ok(playlist);
  }

  @Post()
  async createPlaylist(
    @Body() body: CreatePlaylistInput,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const playlist = await this.catalogService.createPlaylist(body, user.id);
    return ok(playlist);
  }

  @Patch(':id/songs')
  async updatePlaylistSongs(
    @Param('id') id: string,
    @Body() body: UpdatePlaylistSongsBody,
    @CurrentUser() user: Pick<AuthenticatedUser, 'id'>,
  ) {
    const playlist = await this.catalogService.updatePlaylistSongs(id, body?.songIds, user.id, body?.revision);
    return ok(playlist);
  }

  @Patch(':id/visibility')
  async setVisibility(@Param('id') id: string, @Body() body: { visibility?: unknown }, @CurrentUser() user: AuthenticatedUser) {
    return ok(await this.catalogService.setPlaylistVisibility(id, user.id, body?.visibility));
  }
}
