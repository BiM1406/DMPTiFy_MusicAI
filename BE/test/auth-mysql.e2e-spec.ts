import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { AppConfigService } from '../src/config/env.config.js';
import { AuthMailService } from '../src/modules/auth/auth-mail.service.js';

const databaseUrl = process.env.AUTH_TEST_DATABASE_URL;
describe.skipIf(!databaseUrl)('Auth portal API with isolated MySQL', () => {
  const codes: string[] = [];
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  let app: Awaited<ReturnType<typeof boot>>;

  async function boot() {
    vi.stubEnv('OTP_SECRET', randomBytes(32).toString('hex'));
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AppConfigService)
      .useValue(AppConfigService.fromRawEnv({ NODE_ENV: 'test', DB_MODE: 'mysql', DATABASE_URL: databaseUrl }))
      .overrideProvider(AuthMailService)
      .useValue({
        assertConfigured: () => undefined,
        sendOtp: async (_email: string, otp: string) => { codes.push(otp); },
        passwordChanged: async () => undefined,
      }).compile();
    const instance = module.createNestApplication();
    instance.setGlobalPrefix('api');
    await instance.init();
    return instance;
  }

  beforeAll(async () => { app = await boot(); });
  afterAll(async () => { await app?.close(); await prisma.$disconnect(); vi.unstubAllEnvs(); });

  it('verifies a single concurrent registration and revokes its old token after password reset', async () => {
    const email = `otp-${randomBytes(6).toString('hex')}@example.test`;
    const password = 'a distinctive test password';
    const post = (path: string, body: Record<string, unknown>) =>
      request(app.getHttpServer()).post('/api/v1/auth/' + path).send(body);
    const registration = { email, fullName: 'OTP test', password, acceptTerms: true };
    const starts = await Promise.all([post('register', registration), post('register', registration)]);
    expect(starts.map(res => res.status).sort()).toEqual([201, 429]);
    const challengeId = starts.find(res => res.status === 201)!.body.data.challengeId as string;
    expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
    const pending = await post('login', { email, password }).expect(403);
    expect(pending.body.error.code).toBe('EMAIL_NOT_VERIFIED');
    await post('resend-otp', { challengeId }).expect(429);
    const otp = codes[0];
    const confirmations = await Promise.all([
      post('verify-email', { challengeId, otp }), post('verify-email', { challengeId, otp }),
    ]);
    expect(confirmations.map(res => res.status).sort()).toEqual([201, 400]);

    const old = await post('login', { email, password }).expect(200);
    const recovery = await post('forgot-password', { email }).expect(201);
    const newPassword = 'the new test password';
    const reset = { challengeId: recovery.body.data.challengeId, otp: codes[1], newPassword };
    await post('reset-password', reset).expect(201);
    await post('reset-password', reset).expect(400);
    await request(app.getHttpServer()).get('/api/v1/auth/me')
      .set('Authorization', 'Bearer ' + old.body.data.accessToken).expect(401);
    await post('login', { email, password }).expect(401);
    await post('login', { email, password: newPassword }).expect(200);
  });
});
