import { HttpException, Inject, Injectable } from '@nestjs/common';
import { Prisma, type AuthOtpChallenge, type OtpPurpose } from '@prisma/client';
import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { DatabaseService } from '../../database/database.service.js';
import { loadMergedProcessEnv } from '../../config/env.config.js';
import { AuthMailService } from './auth-mail.service.js';
import { PasswordService } from './password.service.js';

const hour = 3_600_000;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function authError(status: number, code: string, message: string) {
  return new HttpException({ code, message }, status);
}

function numberSetting(raw: string | undefined, fallback: number, min: number, max: number) {
  const value = Number(raw);
  return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

function emailAddress(input: unknown) {
  const email = typeof input === 'string' ? input.trim().toLowerCase() : '';
  if (email.length > 255 || !emailPattern.test(email)) {
    throw authError(400, 'INVALID_EMAIL', 'Nhập địa chỉ email hợp lệ.');
  }
  return email;
}

function newPassword(input: unknown) {
  if (typeof input !== 'string' || input.length < 8 || input.length > 128) {
    throw authError(400, 'INVALID_PASSWORD', 'Mật khẩu cần từ 8 đến 128 ký tự.');
  }
  return input;
}

@Injectable()
export class OtpService {
  private readonly env = loadMergedProcessEnv();
  private readonly expires = numberSetting(this.env.OTP_EXPIRES_SECONDS, 300, 60, 900);
  private readonly cooldown = numberSetting(this.env.OTP_RESEND_COOLDOWN_SECONDS, 60, 60, 900);
  private readonly maxAttempts = numberSetting(this.env.OTP_MAX_ATTEMPTS, 5, 1, 10);
  private readonly maxSends = numberSetting(this.env.OTP_MAX_SENDS_PER_HOUR, 5, 1, 10);

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PasswordService) private readonly passwords: PasswordService,
    @Inject(AuthMailService) private readonly mail: AuthMailService,
  ) {}

  private digest(id: string, purpose: OtpPurpose, otp: string) {
    const secret = this.env.OTP_SECRET;
    if (!secret || secret.length < 32) {
      throw authError(503, 'OTP_UNAVAILABLE', 'Dịch vụ xác thực email chưa được cấu hình.');
    }
    return createHmac('sha256', secret).update(JSON.stringify([id, purpose, otp])).digest();
  }

  private async transaction<T>(action: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    const db = await this.database.authDatabase();
    for (let retry = 0; ; retry++) {
      try {
        return await db.$transaction(action, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) ||
            !['P2034', 'P2002'].includes(error.code) || retry >= 3) throw error;
      }
    }
  }

  async register(input: { email?: string; fullName?: string; password?: string; acceptTerms?: boolean }) {
    const email = emailAddress(input?.email);
    const password = newPassword(input?.password);
    const fullName = typeof input?.fullName === 'string' ? input.fullName.trim() : '';
    if (!fullName || fullName.length > 120 || input.acceptTerms !== true) {
      throw authError(400, 'INVALID_REGISTRATION', 'Nhập họ tên và đồng ý điều khoản để tiếp tục.');
    }
    this.mail.assertConfigured();
    return this.issue(email, 'REGISTER', undefined, { fullName, passwordHash: await this.passwords.hash(password) });
  }

  async forgot(input: { email?: string }) {
    this.mail.assertConfigured();
    return this.issue(emailAddress(input?.email), 'RESET_PASSWORD');
  }

  async resend(purpose: OtpPurpose, id: unknown) {
    const db = await this.database.authDatabase();
    const row = await db.authOtpChallenge.findUnique({ where: { id: this.validId(id) } });
    if (!row || row.purpose !== purpose || row.consumedAt) throw this.invalid();
    this.mail.assertConfigured();
    return this.issue(row.email, purpose, row.id);
  }

  private async issue(email: string, purpose: OtpPurpose, previousId?: string,
    pending?: { fullName: string; passwordHash: string }) {
    const otp = String(randomInt(1_000_000)).padStart(6, '0');
    const id = randomUUID();
    const digest = this.digest(id, purpose, otp).toString('hex');
    const row = await this.transaction(async tx => {
      const now = new Date();
      const key = { email_purpose: { email, purpose } };
      const previous = await tx.authOtpChallenge.findUnique({ where: key });
      if (previousId && (previous?.id !== previousId || previous.consumedAt)) throw this.invalid();
      const user = await tx.user.findUnique({ where: { email } });
      if (purpose === 'REGISTER' && user) {
        throw authError(409, 'EMAIL_ALREADY_EXISTS', 'Email đã có tài khoản. Hãy đăng nhập.');
      }
      const withinHour = previous && now.getTime() - previous.windowStart.getTime() < hour;
      if (previous && (now.getTime() - previous.sentAt.getTime() < this.cooldown * 1000 ||
          (withinHour && previous.sends >= this.maxSends))) {
        throw authError(429, 'OTP_RATE_LIMIT', 'Vui lòng chờ trước khi yêu cầu mã khác.');
      }
      const eligible = user?.status === 'ACTIVE' && !!user.passwordHash;
      const payload = {
        id, email, purpose, digest, expiresAt: new Date(now.getTime() + this.expires * 1000),
        sentAt: now, windowStart: withinHour ? previous.windowStart : now,
        sends: withinHour ? previous.sends + 1 : 1, attempts: 0, consumedAt: null,
        userId: purpose === 'RESET_PASSWORD' && eligible ? user.id : null,
        sessionVersion: purpose === 'RESET_PASSWORD' && eligible ? user.sessionVersion : null,
        fullName: pending?.fullName ?? previous?.fullName ?? null,
        passwordHash: pending?.passwordHash ?? previous?.passwordHash ?? null,
      };
      await tx.authOtpChallenge.deleteMany({ where: {
        expiresAt: { lt: new Date(now.getTime() - 24 * hour) }, NOT: { email, purpose },
      } });
      return tx.authOtpChallenge.upsert({ where: key, create: payload, update: payload });
    });

    if (purpose === 'REGISTER') {
      let deliveryFailed = false;
      try { await this.mail.sendOtp(email, otp, purpose, this.expires); }
      catch { deliveryFailed = true; }
      if (deliveryFailed) return { ...this.describe(row), deliveryFailed: true };
    } else if (row.userId) {
      // The response is the same for eligible, unknown and Google-only addresses.
      void this.mail.sendOtp(email, otp, purpose, this.expires).catch(() => undefined);
    }
    return this.describe(row);
  }

  private describe(row: AuthOtpChallenge) {
    return {
      challengeId: row.id, emailMasked: row.email.replace(/^(.).*@/, '$1***@'),
      expiresAt: row.expiresAt.getTime(), resendAt: row.sentAt.getTime() + this.cooldown * 1000,
      serverTime: Date.now(), deliveryFailed: false,
    };
  }

  private invalid() {
    return authError(400, 'INVALID_OTP', 'Mã xác thực hoặc yêu cầu không hợp lệ.');
  }

  private validId(value: unknown) {
    if (typeof value !== 'string' || !/^[0-9a-f-]{36}$/.test(value)) throw this.invalid();
    return value;
  }

  async verify(purpose: OtpPurpose, input: { challengeId?: string; otp?: string; newPassword?: string }) {
    const id = this.validId(input?.challengeId);
    if (typeof input.otp !== 'string' || !/^\d{6}$/.test(input.otp)) throw this.invalid();
    const supplied = this.digest(id, purpose, input.otp);
    const password = purpose === 'RESET_PASSWORD' ? newPassword(input.newPassword) : null;
    const result = await this.transaction(async tx => {
      const row = await tx.authOtpChallenge.findUnique({ where: { id } });
      const now = new Date();
      if (!row || row.purpose !== purpose || row.consumedAt) return 'invalid';
      if (row.expiresAt <= now) return 'expired';
      if (row.attempts >= this.maxAttempts) return 'locked';
      if (!timingSafeEqual(Buffer.from(row.digest, 'hex'), supplied)) {
        await tx.authOtpChallenge.update({ where: { id }, data: { attempts: { increment: 1 } } });
        return 'invalid';
      }
      if (purpose === 'REGISTER' && row.fullName && row.passwordHash) {
        if (await tx.user.findUnique({ where: { email: row.email } })) return 'invalid';
        await tx.user.create({ data: {
          id: randomUUID(), email: row.email, fullName: row.fullName,
          passwordHash: row.passwordHash, emailVerifiedAt: now,
        } });
      } else if (password && row.userId && row.sessionVersion !== null) {
        const updated = await tx.user.updateMany({
          where: { id: row.userId, status: 'ACTIVE', sessionVersion: row.sessionVersion, passwordHash: { not: null } },
          data: { passwordHash: await this.passwords.hash(password), sessionVersion: { increment: 1 }, emailVerifiedAt: now },
        });
        if (!updated.count) return 'invalid';
      } else return 'invalid';
      await tx.authOtpChallenge.update({
        where: { id }, data: { consumedAt: now, passwordHash: null, fullName: null },
      });
      return row.email;
    });
    if (result === 'expired') throw authError(400, 'OTP_EXPIRED', 'Mã đã hết hạn. Hãy yêu cầu mã mới.');
    if (result === 'locked') throw authError(429, 'OTP_ATTEMPTS_EXCEEDED', 'Bạn đã nhập sai quá nhiều lần. Hãy yêu cầu mã mới.');
    if (result === 'invalid') throw this.invalid();
    if (purpose === 'RESET_PASSWORD') void this.mail.passwordChanged(result).catch(() => undefined);
    return { verified: true };
  }
}
