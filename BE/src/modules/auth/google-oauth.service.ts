import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { AppConfigService } from '../../config/env.config.js';

export interface GoogleUserProfile {
  canLinkEmail: boolean;
  googleId: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
}

interface GoogleTokenInfoResponse {
  hd?: string;
  sub?: string;
  email?: string;
  email_verified?: string | boolean;
  name?: string;
  picture?: string;
  aud?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Injectable()
export class GoogleOAuthService {
  constructor(
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {}

  private parseMockToken(idToken: string): GoogleUserProfile {
    const body = idToken.slice('mock-google:'.length);
    const separatorIndex = body.indexOf(':');
    const rawEmail = separatorIndex === -1 ? body : body.slice(0, separatorIndex);
    const rawName = separatorIndex === -1 ? '' : body.slice(separatorIndex + 1);

    const email = rawEmail.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(email)) {
      throw new UnauthorizedException('Invalid mock Google token email');
    }

    const fullName = rawName.trim() || email.split('@')[0];
    return {
      canLinkEmail: true,
      googleId: `mock-google:${email}`,
      email,
      fullName,
      avatarUrl: null,
    };
  }

  async verifyIdToken(idToken: string): Promise<GoogleUserProfile> {
    const trimmed = typeof idToken === 'string' ? idToken.trim() : '';
    if (!trimmed) {
      throw new UnauthorizedException('Google ID token is required');
    }

    const isSandboxAllowed = this.config.nodeEnv === 'test';
    if (trimmed.startsWith('mock-google:')) {
      if (!isSandboxAllowed) {
        throw new UnauthorizedException('Mock Google login is disabled in production');
      }
      return this.parseMockToken(trimmed);
    }

    if (!this.config.googleClientId) {
      throw new UnauthorizedException('Google login is not configured');
    }
    let response: Response;
    try {
      const endpoint = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(trimmed)}`;
      response = await fetch(endpoint, { signal: AbortSignal.timeout(5000) });
    } catch {
      throw new UnauthorizedException('Failed to reach Google token verification service');
    }

    if (!response.ok) {
      throw new UnauthorizedException('Invalid Google ID token');
    }

    const data = (await response.json()) as GoogleTokenInfoResponse;
    if (!data.sub || !data.email) {
      throw new UnauthorizedException('Google token is missing required user claims');
    }

    if (data.email_verified !== true && data.email_verified !== 'true') {
      throw new UnauthorizedException('Google email is not verified');
    }

    if (data.aud !== this.config.googleClientId) {
      throw new UnauthorizedException('Google token audience mismatch');
    }

    const normalizedEmail = data.email.trim().toLowerCase();
    return {
      canLinkEmail: normalizedEmail.endsWith('@gmail.com') || Boolean(data.hd),
      googleId: data.sub,
      email: normalizedEmail,
      fullName: data.name?.trim() || normalizedEmail.split('@')[0],
      avatarUrl: data.picture ?? null,
    };
  }
}
