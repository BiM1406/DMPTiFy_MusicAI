import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/types/domain.types.js';
import { DatabaseService } from '../../database/database.service.js';
import { toAuthenticatedUser } from './auth.mapper.js';
import { GoogleOAuthService } from './google-oauth.service.js';
import { JwtTokenService } from './jwt.service.js';
import { PasswordService } from './password.service.js';

export interface LoginInput {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface GoogleLoginInput {
  idToken: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: AuthenticatedUser;
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PasswordService) private readonly passwordService: PasswordService,
    @Inject(JwtTokenService) private readonly jwtService: JwtTokenService,
    @Inject(GoogleOAuthService) private readonly googleOAuth: GoogleOAuthService,
  ) {}

  async login(input: LoginInput): Promise<AuthResponse> {
    const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : '';
    const password = typeof input?.password === 'string' ? input.password : '';

    if (!email || !password || email.length > 255 || password.length > 128) {
      throw new BadRequestException('Email and password are required');
    }

    const userRecord = await this.database.findUserByEmail(email);
    if (!userRecord) {
      const pending = await this.database.findPendingRegistration(email);
      if (pending?.passwordHash && !pending.consumedAt &&
          pending.expiresAt.getTime() + 24 * 3_600_000 > Date.now() &&
          await this.passwordService.verify(password, pending.passwordHash)) {
        throw new ForbiddenException({ code: 'EMAIL_NOT_VERIFIED', message: 'Hãy xác thực email trước khi đăng nhập.' });
      }
    }
    if (!userRecord || !userRecord.passwordHash) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isMatch = await this.passwordService.verify(password, userRecord.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (userRecord.status === 'SUSPENDED') {
      throw new ForbiddenException({ code: 'ACCOUNT_SUSPENDED', message: 'Tài khoản đang bị tạm khóa.' });
    }
    const user = toAuthenticatedUser(userRecord);
    const sv = userRecord.sessionVersion ?? 0;
    const accessToken = this.jwtService.sign(user, input.rememberMe === false ? 3600 : undefined, sv);
    const refreshToken = this.jwtService.signRefresh(user, sv);
    return { accessToken, refreshToken, user };
  }

  async googleLogin(input: GoogleLoginInput): Promise<AuthResponse> {
    const idToken = typeof input?.idToken === 'string' ? input.idToken.trim() : '';
    if (!idToken) {
      throw new BadRequestException('idToken is required');
    }

    const googleProfile = await this.googleOAuth.verifyIdToken(idToken);

    let userRecord = await this.database.findUserByGoogleId(googleProfile.googleId);
    if (!userRecord) {
      const existingByEmail = await this.database.findUserByEmail(googleProfile.email);
      if (existingByEmail) {
        if (!googleProfile.canLinkEmail || existingByEmail.googleId || existingByEmail.status === 'SUSPENDED') {
          throw new ForbiddenException('Tài khoản này cần đăng nhập bằng phương thức đã liên kết.');
        }
        userRecord = await this.database.updateUserGoogleLink(
          existingByEmail.id,
          googleProfile.googleId,
          googleProfile.avatarUrl,
        );
      } else {
        userRecord = await this.database.createUser({
          email: googleProfile.email,
          fullName: googleProfile.fullName,
          avatarUrl: googleProfile.avatarUrl,
          googleId: googleProfile.googleId,
          passwordHash: null,
          role: 'USER',
          planTier: 'FREE',
        });
      }
    }

    if (userRecord.status === 'SUSPENDED') {
      throw new ForbiddenException({ code: 'ACCOUNT_SUSPENDED', message: 'Tài khoản đang bị tạm khóa.' });
    }
    const user = toAuthenticatedUser(userRecord);
    const sv = userRecord.sessionVersion ?? 0;
    const accessToken = this.jwtService.sign(user, undefined, sv);
    const refreshToken = this.jwtService.signRefresh(user, sv);
    return { accessToken, refreshToken, user };
  }

  async refreshSession(rawToken: string): Promise<AuthResponse> {
    if (!rawToken || typeof rawToken !== 'string') {
      throw new UnauthorizedException('Refresh token is required');
    }
    const claims = this.jwtService.verifyRefresh(rawToken.trim());
    const latestUser = await this.database.findUserById(claims.sub);
    if (!latestUser) {
      throw new UnauthorizedException('User account no longer exists');
    }
    if (latestUser.status === 'SUSPENDED') {
      throw new ForbiddenException({ code: 'ACCOUNT_SUSPENDED', message: 'Tài khoản đang bị tạm khóa.' });
    }
    const currentSv = latestUser.sessionVersion ?? 0;
    if ((claims.sv ?? 0) !== currentSv) {
      throw new UnauthorizedException('Refresh session has been revoked');
    }
    const user = toAuthenticatedUser(latestUser);
    const accessToken = this.jwtService.sign(user, undefined, currentSv);
    const refreshToken = this.jwtService.signRefresh(user, currentSv);
    return { accessToken, refreshToken, user };
  }

  async getProfile(userId: string): Promise<AuthenticatedUser> {
    const userRecord = await this.database.findUserById(userId);
    if (!userRecord) {
      throw new NotFoundException('User not found');
    }
    return toAuthenticatedUser(userRecord);
  }

  async logout(userId: string): Promise<void> {
    await this.database.revokeSessions(userId);
  }
}
