import 'reflect-metadata';
import {
  BadRequestException,
  ForbiddenException,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_USER_ID } from '../../common/types/domain.types.js';
import { AppConfigModule, AppConfigService } from '../../config/env.config.js';
import { DatabaseModule } from '../../database/database.module.js';
import { DatabaseService } from '../../database/database.service.js';
import { toAuthenticatedUser } from '../auth/auth.mapper.js';
import { VipGuard } from '../auth/guards/vip.guard.js';
import { BillingModule } from '../billing/billing.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ProPlanController } from './pro-plan.controller.js';
import { ProPlanModule } from './pro-plan.module.js';
import { ProPlanService } from './pro-plan.service.js';

function createExecutionContext(user?: unknown): ExecutionContext {
  const handler = {};
  const controllerClass = {};
  return {
    getHandler: () => handler,
    getClass: () => controllerClass,
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

describe('ProPlanModule, Preferences, VipGuard & Auto-Expiry', () => {
  let service: ProPlanService;
  let controller: ProPlanController;
  let database: DatabaseService;
  let reflector: Reflector;
  let vipGuard: VipGuard;

  beforeEach(async () => {
    process.env.DB_MODE = 'memory';
    process.env.NODE_ENV = 'test';

    const moduleRef = await Test.createTestingModule({
      imports: [
        AppConfigModule,
        DatabaseModule,
        NotificationsModule,
        BillingModule,
        ProPlanModule,
      ],
      providers: [VipGuard],
    })
      .overrideProvider(AppConfigService)
      .useValue(
        AppConfigService.fromRawEnv({
          DB_MODE: 'memory',
          NODE_ENV: 'test',
          JWT_SECRET: 'vitest-jwt-secret-key-2026',
          VNPAY_TMN_CODE: 'DMPTIFY1',
          VNPAY_HASH_SECRET: 'DMPTIFY_SANDBOX_HASH_SECRET_2026',
        }),
      )
      .compile();

    service = moduleRef.get(ProPlanService);
    controller = moduleRef.get(ProPlanController);
    database = moduleRef.get(DatabaseService);
    reflector = moduleRef.get(Reflector);
    vipGuard = moduleRef.get(VipGuard);

    await database.resetForTesting();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists 3 active subscription plans and exposes guest status safely', async () => {
    const plansRes = await controller.listPlans();
    expect(plansRes.success).toBe(true);
    expect(plansRes.data.map((p) => p.code)).toEqual([
      'pro-monthly',
      'pro-quarterly',
      'pro-yearly',
    ]);
    expect(plansRes.data[0].priceVnd).toBe(49000);
    expect(plansRes.data[1].priceVnd).toBe(129000);
    expect(plansRes.data[2].priceVnd).toBe(499000);

    const guestStatusRes = await controller.getStatus(undefined);
    expect(guestStatusRes.success).toBe(true);
    expect(guestStatusRes.data.authenticated).toBe(false);
    expect(guestStatusRes.data.planTier).toBe('FREE');
    expect(guestStatusRes.data.isVip).toBe(false);
    expect(guestStatusRes.data.entitlements.proStage).toBe(false);
    expect(guestStatusRes.data.preferences.transitionStyle).toBe(
      'cinematic-dissolve',
    );
  });

  it('validates, clamps, and persists user Pro Stage preferences in DB', async () => {
    await expect(
      service.updatePreferences(DEMO_USER_ID, {
        transitionStyle: 'invalid-style' as 'soft-fade',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.updatePreferences(DEMO_USER_ID, {
        mvBlur: Number.NaN,
      }),
    ).rejects.toThrow(BadRequestException);

    const updated = await service.updatePreferences(DEMO_USER_ID, {
      transitionStyle: 'cover-flow-3d',
      showClock: false,
      lowPowerMode: true,
      mvBlur: 99,
      mvDim: 5,
      edgeIntensity: 180,
    });

    expect(updated.transitionStyle).toBe('cover-flow-3d');
    expect(updated.showClock).toBe(false);
    expect(updated.lowPowerMode).toBe(true);
    expect(updated.mvBlur).toBe(20);
    expect(updated.mvDim).toBe(20);
    expect(updated.edgeIntensity).toBe(100);

    const loaded = await service.getPreferences(DEMO_USER_ID);
    expect(loaded.transitionStyle).toBe('cover-flow-3d');
    expect(loaded.mvBlur).toBe(20);
    expect(loaded.mvDim).toBe(20);
  });

  it('checks out using authoritative DB plan pricing, activates in sandbox, stacks renewal, and records history', async () => {
    await expect(
      service.checkout(DEMO_USER_ID, { planCode: 'unknown-plan' }),
    ).rejects.toThrow(BadRequestException);

    const checkout = await service.checkout(
      DEMO_USER_ID,
      { planCode: 'pro-quarterly', locale: 'vn' },
      '127.0.0.1',
    );
    expect(checkout.amountVnd).toBe(129000);
    expect(checkout.durationDays).toBe(90);
    expect(checkout.planCode).toBe('pro-quarterly');
    expect(checkout.provider).toBe('sandbox');

    const otherUser = await database.createUser({
      email: 'other@dtu.edu.vn',
      fullName: 'Other User',
    });
    await expect(
      service.activateSandbox(otherUser.id, { txnRef: checkout.txnRef }),
    ).rejects.toThrow(ForbiddenException);

    const activated = await service.activateSandbox(DEMO_USER_ID, {
      txnRef: checkout.txnRef,
    });
    expect(activated.user.planTier).toBe('VIP');
    expect(activated.status.isVip).toBe(true);
    expect(activated.status.daysRemaining).toBeGreaterThanOrEqual(89);
    expect(activated.subscription?.planCode).toBe('pro-quarterly');
    expect(activated.subscription?.status).toBe('ACTIVE');
    expect(activated.status.entitlements.proStage).toBe(true);

    // Renewing stacks +30 days on top of existing VIP expiry
    const renewed = await service.activateSandbox(DEMO_USER_ID, {
      planCode: 'pro-monthly',
    });
    expect(renewed.status.daysRemaining).toBeGreaterThanOrEqual(118);

    const history = await service.getHistory(DEMO_USER_ID);
    expect(history.subscriptions).toHaveLength(2);
    expect(history.transactions).toHaveLength(2);
    expect(history.transactions.every((t) => t.status === 'PAID')).toBe(true);

    const cancelled = await service.cancelSubscription(DEMO_USER_ID);
    expect(cancelled.cancelledSubscription?.status).toBe('CANCELLED');
    expect(cancelled.cancelledSubscription?.cancelledAt).toBeTruthy();
  });

  it('auto-downgrades expired VIP users and enforces VipGuard + production sandbox lock', async () => {
    const expiredDate = new Date(Date.now() - 60_000);
    await database.upgradeUserToVip(DEMO_USER_ID, expiredDate);
    const expiredRecord = await database.findUserById(DEMO_USER_ID);
    expect(expiredRecord).not.toBeNull();

    const mappedExpired = toAuthenticatedUser(expiredRecord!);
    expect(mappedExpired.planTier).toBe('FREE');

    const expiredStatus = await service.getStatus(DEMO_USER_ID);
    expect(expiredStatus.isVip).toBe(false);
    expect(expiredStatus.isExpired).toBe(true);
    expect(expiredStatus.planTier).toBe('FREE');
    expect(expiredStatus.daysRemaining).toBe(0);

    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
    expect(() =>
      vipGuard.canActivate(createExecutionContext(undefined)),
    ).toThrow(ForbiddenException);
    expect(() =>
      vipGuard.canActivate(createExecutionContext(mappedExpired)),
    ).toThrow(ForbiddenException);

    // Manually test VipGuard with already-stale JWT snapshot before DB refresh
    expect(() =>
      vipGuard.canActivate(
        createExecutionContext({
          ...mappedExpired,
          planTier: 'VIP',
          vipExpiresAt: expiredDate.toISOString(),
        }),
      ),
    ).toThrow(ForbiddenException);

    const futureVip = new Date(Date.now() + 7 * 86_400_000);
    expect(
      vipGuard.canActivate(
        createExecutionContext({
          ...mappedExpired,
          planTier: 'VIP',
          vipExpiresAt: futureVip.toISOString(),
        }),
      ),
    ).toBe(true);

    // Production guard lock when real VNPay merchant is configured
    const prodModule = await Test.createTestingModule({
      imports: [
        AppConfigModule,
        DatabaseModule,
        NotificationsModule,
        BillingModule,
        ProPlanModule,
      ],
    })
      .overrideProvider(AppConfigService)
      .useValue(
        AppConfigService.fromRawEnv({
          DB_MODE: 'memory',
          NODE_ENV: 'production',
          JWT_SECRET: 'real-production-jwt-secret-value-2026',
          VNPAY_TMN_CODE: 'REALMERCHANT01',
          VNPAY_HASH_SECRET: 'REAL_MERCHANT_SECRET_KEY_VALUE',
        }),
      )
      .compile();

    const prodService = prodModule.get(ProPlanService);
    await expect(
      prodService.activateSandbox(DEMO_USER_ID, { planCode: 'pro-monthly' }),
    ).rejects.toThrow(ForbiddenException);
  });
});
