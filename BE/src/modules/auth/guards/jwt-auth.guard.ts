import {
  Inject,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../../../common/decorators/auth.decorators.js';
import type { AuthenticatedUser } from '../../../common/types/domain.types.js';
import { DatabaseService } from '../../../database/database.service.js';
import { AppConfigService } from '../../../config/env.config.js';
import { SESSION_COOKIE } from '../session-cookie.js';
import { toAuthenticatedUser } from '../auth.mapper.js';
import { JwtTokenService } from '../jwt.service.js';

interface RequestWithUser {
  headers?: {
    authorization?: string;
    cookie?: string;
    origin?: string;
  };
  method?: string;
  user?: AuthenticatedUser;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(JwtTokenService) private readonly jwtService: JwtTokenService,
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {}

  private extractBearerToken(authHeader?: string): string | null {
    if (typeof authHeader !== 'string') {
      return null;
    }
    const match = authHeader.trim().match(/^Bearer\s+(.+)$/i);
    return match ? match[1].trim() : null;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const bearer = this.extractBearerToken(request.headers?.authorization);
    const cookie = request.headers?.cookie?.split(';')
      .map(value => value.trim())
      .find(value => value.startsWith(SESSION_COOKIE + '='))
      ?.slice(SESSION_COOKIE.length + 1);
    const token = bearer ?? cookie;

    if (!token) {
      if (isPublic) {
        return true;
      }
      throw new UnauthorizedException('Authorization Bearer token is required');
    }

    if (!bearer && !['GET', 'HEAD', 'OPTIONS'].includes(request.method ?? 'GET') &&
        request.headers?.origin !== new URL(this.config.frontendUrl).origin) {
      throw new ForbiddenException('Invalid session request origin');
    }
    let claims: ReturnType<JwtTokenService['verify']>;
    try {
      claims = this.jwtService.verify(token);
    } catch (error) {
      if (isPublic) return true;
      throw error;
    }
    const latestUser = await this.database.findUserById(claims.sub);
    if (!latestUser || latestUser.status === 'SUSPENDED' ||
        (claims.sv ?? 0) !== (latestUser.sessionVersion ?? 0)) {
      if (isPublic) return true;
      throw new UnauthorizedException('Authenticated session is revoked');
    }
    request.user = toAuthenticatedUser(latestUser);
    return true;
  }
}
