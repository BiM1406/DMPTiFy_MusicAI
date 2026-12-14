import { AppConfigService } from '../../config/env.config.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import type { AuthOtpChallenge } from '@prisma/client';
import type { DatabaseService } from '../../database/database.service.js';
import type { AuthMailService } from './auth-mail.service.js';
import { OtpService } from './otp.service.js';
import { PasswordService } from './password.service.js';

describe('Email OTP', () => {
  const input = { email: 'USER@example.test', fullName: 'Listener', password: 'a long password', acceptTerms: true };
  let row: AuthOtpChallenge | null;
  let service: OtpService;
  const findUser = vi.fn();
  const createUser = vi.fn();
  const updateUser = vi.fn();
  const sendOtp = vi.fn();
  const notify = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-29T10:00:00Z'));
    vi.stubEnv('OTP_SECRET', randomBytes(32).toString('hex'));
    row = null;
    findUser.mockResolvedValue(null);
    sendOtp.mockResolvedValue(undefined);
    notify.mockResolvedValue(undefined);
    updateUser.mockResolvedValue({ count: 1 });

    const db = {
      user: { findUnique: findUser, create: createUser, updateMany: updateUser },
      authOtpChallenge: {
        findUnique: async ({ where }: { where: { id?: string } }) => !where.id || row?.id === where.id ? row : null,
        deleteMany: async () => undefined,
        upsert: async ({ create }: { create: AuthOtpChallenge }) => (row = { ...create, attempts: 0 }),
        update: async ({ data }: { data: Partial<AuthOtpChallenge> & { attempts?: { increment: number } } }) => {
          if (!row) throw new Error('missing challenge');
          if (data.attempts) row.attempts++;
          else Object.assign(row, data);
          return row;
        },
      },
    };
    const database = { authDatabase: async () => ({ ...db, $transaction: async (fn: (client: typeof db) => unknown) => fn(db) }) };
    const mail = { assertConfigured: () => undefined, sendOtp, passwordChanged: notify };
    service = new OtpService(database as unknown as DatabaseService, new PasswordService(), mail as unknown as AuthMailService,
      AppConfigService.fromRawEnv({ NODE_ENV: 'test', OTP_SECRET: process.env.OTP_SECRET }));
  });

  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

  it('stores a digest and creates the account only once after verification', async () => {
    const challenge = await service.register(input);
    const code = sendOtp.mock.calls[0][1] as string;
    expect(code).toMatch(/^\d{6}$/);
    expect(row?.digest).toMatch(/^[0-9a-f]{64}$/);
    expect(challenge).not.toHaveProperty('otp');
    expect(challenge).not.toHaveProperty('digest');
    expect(createUser).not.toHaveBeenCalled();
    await expect(service.verify('RESET_PASSWORD', { challengeId: challenge.challengeId, otp: code, newPassword: 'replacement pass' }))
      .rejects.toMatchObject({ response: { code: 'INVALID_OTP' } });
    await expect(service.verify('REGISTER', { challengeId: challenge.challengeId, otp: code })).resolves.toEqual({ verified: true });
    expect(createUser).toHaveBeenCalledTimes(1);
    expect(row?.passwordHash).toBeNull();
    await expect(service.verify('REGISTER', { challengeId: challenge.challengeId, otp: code })).rejects.toThrow();
  });

  it('requires consent, enforces cooldown and rotates an expired challenge', async () => {
    await expect(service.register({ ...input, acceptTerms: false })).rejects.toThrow();
    const initial = await service.register(input);
    const code = sendOtp.mock.calls[0][1] as string;
    await expect(service.resend('REGISTER', initial.challengeId)).rejects.toMatchObject({ response: { code: 'OTP_RATE_LIMIT' } });
    vi.advanceTimersByTime(301000);
    await expect(service.verify('REGISTER', { challengeId: initial.challengeId, otp: code })).rejects.toMatchObject({ response: { code: 'OTP_EXPIRED' } });
    const replacement = await service.resend('REGISTER', initial.challengeId);
    expect(replacement.challengeId).not.toBe(initial.challengeId);
    await expect(service.verify('REGISTER', { challengeId: initial.challengeId, otp: code })).rejects.toThrow();
  });

  it('limits attempts and exposes registration delivery failure without returning the code', async () => {
    sendOtp.mockRejectedValueOnce(new Error('transport failed'));
    const challenge = await service.register(input);
    expect(challenge.deliveryFailed).toBe(true);
    const wrong = sendOtp.mock.calls[0][1] === '000000' ? '000001' : '000000';
    for (let index = 0; index < 5; index++) {
      await expect(service.verify('REGISTER', { challengeId: challenge.challengeId, otp: wrong })).rejects.toThrow();
    }
    await expect(service.verify('REGISTER', { challengeId: challenge.challengeId, otp: wrong }))
      .rejects.toMatchObject({ response: { code: 'OTP_ATTEMPTS_EXCEEDED' } });
  });

  it('uses generic recovery responses and increments session version on successful reset', async () => {
    const generic = await service.forgot({ email: 'absent@example.test' });
    expect(generic.deliveryFailed).toBe(false);
    expect(sendOtp).not.toHaveBeenCalled();
    row = null;
    findUser.mockResolvedValue({ id: 'existing', status: 'ACTIVE', passwordHash: 'hash', sessionVersion: 2 });
    const challenge = await service.forgot({ email: input.email });
    expect(Object.keys(challenge)).toEqual(Object.keys(generic));
    const code = sendOtp.mock.calls[0][1] as string;
    await service.verify('RESET_PASSWORD', { challengeId: challenge.challengeId, otp: code, newPassword: 'new password' });
    expect(updateUser).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ sessionVersion: 2 }),
      data: expect.objectContaining({ sessionVersion: { increment: 1 } }),
    }));
    expect(notify).toHaveBeenCalledOnce();
  });
});
