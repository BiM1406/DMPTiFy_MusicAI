import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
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

@Controller('v1/auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(OtpService) private readonly otp: OtpService,
  ) {}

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
  async login(@Body() body: LoginInput) {
    const result = await this.authService.login(body);
    return ok(result);
  }

  @Public()
  @RateLimit({ limit: 25, windowMs: 60_000 })
  @Post('google')
  @HttpCode(HttpStatus.OK)
  async googleLogin(@Body() body: GoogleLoginInput) {
    const result = await this.authService.googleLogin(body);
    return ok(result);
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
