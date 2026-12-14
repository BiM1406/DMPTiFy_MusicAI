import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { AppConfigService } from '../../config/env.config.js';
import { ok } from '../../common/api-response.js';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators.js';
import { RateLimit } from '../../common/decorators/rate-limit.decorator.js';
import type { AuthenticatedUser } from '../../common/types/domain.types.js';
import {
  AuthService,
  type GoogleLoginInput,
  type LoginInput,
} from './auth.service.js';
import { OtpService } from './otp.service.js';
import {
  REFRESH_COOKIE,
  REFRESH_TOKEN_TTL_SECONDS,
  SESSION_COOKIE,
} from './session-cookie.js';

@Controller('v1/auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(OtpService) private readonly otp: OtpService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {}

  private cookieOptions(remember = false): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.nodeEnv === 'production',
      sameSite: 'lax',
      path: '/api',
      ...(remember ? { maxAge: this.config.jwtExpiresInSeconds * 1000 } : {}),
    };
  }

  private refreshCookieOptions(remember = true): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.nodeEnv === 'production',
      sameSite: 'lax',
      path: '/api/v1/auth',
      ...(remember ? { maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000 } : {}),
    };
  }

  private extractCookie(cookieHeader: string | undefined, name: string): string | undefined {
    return cookieHeader
      ?.split(';')
      .map(value => value.trim())
      .find(value => value.startsWith(`${name}=`))
      ?.slice(name.length + 1);
  }

  @Public()
  @RateLimit({ limit: 10, windowMs: 60_000 })
  @Post('register')
  async register(@Body() body: Parameters<OtpService['register']>[0]) {
    return ok(await this.otp.register(body));
  }

  @Public()
  @RateLimit({ limit: 10, windowMs: 60_000 })
  @Post('forgot-password')
  async forgot(@Body() body: Parameters<OtpService['forgot']>[0]) {
    return ok(await this.otp.forgot(body));
  }

  @Public()
  @RateLimit({ limit: 10, windowMs: 60_000 })
  @Post('resend-otp')
  async resend(@Body() body: { challengeId?: string }) {
    return ok(await this.otp.resend('REGISTER', body?.challengeId));
  }

  @Public()
  @RateLimit({ limit: 10, windowMs: 60_000 })
  @Post('resend-reset-otp')
  async resendReset(@Body() body: { challengeId?: string }) {
    return ok(await this.otp.resend('RESET_PASSWORD', body?.challengeId));
  }

  @Public()
  @RateLimit({ limit: 20, windowMs: 60_000 })
  @Post('verify-email')
  async verifyEmail(@Body() body: Parameters<OtpService['verify']>[1]) {
    return ok(await this.otp.verify('REGISTER', body));
  }

  @Public()
  @RateLimit({ limit: 20, windowMs: 60_000 })
  @Post('reset-password')
  async resetPassword(@Body() body: Parameters<OtpService['verify']>[1]) {
    return ok(await this.otp.verify('RESET_PASSWORD', body));
  }

  @Public()
  @RateLimit({ limit: 25, windowMs: 60_000 })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() body: LoginInput, @Res({ passthrough: true }) response: Response) {
    const result = await this.authService.login(body);
    const remember = body?.rememberMe !== false;
    response.cookie(SESSION_COOKIE, result.accessToken, this.cookieOptions(remember));
    response.cookie(REFRESH_COOKIE, result.refreshToken, this.refreshCookieOptions(remember));
    return ok(result);
  }

  @Public()
  @RateLimit({ limit: 25, windowMs: 60_000 })
  @Post('google')
  @HttpCode(HttpStatus.OK)
  async googleLogin(@Body() body: GoogleLoginInput, @Res({ passthrough: true }) response: Response) {
    const result = await this.authService.googleLogin(body);
    response.cookie(SESSION_COOKIE, result.accessToken, this.cookieOptions(true));
    response.cookie(REFRESH_COOKIE, result.refreshToken, this.refreshCookieOptions(true));
    return ok(result);
  }

  @Public()
  @RateLimit({ limit: 30, windowMs: 60_000 })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Body() body: { refreshToken?: string } | undefined,
    @Req() request: Request | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const cookieToken = this.extractCookie(request?.headers?.cookie, REFRESH_COOKIE);
    const rawToken = typeof body?.refreshToken === 'string' && body.refreshToken.trim()
      ? body.refreshToken.trim()
      : cookieToken ?? '';
    const result = await this.authService.refreshSession(rawToken);
    response.cookie(SESSION_COOKIE, result.accessToken, this.cookieOptions(true));
    response.cookie(REFRESH_COOKIE, result.refreshToken, this.refreshCookieOptions(true));
    return ok(result);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@CurrentUser() user: AuthenticatedUser, @Res({ passthrough: true }) response: Response) {
    await this.authService.logout(user.id);
    response.clearCookie(SESSION_COOKIE, this.cookieOptions());
    response.clearCookie(REFRESH_COOKIE, this.refreshCookieOptions());
    return ok({ revoked: true });
  }

  @Get('me')
  async getMe(@CurrentUser() user?: AuthenticatedUser) {
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }
    const profile = await this.authService.getProfile(user.id);
    return ok(profile);
  }
}
