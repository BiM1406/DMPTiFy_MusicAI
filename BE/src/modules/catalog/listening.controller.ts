import { Body, Controller, Get, Headers, Inject, Param, Patch, Post, Query } from '@nestjs/common';
import { ok } from '../../common/api-response.js';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators.js';
import { RateLimit } from '../../common/decorators/rate-limit.decorator.js';
import type { AuthenticatedUser } from '../../common/types/domain.types.js';
import { ListeningService } from './listening.service.js';

@Controller('v1')
export class ListeningController {
  constructor(@Inject(ListeningService) private readonly service: ListeningService) {}

  @Public()
  @RateLimit({ limit: 40, windowMs: 60_000 })
  @Post('listening/:id/complete')
  async complete(@Param('id') id: string, @Body() body: { listenedSeconds?: unknown },
    @Headers('x-guest-id') guest: string | undefined, @CurrentUser() user?: AuthenticatedUser) {
    return ok(await this.service.complete(id, body?.listenedSeconds, this.service.actor(user, guest)));
  }

  @Get('listening/history')
  async history(@CurrentUser() user: AuthenticatedUser, @Query('cursor') cursor?: string) {
    return ok(await this.service.history(user.id, cursor));
  }

  @Get('users/me/playback-preferences')
  async preferences(@CurrentUser() user: AuthenticatedUser) {
    return ok(await this.service.preferences(user.id));
  }

  @Patch('users/me/playback-preferences')
  async savePreferences(@CurrentUser() user: AuthenticatedUser, @Body() body: Record<string, unknown>) {
    return ok(await this.service.savePreferences(user.id, body));
  }
}
