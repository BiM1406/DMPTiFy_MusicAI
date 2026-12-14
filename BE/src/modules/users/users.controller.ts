import { existsSync } from 'node:fs';
import path from 'node:path';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { CookieOptions, Response } from 'express';
import { ok } from '../../common/api-response.js';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators.js';
import type { AuthenticatedUser } from '../../common/types/domain.types.js';
import { AppConfigService } from '../../config/env.config.js';
import {
  REFRESH_COOKIE,
  REFRESH_TOKEN_TTL_SECONDS,
  SESSION_COOKIE,
} from '../auth/session-cookie.js';
import { AVATAR_UPLOAD_DIR, UsersService } from './users.service.js';

const SAFE_AVATAR_FILE = /^[a-zA-Z0-9_-]+\.(png|jpg|webp)$/;

@Controller('v1/users')
export class UsersController {
  constructor(
    @Inject(UsersService) private readonly usersService: UsersService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {}

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.nodeEnv === 'production',
      sameSite: 'lax',
      path: '/api',
      maxAge: this.config.jwtExpiresInSeconds * 1000,
    };
  }

  private refreshCookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.nodeEnv === 'production',
      sameSite: 'lax',
      path: '/api/v1/auth',
      maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
    };
  }

  @Get('me')
  async getMe(@CurrentUser() user?: AuthenticatedUser) {
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }
    return ok(await this.usersService.getMe(user.id));
  }

  @Patch('profile')
  async updateProfile(
    @Body() body: { fullName?: unknown; avatarUrl?: unknown },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return ok(await this.usersService.updateProfile(user.id, body ?? {}));
  }

  @Post('avatar')
  async uploadAvatar(
    @Body() body: { fileName?: unknown; dataBase64?: unknown },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return ok(await this.usersService.uploadAvatar(user.id, body ?? {}));
  }

  @Public()
  @Get('avatars/:fileName')
  serveAvatar(@Param('fileName') fileName: string, @Res() response: Response) {
    if (!SAFE_AVATAR_FILE.test(fileName)) {
      throw new BadRequestException('Invalid avatar filename');
    }
    const target = path.join(AVATAR_UPLOAD_DIR, fileName);
    if (!existsSync(target)) {
      throw new NotFoundException('Avatar not found');
    }
    response.sendFile(target);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @Body() body: { currentPassword?: unknown; newPassword?: unknown },
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.usersService.changePassword(user.id, body ?? {});
    response.cookie(SESSION_COOKIE, result.accessToken, this.cookieOptions());
    response.cookie(REFRESH_COOKIE, result.refreshToken, this.refreshCookieOptions());
    return ok({ changed: true, user: result.user });
  }

  @Get('me/billing-history')
  async getBillingHistory(@CurrentUser() user: AuthenticatedUser) {
    return ok(await this.usersService.getBillingHistory(user.id));
  }
}
