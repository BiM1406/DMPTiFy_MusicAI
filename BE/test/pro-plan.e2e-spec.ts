import 'reflect-metadata';
import { type INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { DatabaseService } from '../src/database/database.service.js';
import { NotificationsService } from '../src/modules/notifications/notifications.service.js';

describe('Pro Plan Module (e2e)', () => {
  let app: INestApplication<App>;
  let database: DatabaseService;
  let notifications: NotificationsService;

  const savedEnv: Record<string, string | undefined> = {};
  const envOverrides: Record<string, string> = {
    DB_MODE: 'memory',
    NODE_ENV: 'test',
    GEMINI_API_KEY: '',
    YOUTUBE_API_KEY: '',
    RESEND_API_KEY: '',
    CLOUDINARY_CLOUD_NAME: '',
    CLOUDINARY_API_KEY: '',
    CLOUDINARY_API_SECRET: '',
  };

  beforeAll(async () => {
    for (const [key, value] of Object.entries(envOverrides)) {
      savedEnv[key] = process.env[key];
      process.env[key] = value;
    }

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();

    database = app.get(DatabaseService);
    notifications = app.get(NotificationsService);
  });

  beforeEach(async () => {
    await database.resetForTesting();
    notifications.clearSentEmails();
  });

  afterAll(async () => {
    await app.close();
    for (const [key, original] of Object.entries(savedEnv)) {
      if (original === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = original;
      }
    }
  });

  it('lists 3 active Pro plans ordered by sortOrder via GET /api/v1/pro/plans', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/pro/plans')
      .expect(200);

    expect(res.body.success).toBe(true);
    const plans = res.body.data as Array<{
      code: string;
      priceVnd: number;
      durationDays: number;
      sortOrder: number;
    }>;
    expect(plans).toHaveLength(3);
    expect(plans.map((p) => p.code)).toEqual([
      'pro-monthly',
      'pro-quarterly',
      'pro-yearly',
    ]);
    expect(plans.map((p) => p.sortOrder)).toEqual([1, 2, 3]);
    expect(plans[0].priceVnd).toBe(49000);
    expect(plans[1].priceVnd).toBe(129000);
    expect(plans[2].priceVnd).toBe(499000);
  });

  it('returns guest status on GET /api/v1/pro/status and blocks unauthenticated GET /api/v1/pro/preferences', async () => {
    const statusRes = await request(app.getHttpServer())
      .get('/api/v1/pro/status')
      .expect(200);

    expect(statusRes.body.success).toBe(true);
    expect(statusRes.body.data.authenticated).toBe(false);
    expect(statusRes.body.data.planTier).toBe('FREE');
    expect(statusRes.body.data.isVip).toBe(false);
    expect(statusRes.body.data.entitlements.proStage).toBe(false);

    await request(app.getHttpServer())
      .get('/api/v1/pro/preferences')
      .expect(401);
  });

  it('supports preference persistence & clamping, checkout, cross-user protection, sandbox activation, history, and cancellation', async () => {
    const regUser1 = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'tuandat.pro@dtu.edu.vn',
        password: 'password123',
        fullName: 'Nguyễn Tuấn Đạt',
      })
      .expect(201);
    const token1 = regUser1.body.data.accessToken as string;

    const regUser2 = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'vanb.pro@dtu.edu.vn',
        password: 'password123',
        fullName: 'Nguyễn Văn B',
      })
      .expect(201);
    const token2 = regUser2.body.data.accessToken as string;

    const putPrefRes = await request(app.getHttpServer())
      .put('/api/v1/pro/preferences')
      .set('Authorization', `Bearer ${token1}`)
      .send({
        transitionStyle: 'cover-flow-3d',
        showEdgeLight: false,
        mvBlur: 99,
        mvDim: 5,
        edgeIntensity: 150,
      })
      .expect(200);

    expect(putPrefRes.body.success).toBe(true);
    expect(putPrefRes.body.data).toMatchObject({
      transitionStyle: 'cover-flow-3d',
      showEdgeLight: false,
      mvBlur: 20,
      mvDim: 20,
      edgeIntensity: 100,
    });

    const getPrefRes = await request(app.getHttpServer())
      .get('/api/v1/pro/preferences')
      .set('Authorization', `Bearer ${token1}`)
      .expect(200);
    expect(getPrefRes.body.data).toMatchObject({
      transitionStyle: 'cover-flow-3d',
      showEdgeLight: false,
      mvBlur: 20,
      mvDim: 20,
      edgeIntensity: 100,
    });

    const authStatusRes = await request(app.getHttpServer())
      .get('/api/v1/pro/status')
      .set('Authorization', `Bearer ${token1}`)
      .expect(200);
    expect(authStatusRes.body.data.authenticated).toBe(true);
    expect(authStatusRes.body.data.planTier).toBe('FREE');
    expect(authStatusRes.body.data.preferences).toMatchObject({
      transitionStyle: 'cover-flow-3d',
      showEdgeLight: false,
      mvBlur: 20,
      mvDim: 20,
      edgeIntensity: 100,
    });

    const checkoutRes = await request(app.getHttpServer())
      .post('/api/v1/pro/checkout')
      .set('Authorization', `Bearer ${token1}`)
      .send({ planCode: 'pro-quarterly', locale: 'vn' })
      .expect(201);

    expect(checkoutRes.body.success).toBe(true);
    expect(checkoutRes.body.data.paymentUrl).toContain('vnp_TxnRef=');
    expect(checkoutRes.body.data.plan.code).toBe('pro-quarterly');
    expect(checkoutRes.body.data.plan.priceVnd).toBe(129000);
    const txnRef = checkoutRes.body.data.txnRef as string;
    expect(typeof txnRef).toBe('string');

    // User 2 must not be able to activate User 1's pending transaction
    await request(app.getHttpServer())
      .post('/api/v1/pro/sandbox/activate')
      .set('Authorization', `Bearer ${token2}`)
      .send({ txnRef })
      .expect(403);

    // User 1 activates via sandbox
    const activateRes = await request(app.getHttpServer())
      .post('/api/v1/pro/sandbox/activate')
      .set('Authorization', `Bearer ${token1}`)
      .send({ txnRef })
      .expect(201);

    expect(activateRes.body.success).toBe(true);
    expect(activateRes.body.data.user.planTier).toBe('VIP');
    expect(activateRes.body.data.status.isVip).toBe(true);
    expect(activateRes.body.data.status.entitlements.proStage).toBe(true);
    expect(activateRes.body.data.subscription).toMatchObject({
      planCode: 'pro-quarterly',
      status: 'ACTIVE',
    });
    expect(activateRes.body.data.transaction).toMatchObject({
      txnRef,
      status: 'PAID',
      amountVnd: 129000,
    });
    expect(notifications.getSentEmails()).toHaveLength(1);

    // Idempotent second call succeeds without sending duplicate invoice email
    const activateReplayRes = await request(app.getHttpServer())
      .post('/api/v1/pro/sandbox/activate')
      .set('Authorization', `Bearer ${token1}`)
      .send({ txnRef })
      .expect(201);
    expect(activateReplayRes.body.data.user.planTier).toBe('VIP');
    expect(activateReplayRes.body.data.status.isVip).toBe(true);
    expect(activateReplayRes.body.data.transaction.status).toBe('PAID');
    expect(notifications.getSentEmails()).toHaveLength(1);

    const historyRes = await request(app.getHttpServer())
      .get('/api/v1/pro/history')
      .set('Authorization', `Bearer ${token1}`)
      .expect(200);
    expect(historyRes.body.success).toBe(true);
    expect(historyRes.body.data.subscriptions).toHaveLength(1);
    expect(historyRes.body.data.subscriptions[0].planCode).toBe('pro-quarterly');
    expect(historyRes.body.data.transactions).toHaveLength(1);
    expect(historyRes.body.data.transactions[0].txnRef).toBe(txnRef);
    expect(historyRes.body.data.transactions[0].status).toBe('PAID');

    const cancelRes = await request(app.getHttpServer())
      .post('/api/v1/pro/cancel')
      .set('Authorization', `Bearer ${token1}`)
      .expect(201);
    expect(cancelRes.body.success).toBe(true);
    expect(cancelRes.body.data.cancelledSubscription).toMatchObject({
      planCode: 'pro-quarterly',
      status: 'CANCELLED',
    });
    // Still keeps VIP benefits until vipExpiresAt
    expect(cancelRes.body.data.status.isVip).toBe(true);
    expect(cancelRes.body.data.status.planTier).toBe('VIP');
    expect(cancelRes.body.data.status.vipExpiresAt).not.toBeNull();
  });

  it('authenticates seeded Pro demo account (user-dat-pro-01) via email/password and mock-google with VIP status', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'pro.dat.nguyen@dtu.edu.vn',
        password: 'pro123456',
      })
      .expect(200);

    expect(loginRes.body.success).toBe(true);
    expect(loginRes.body.data.user.planTier).toBe('VIP');
    expect(loginRes.body.data.user.vipExpiresAt).not.toBeNull();
    const proToken = loginRes.body.data.accessToken as string;

    const statusRes = await request(app.getHttpServer())
      .get('/api/v1/pro/status')
      .set('Authorization', `Bearer ${proToken}`)
      .expect(200);
    expect(statusRes.body.data.isVip).toBe(true);
    expect(statusRes.body.data.entitlements.proStage).toBe(true);
    expect(statusRes.body.data.activeSubscription).toMatchObject({
      planCode: 'pro-yearly',
      status: 'ACTIVE',
    });

    const googleProRes = await request(app.getHttpServer())
      .post('/api/v1/auth/google')
      .send({
        idToken: 'mock-google:pro.dat.nguyen@dtu.edu.vn:Nguyễn Tuấn Đạt',
      })
      .expect(200);
    expect(googleProRes.body.data.user.id).toBe(loginRes.body.data.user.id);
    expect(googleProRes.body.data.user.planTier).toBe('VIP');
  });

  it('documents all 7 /api/v1/pro/* routes in OpenAPI 3.1 without exposing /vnpay/', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/docs/openapi.json')
      .expect(200);

    const paths = res.body.paths as Record<string, unknown>;
    expect(paths).toHaveProperty('/api/v1/pro/plans');
    expect(paths).toHaveProperty('/api/v1/pro/status');
    expect(paths).toHaveProperty('/api/v1/pro/preferences');
    expect(paths).toHaveProperty('/api/v1/pro/checkout');
    expect(paths).toHaveProperty('/api/v1/pro/sandbox/activate');
    expect(paths).toHaveProperty('/api/v1/pro/history');
    expect(paths).toHaveProperty('/api/v1/pro/cancel');
    expect(Object.keys(paths).some((p) => p.includes('/vnpay/'))).toBe(false);
  });
});
