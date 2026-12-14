import { randomUUID } from 'node:crypto';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { MoodType, PaymentStatus, PlanTier, UserRole } from '../../common/types/domain.types.js';
import { DatabaseService } from '../../database/database.service.js';
import { toAuthenticatedUser } from '../auth/auth.mapper.js';

const MOOD_LABELS: Record<MoodType, string> = {
  chill: 'Thư giãn & Chill',
  sad: 'U buồn & Hoài niệm',
  energetic: 'Năng động & Phấn khởi',
  focus: 'Tập trung cao độ',
  acoustic: 'Mộc mạc & Thư thái',
};

const VALID_MOODS: ReadonlySet<MoodType> = new Set(['chill', 'sad', 'energetic', 'focus', 'acoustic']);
const SAFE_MEDIA_URL = /^(https:\/\/|\/audio\/|\/covers\/|\/lyrics\/)/i;

function assertValidMediaUrl(value: unknown, field: string, optional = false): string | undefined {
  if (value === undefined || value === null || value === '') {
    if (optional) return undefined;
    throw new BadRequestException(`${field} là bắt buộc.`);
  }
  if (typeof value !== 'string' || value.trim().length > 500 || !SAFE_MEDIA_URL.test(value.trim())) {
    throw new BadRequestException(`${field} phải là URL HTTPS hoặc đường dẫn /audio/, /covers/ hợp lệ.`);
  }
  return value.trim();
}

