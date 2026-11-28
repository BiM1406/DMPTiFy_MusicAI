import {
  ForbiddenException,
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { REQUIRE_VIP_KEY } from '../../../common/decorators/auth.decorators.js';
import type { AuthenticatedUser } from '../../../common/types/domain.types.js';

interface RequestWithUser {
  user?: AuthenticatedUser;
}

@Injectable()
export class VipGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const requireVip = this.reflector.getAllAndOverride<boolean>(
      REQUIRE_VIP_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requireVip) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;
    if (!user || user.planTier !== 'VIP') {
      throw new ForbiddenException(
        'Tính năng này yêu cầu gói DMPTiFy Pro (VIP).',
      );
    }

    if (user.vipExpiresAt) {
      const expiresMs = Date.parse(user.vipExpiresAt);
      if (Number.isFinite(expiresMs) && expiresMs <= Date.now()) {
        throw new ForbiddenException(
          'Gói DMPTiFy Pro (VIP) của bạn đã hết hạn. Vui lòng gia hạn để tiếp tục.',
        );
      }
    }

    return true;
  }
}
