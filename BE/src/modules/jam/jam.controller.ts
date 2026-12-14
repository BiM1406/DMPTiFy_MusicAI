import { Body, Controller, Get, Inject, Param, Post, Sse } from '@nestjs/common';
import { ok } from '../../common/api-response.js';
import { CurrentUser } from '../../common/decorators/auth.decorators.js';
import type { AuthenticatedUser } from '../../common/types/domain.types.js';
import type { JamActionPayload, JamSongPayload } from './jam.types.js';
import { PersistentJamService } from './persistent-jam.service.js';

@Controller('v1/jam')
export class JamController {
  constructor(@Inject(PersistentJamService) private readonly jam: PersistentJamService) {}

  @Post('rooms')
  async createRoom(@Body() body: { initialSong?: JamSongPayload }, @CurrentUser() user: AuthenticatedUser) {
    return ok(await this.jam.create(user, body?.initialSong?.id));
  }

  @Get('rooms/:code')
  async getRoom(@Param('code') code: string, @CurrentUser() user: AuthenticatedUser) {
    return ok(await this.jam.get(code, user.id));
  }

  @Post('rooms/:code/join')
  async joinRoom(@Param('code') code: string, @CurrentUser() user: AuthenticatedUser) {
    return ok(await this.jam.join(code, user.id));
  }

  @Post('rooms/:code/leave')
  async leaveRoom(@Param('code') code: string, @CurrentUser() user: AuthenticatedUser) {
    return ok(await this.jam.leave(code, user.id));
  }

  @Post('rooms/:code/action')
  async handleAction(@Param('code') code: string, @Body() body: { action: JamActionPayload },
    @CurrentUser() user: AuthenticatedUser) {
    return ok(await this.jam.act(code, user, body?.action));
  }

  @Sse('rooms/:code/stream')
  streamRoom(@Param('code') code: string, @CurrentUser() user: AuthenticatedUser) {
    return this.jam.stream(code, user.id);
  }
}