@Injectable()
export class AdminService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async getOverview() {
    return this.database.getAdminOverview();
  }

  async listUsers(params: { q?: string; role?: string; planTier?: string; status?: string }) {
    const role = params.role === 'USER' || params.role === 'ADMIN' ? (params.role as UserRole) : undefined;
    const planTier = params.planTier === 'FREE' || params.planTier === 'VIP' ? (params.planTier as PlanTier) : undefined;
    const status = params.status === 'ACTIVE' || params.status === 'SUSPENDED' ? params.status : undefined;
    const users = await this.database.adminListUsers({ q: params.q, role, planTier, status });
    return users.map((u) => ({
      ...toAuthenticatedUser(u),
      status: u.status ?? 'ACTIVE',
      createdAt: u.createdAt,
    }));
  }

  async updateUser(
    actorId: string,
    targetUserId: string,
    body: { role?: unknown; planTier?: unknown; status?: unknown; vipDays?: unknown },
  ) {
    const patch: {
      role?: UserRole;
      planTier?: PlanTier;
      status?: 'ACTIVE' | 'SUSPENDED';
      vipExpiresAt?: Date | null;
    } = {};

    if (body.role !== undefined) {
      if (body.role !== 'USER' && body.role !== 'ADMIN') {
        throw new BadRequestException('Vai trò phải là USER hoặc ADMIN.');
      }
      if (targetUserId === actorId && body.role !== 'ADMIN') {
        throw new BadRequestException('Không thể tự hạ quyền Quản trị viên của chính mình.');
      }
      patch.role = body.role;
    }

    if (body.status !== undefined) {
      if (body.status !== 'ACTIVE' && body.status !== 'SUSPENDED') {
        throw new BadRequestException('Trạng thái phải là ACTIVE hoặc SUSPENDED.');
      }
      if (targetUserId === actorId && body.status === 'SUSPENDED') {
        throw new BadRequestException('Không thể tự khóa tài khoản Quản trị viên đang đăng nhập.');
      }
      patch.status = body.status;
    }

    if (body.planTier !== undefined) {
      if (body.planTier !== 'FREE' && body.planTier !== 'VIP') {
        throw new BadRequestException('Gói tài khoản phải là FREE hoặc VIP.');
      }
      patch.planTier = body.planTier;
      if (body.planTier === 'FREE') {
        patch.vipExpiresAt = null;
      } else {
        const vipDays =
          typeof body.vipDays === 'number' && Number.isInteger(body.vipDays) && body.vipDays > 0 && body.vipDays <= 3650
            ? body.vipDays
            : 30;
        patch.vipExpiresAt = new Date(Date.now() + vipDays * 86_400_000);
      }
    }

    const updated = await this.database.adminUpdateUser(targetUserId, patch);
    return {
      ...toAuthenticatedUser(updated),
      status: updated.status ?? 'ACTIVE',
      createdAt: updated.createdAt,
    };
  }

  async listSongs(params: { q?: string; mood?: string; vipOnly?: string }) {
    const vipOnly = params.vipOnly === 'true' ? true : params.vipOnly === 'false' ? false : undefined;
    return this.database.adminListSongs({ q: params.q, mood: params.mood, vipOnly });
  }

  async createSong(body: Record<string, unknown>) {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const artist = typeof body.artist === 'string' ? body.artist.trim() : '';
    const album = typeof body.album === 'string' && body.album.trim() ? body.album.trim() : 'Single';
    if (!title || title.length > 200 || !artist || artist.length > 200) {
      throw new BadRequestException('Tên bài hát và nghệ sĩ là bắt buộc (tối đa 200 ký tự).');
    }

    const mood = typeof body.mood === 'string' && VALID_MOODS.has(body.mood as MoodType)
      ? (body.mood as MoodType)
      : 'chill';
    const duration =
      typeof body.duration === 'number' && Number.isFinite(body.duration) && body.duration > 0 && body.duration <= 3600
        ? Math.round(body.duration)
        : 210;
    const bpm =
      typeof body.bpm === 'number' && Number.isFinite(body.bpm) && body.bpm >= 40 && body.bpm <= 220
        ? Math.round(body.bpm)
        : 90;

    const audioUrl = assertValidMediaUrl(body.audioUrl, 'audioUrl')!;
    const coverUrl = assertValidMediaUrl(body.coverUrl ?? '/covers/cover-1.svg', 'coverUrl')!;
    const lyricsUrl = body.lyricsUrl ? assertValidMediaUrl(body.lyricsUrl, 'lyricsUrl', true) : undefined;
    const moodLabel =
      typeof body.moodLabel === 'string' && body.moodLabel.trim()
        ? body.moodLabel.trim().slice(0, 100)
        : MOOD_LABELS[mood];

    return this.database.adminCreateSong({
      id: `song-${randomUUID().slice(0, 12)}`,
      title,
      artist,
      album: album.slice(0, 200),
      duration,
      audioUrl,
      coverUrl,
      lyricsUrl: lyricsUrl ?? null,
      mood,
      moodLabel,
      bpm,
      playCount: 0,
      isVipOnly: Boolean(body.isVipOnly),
    });
  }

  async updateSong(songId: string, body: Record<string, unknown>) {
    const patch: Partial<{
      title: string;
      artist: string;
      album: string;
      duration: number;
      audioUrl: string;
      coverUrl: string;
      lyricsUrl: string | null;
      mood: MoodType;
      moodLabel: string;
      bpm: number;
      isVipOnly: boolean;
    }> = {};

    if (body.title !== undefined) {
      if (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 200) {
        throw new BadRequestException('Tên bài hát không hợp lệ.');
      }
      patch.title = body.title.trim();
    }
    if (body.artist !== undefined) {
      if (typeof body.artist !== 'string' || !body.artist.trim() || body.artist.trim().length > 200) {
        throw new BadRequestException('Tên nghệ sĩ không hợp lệ.');
      }
      patch.artist = body.artist.trim();
    }
    if (body.album !== undefined && typeof body.album === 'string') {
      patch.album = body.album.trim().slice(0, 200) || 'Single';
    }
    if (body.duration !== undefined) {
      if (typeof body.duration !== 'number' || !Number.isFinite(body.duration) || body.duration <= 0) {
        throw new BadRequestException('Thời lượng bài hát không hợp lệ.');
      }
      patch.duration = Math.round(body.duration);
    }
    if (body.bpm !== undefined) {
      if (typeof body.bpm !== 'number' || !Number.isFinite(body.bpm) || body.bpm < 40 || body.bpm > 220) {
        throw new BadRequestException('BPM phải từ 40 đến 220.');
      }
      patch.bpm = Math.round(body.bpm);
    }
    if (body.mood !== undefined) {
      if (typeof body.mood !== 'string' || !VALID_MOODS.has(body.mood as MoodType)) {
        throw new BadRequestException('Tâm trạng không hợp lệ.');
      }
      patch.mood = body.mood as MoodType;
      patch.moodLabel = MOOD_LABELS[patch.mood];
    }
    if (body.audioUrl !== undefined) {
      patch.audioUrl = assertValidMediaUrl(body.audioUrl, 'audioUrl');
    }
    if (body.coverUrl !== undefined) {
      patch.coverUrl = assertValidMediaUrl(body.coverUrl, 'coverUrl');
    }
    if (body.isVipOnly !== undefined) {
      patch.isVipOnly = Boolean(body.isVipOnly);
    }

    return this.database.adminUpdateSong(songId, patch);
  }

  async deleteSong(songId: string) {
    return this.database.adminDeleteSong(songId);
  }

  async listPayments(status?: string) {
    const validStatus =
      status === 'PENDING' || status === 'PAID' || status === 'FAILED'
        ? (status as PaymentStatus)
        : undefined;
    return this.database.adminListPayments(validStatus);
  }
}
