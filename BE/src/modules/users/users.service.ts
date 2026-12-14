import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/types/domain.types.js';
import { AppConfigService } from '../../config/env.config.js';
import { DatabaseService } from '../../database/database.service.js';
import { toAuthenticatedUser } from '../auth/auth.mapper.js';
import { JwtTokenService } from '../auth/jwt.service.js';
import { PasswordService } from '../auth/password.service.js';
import { MediaService } from '../media/media.service.js';

export const AVATAR_UPLOAD_DIR = path.resolve(process.cwd(), '.uploads', 'avatars');

const SAFE_AVATAR_URL_PATTERN = /^(https:\/\/|\/api\/v1\/users\/avatars\/|\/avatars\/)/i;

function detectImageExtension(buffer: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (buffer.length >= 8 && buffer.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) {
    return 'png';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

@Injectable()
export class UsersService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PasswordService) private readonly passwordService: PasswordService,
    @Inject(JwtTokenService) private readonly jwtService: JwtTokenService,
    @Inject(MediaService) private readonly mediaService: MediaService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {}

  async getMe(userId: string): Promise<AuthenticatedUser> {
    const userRecord = await this.database.findUserById(userId);
    if (!userRecord) {
      throw new NotFoundException('User not found');
    }
    return toAuthenticatedUser(userRecord);
  }

  async updateProfile(
    userId: string,
    input: { fullName?: unknown; avatarUrl?: unknown },
  ): Promise<AuthenticatedUser> {
    const patch: { fullName?: string; avatarUrl?: string | null } = {};
    if (input.fullName !== undefined) {
      if (typeof input.fullName !== 'string' || !input.fullName.trim() || input.fullName.trim().length > 120) {
        throw new BadRequestException('Họ tên phải từ 1 đến 120 ký tự.');
      }
      patch.fullName = input.fullName.trim();
    }
    if (input.avatarUrl !== undefined) {
      if (input.avatarUrl === null || input.avatarUrl === '') {
        patch.avatarUrl = null;
      } else if (
        typeof input.avatarUrl !== 'string' ||
        input.avatarUrl.trim().length > 500 ||
        !SAFE_AVATAR_URL_PATTERN.test(input.avatarUrl.trim())
      ) {
        throw new BadRequestException('URL ảnh đại diện phải dùng HTTPS hoặc đường dẫn nội bộ hợp lệ.');
      } else {
        patch.avatarUrl = input.avatarUrl.trim();
      }
    }
    if (patch.fullName === undefined && patch.avatarUrl === undefined) {
      throw new BadRequestException('Cần ít nhất một thông tin để cập nhật.');
    }
    const updated = await this.database.updateUserProfile(userId, patch);
    return toAuthenticatedUser(updated);
  }

  async uploadAvatar(
    userId: string,
    input: { fileName?: unknown; dataBase64?: unknown },
  ): Promise<AuthenticatedUser> {
    const rawData = typeof input?.dataBase64 === 'string' ? input.dataBase64.trim() : '';
    if (!rawData) {
      throw new BadRequestException('Vui lòng chọn tệp ảnh đại diện.');
    }

    const base64Payload = rawData.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    const buffer = Buffer.from(base64Payload, 'base64');
    if (!buffer.length || buffer.length > 1_500_000) {
      throw new BadRequestException('Kích thước ảnh không hợp lệ (tối đa 1.5MB).');
    }

    const ext = detectImageExtension(buffer);
    if (!ext) {
      throw new BadRequestException('Chỉ hỗ trợ ảnh PNG, JPEG hoặc WebP.');
    }

    const safeUserSlug = userId.replace(/[^a-zA-Z0-9_-]/g, '');
    const fileName = `${safeUserSlug}-${Date.now()}.${ext}`;

    let avatarUrl: string;
    if (this.config.cloudinaryCloudName && this.config.cloudinaryApiKey && this.config.cloudinaryApiSecret) {
      const uploaded = await this.mediaService.upload({
        fileName,
        resourceType: 'image',
        folder: 'dmptify/avatars',
        dataBase64: rawData,
      });
      avatarUrl = uploaded.url;
    } else {
      await mkdir(AVATAR_UPLOAD_DIR, { recursive: true });
      await writeFile(path.join(AVATAR_UPLOAD_DIR, fileName), buffer);
      avatarUrl = `/api/v1/users/avatars/${fileName}`;
    }

    const updated = await this.database.updateUserProfile(userId, { avatarUrl });
    return toAuthenticatedUser(updated);
  }

  async changePassword(
    userId: string,
    input: { currentPassword?: unknown; newPassword?: unknown },
  ): Promise<{ accessToken: string; refreshToken: string; user: AuthenticatedUser }> {
    const next = typeof input?.newPassword === 'string' ? input.newPassword : '';
    if (next.length < 8 || next.length > 128) {
      throw new BadRequestException('Mật khẩu mới cần từ 8 đến 128 ký tự.');
    }

    const userRecord = await this.database.findUserById(userId);
    if (!userRecord) {
      throw new NotFoundException('User not found');
    }

    if (userRecord.passwordHash) {
      const current = typeof input?.currentPassword === 'string' ? input.currentPassword : '';
      if (!current) {
        throw new BadRequestException('Vui lòng nhập mật khẩu hiện tại.');
      }
      const matches = await this.passwordService.verify(current, userRecord.passwordHash);
      if (!matches) {
        throw new UnauthorizedException('Mật khẩu hiện tại không chính xác.');
      }
    }

    const passwordHash = await this.passwordService.hash(next);
    const updated = await this.database.updateUserPasswordHash(userId, passwordHash);
    const user = toAuthenticatedUser(updated);
    const sv = updated.sessionVersion ?? 0;
    const accessToken = this.jwtService.sign(user, undefined, sv);
    const refreshToken = this.jwtService.signRefresh(user, sv);
    return { accessToken, refreshToken, user };
  }

  async getBillingHistory(userId: string) {
    return this.database.listUserPayments(userId);
  }
}
