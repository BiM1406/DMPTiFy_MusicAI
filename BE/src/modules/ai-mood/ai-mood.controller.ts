import { Body, Controller, Delete, Get, Inject, Param, Post } from '@nestjs/common';
import { ok, type ApiResponse } from '../../common/api-response.js';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators.js';
import { RateLimit } from '../../common/decorators/rate-limit.decorator.js';
import {
  type AiChatLogRecord,
  type AuthenticatedUser,
} from '../../common/types/domain.types.js';
import {
  AiMoodService,
  type AiChatRequestDto,
  type AiChatResponseDto,
} from './ai-mood.service.js';

@Controller('v1/ai')
export class AiMoodController {
  constructor(@Inject(AiMoodService) private readonly aiMoodService: AiMoodService) {}

  @Public()
  @RateLimit({ limit: 30, windowMs: 60_000 })
  @Post('chat')
  async chat(
    @Body() body: AiChatRequestDto,
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<ApiResponse<AiChatResponseDto>> {
    const result = await this.aiMoodService.chat(body, user?.id);
    return ok(result);
  }

  @Get('history')
  async history(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ApiResponse<AiChatLogRecord[]>> {
    const logs = await this.aiMoodService.getHistory(user.id);
    return ok(logs);
  }

  @Get('conversations')
  async conversations(@CurrentUser() user: AuthenticatedUser) {
    return ok(await this.aiMoodService.conversations(user.id));
  }

  @Get('conversations/:id')
  async conversation(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return ok(await this.aiMoodService.conversation(user.id, id));
  }

  @Delete('conversations/:id')
  async deleteConversation(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return ok(await this.aiMoodService.deleteConversation(user.id, id));
  }
}
