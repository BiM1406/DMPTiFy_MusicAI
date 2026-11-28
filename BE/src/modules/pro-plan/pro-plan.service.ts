import crypto from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  DEFAULT_PRO_PREFERENCES,
  type AuthenticatedUser,
  type PaymentTransactionRecord,
  type PlanTier,
  type ProTransitionStyleCode,
  type SubscriptionPlanRecord,
  type UserProPreferenceRecord,
  type UserSubscriptionRecord,
} from '../../common/types/domain.types.js';
import { AppConfigService } from '../../config/env.config.js';
import { DatabaseService } from '../../database/database.service.js';
import { isActiveVip, toAuthenticatedUser } from '../auth/auth.mapper.js';
import {
  BillingService,
  type CreateVnpayUrlResult,
} from '../billing/billing.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';

export interface ProEntitlementsDto {
  proStage: boolean;
  liveMvBackground: boolean;
  edgeLighting: boolean;
  risingLyrics: boolean;
  customTransitions: boolean;
  unlimitedPlaylists: boolean;
  aiUnlimited: boolean;
}

export interface ProPreferencesPayloadDto {
  transitionStyle: ProTransitionStyleCode;
  showMvBackground: boolean;
  showEdgeLight: boolean;
  showLyrics: boolean;
  showClock: boolean;
  showContinueRail: boolean;
  showCoverCard: boolean;
  lowPowerMode: boolean;
  mvBlur: number;
  mvDim: number;
  edgeIntensity: number;
  updatedAt?: string;
}

export interface ProStatusDto {
  authenticated: boolean;
  planTier: PlanTier;
  isVip: boolean;
  isExpired: boolean;
  vipExpiresAt: string | null;
  daysRemaining: number;
  activeSubscription: UserSubscriptionRecord | null;
  entitlements: ProEntitlementsDto;
  preferences: ProPreferencesPayloadDto;
}

export interface ProCheckoutDto {
  planCode?: string;
  bankCode?: string;
  locale?: 'vn' | 'en';
}

export interface ProCheckoutResultDto extends CreateVnpayUrlResult {
  plan: SubscriptionPlanRecord;
}

export interface ProSandboxActivateDto {
  txnRef?: string;
  planCode?: string;
}

export interface ProSandboxActivateResultDto {
  user: AuthenticatedUser;
  subscription: UserSubscriptionRecord | null;
  transaction: PaymentTransactionRecord;
  status: ProStatusDto;
}

export interface ProHistoryDto {
  subscriptions: UserSubscriptionRecord[];
  transactions: PaymentTransactionRecord[];
}

export type UpdateProPreferencesDto = Partial<
  Omit<ProPreferencesPayloadDto, 'updatedAt'>
>;

const FREE_ENTITLEMENTS: ProEntitlementsDto = {
  proStage: false,
  liveMvBackground: false,
  edgeLighting: false,
  risingLyrics: false,
  customTransitions: false,
  unlimitedPlaylists: false,
  aiUnlimited: false,
};

const VIP_ENTITLEMENTS: ProEntitlementsDto = {
  proStage: true,
  liveMvBackground: true,
  edgeLighting: true,
  risingLyrics: true,
  customTransitions: true,
  unlimitedPlaylists: true,
  aiUnlimited: true,
};

const VALID_TRANSITION_STYLES = new Set<ProTransitionStyleCode>([
  'cinematic-dissolve',
  'cover-flow-3d',
  'soft-fade',
]);

const BOOLEAN_PREFERENCE_KEYS: ReadonlyArray<
  keyof Pick<
    ProPreferencesPayloadDto,
    | 'showMvBackground'
    | 'showEdgeLight'
    | 'showLyrics'
    | 'showClock'
    | 'showContinueRail'
    | 'showCoverCard'
    | 'lowPowerMode'
  >
> = [
  'showMvBackground',
  'showEdgeLight',
  'showLyrics',
  'showClock',
  'showContinueRail',
  'showCoverCard',
  'lowPowerMode',
];

function toPreferencesPayload(
  record: Pick<
    UserProPreferenceRecord,
    | 'transitionStyle'
    | 'showMvBackground'
    | 'showEdgeLight'
    | 'showLyrics'
    | 'showClock'
    | 'showContinueRail'
    | 'showCoverCard'
    | 'lowPowerMode'
    | 'mvBlur'
    | 'mvDim'
    | 'edgeIntensity'
  > & { updatedAt?: Date },
): ProPreferencesPayloadDto {
  return {
    transitionStyle: record.transitionStyle,
    showMvBackground: record.showMvBackground,
    showEdgeLight: record.showEdgeLight,
    showLyrics: record.showLyrics,
    showClock: record.showClock,
    showContinueRail: record.showContinueRail,
    showCoverCard: record.showCoverCard,
    lowPowerMode: record.lowPowerMode,
    mvBlur: record.mvBlur,
    mvDim: record.mvDim,
    edgeIntensity: record.edgeIntensity,
    ...(record.updatedAt ? { updatedAt: record.updatedAt.toISOString() } : {}),
  };
}

@Injectable()
export class ProPlanService {
  private readonly logger = new Logger(ProPlanService.name);

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(BillingService) private readonly billingService: BillingService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Optional()
    @Inject(NotificationsService)
    private readonly notifications?: NotificationsService,
  ) {}

  async listPlans(): Promise<SubscriptionPlanRecord[]> {
    return this.database.listSubscriptionPlans(true);
  }

  async getStatus(userId?: string): Promise<ProStatusDto> {
    if (!userId) {
      return {
        authenticated: false,
        planTier: 'FREE',
        isVip: false,
        isExpired: false,
        vipExpiresAt: null,
        daysRemaining: 0,
        activeSubscription: null,
        entitlements: { ...FREE_ENTITLEMENTS },
        preferences: toPreferencesPayload(DEFAULT_PRO_PREFERENCES),
      };
    }

    const user = await this.database.findUserById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const now = new Date();
    const vipActive = isActiveVip(user, now);
    const isExpired = Boolean(
      user.planTier === 'VIP' &&
        user.vipExpiresAt &&
        user.vipExpiresAt.getTime() <= now.getTime(),
    );
    const daysRemaining =
      vipActive && user.vipExpiresAt
        ? Math.max(
            1,
            Math.ceil((user.vipExpiresAt.getTime() - now.getTime()) / 86_400_000),
          )
        : 0;

    const [activeSubscription, preference] = await Promise.all([
      vipActive
        ? this.database.getActiveSubscriptionForUser(user.id)
        : Promise.resolve(null),
      this.database.getUserProPreference(user.id),
    ]);

    return {
      authenticated: true,
      planTier: vipActive ? 'VIP' : 'FREE',
      isVip: vipActive,
      isExpired,
      vipExpiresAt: user.vipExpiresAt ? user.vipExpiresAt.toISOString() : null,
      daysRemaining,
      activeSubscription,
      entitlements: vipActive ? { ...VIP_ENTITLEMENTS } : { ...FREE_ENTITLEMENTS },
      preferences: toPreferencesPayload(preference),
    };
  }

  async getPreferences(userId: string): Promise<ProPreferencesPayloadDto> {
    const user = await this.database.findUserById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    const pref = await this.database.getUserProPreference(userId);
    return toPreferencesPayload(pref);
  }

  async updatePreferences(
    userId: string,
    dto: UpdateProPreferencesDto,
  ): Promise<ProPreferencesPayloadDto> {
    if (!dto || typeof dto !== 'object' || Array.isArray(dto)) {
      throw new BadRequestException('Invalid Pro preferences payload');
    }

    const user = await this.database.findUserById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const patch: Partial<Omit<UserProPreferenceRecord, 'userId' | 'updatedAt'>> =
      {};

    if (dto.transitionStyle !== undefined) {
      if (
        typeof dto.transitionStyle !== 'string' ||
        !VALID_TRANSITION_STYLES.has(dto.transitionStyle)
      ) {
        throw new BadRequestException(
          'transitionStyle must be cinematic-dissolve | cover-flow-3d | soft-fade',
        );
      }
      patch.transitionStyle = dto.transitionStyle;
    }

    for (const key of BOOLEAN_PREFERENCE_KEYS) {
      const value = dto[key];
      if (value !== undefined) {
        if (typeof value !== 'boolean') {
          throw new BadRequestException(`${key} must be a boolean`);
        }
        patch[key] = value;
      }
    }

    if (dto.mvBlur !== undefined) {
      if (typeof dto.mvBlur !== 'number' || !Number.isFinite(dto.mvBlur)) {
        throw new BadRequestException('mvBlur must be a finite number');
      }
      patch.mvBlur = Math.min(20, Math.max(0, Math.round(dto.mvBlur)));
    }

    if (dto.mvDim !== undefined) {
      if (typeof dto.mvDim !== 'number' || !Number.isFinite(dto.mvDim)) {
        throw new BadRequestException('mvDim must be a finite number');
      }
      patch.mvDim = Math.min(75, Math.max(20, Math.round(dto.mvDim)));
    }

    if (dto.edgeIntensity !== undefined) {
      if (
        typeof dto.edgeIntensity !== 'number' ||
        !Number.isFinite(dto.edgeIntensity)
      ) {
        throw new BadRequestException('edgeIntensity must be a finite number');
      }
      patch.edgeIntensity = Math.min(
        100,
        Math.max(0, Math.round(dto.edgeIntensity)),
      );
    }

    const updated = await this.database.upsertUserProPreference(userId, patch);
    return toPreferencesPayload(updated);
  }

  async checkout(
    userId: string,
    dto: ProCheckoutDto = {},
    clientIp = '127.0.0.1',
  ): Promise<ProCheckoutResultDto> {
    const planCode = dto?.planCode?.trim() || 'pro-monthly';
    const plan = await this.database.findSubscriptionPlanByCode(planCode);
    if (!plan || !plan.isActive) {
      throw new BadRequestException('Invalid or inactive subscription plan');
    }

    const payment = await this.billingService.createPaymentUrl(
      {
        planCode: plan.code,
        bankCode: dto?.bankCode,
        locale: dto?.locale,
      },
      userId,
      clientIp,
    );

    return {
      ...payment,
      plan,
    };
  }

  async activateSandbox(
    userId: string,
    dto: ProSandboxActivateDto = {},
  ): Promise<ProSandboxActivateResultDto> {
    const configuredTmn = this.config.vnpayTmnCode?.trim() ?? '';
    const configuredSecret = this.config.vnpayHashSecret?.trim() ?? '';
    const isDefaultSandbox =
      !configuredTmn ||
      !configuredSecret ||
      (configuredTmn === 'DMPTIFY1' &&
        configuredSecret === 'DMPTIFY_SANDBOX_HASH_SECRET_2026');

    if (this.config.nodeEnv === 'production' && !isDefaultSandbox) {
      throw new ForbiddenException(
        'Sandbox activation is disabled in production',
      );
    }

    const user = await this.database.findUserById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const requestedTxnRef = dto?.txnRef?.trim();
    let targetTxnRef: string;
    let planCode: string;
    let vipDays: number;

    if (requestedTxnRef) {
      const existingTxn =
        await this.database.findPaymentByTxnRef(requestedTxnRef);
      if (!existingTxn) {
        throw new NotFoundException('Payment transaction not found');
      }
      if (existingTxn.userId !== userId) {
        throw new ForbiddenException(
          'Cannot activate a payment transaction belonging to another user',
        );
      }

      targetTxnRef = existingTxn.txnRef;
      planCode =
        existingTxn.planCode ?? dto?.planCode?.trim() ?? 'pro-monthly';
      vipDays = existingTxn.durationDays ?? 30;

      if (existingTxn.status === 'PAID') {
        const status = await this.getStatus(userId);
        return {
          user: toAuthenticatedUser(user),
          subscription: status.activeSubscription,
          transaction: existingTxn,
          status,
        };
      }
      if (existingTxn.status === 'FAILED') {
        throw new BadRequestException(
          'Cannot activate a failed payment transaction',
        );
      }
    } else {
      const requestedPlanCode = dto?.planCode?.trim() || 'pro-monthly';
      const plan =
        await this.database.findSubscriptionPlanByCode(requestedPlanCode);
      if (!plan || !plan.isActive) {
        throw new BadRequestException('Invalid or inactive subscription plan');
      }
      planCode = plan.code;
      vipDays = plan.durationDays;
      targetTxnRef = `DMPSBX${Date.now()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      await this.database.createPaymentTransaction({
        txnRef: targetTxnRef,
        userId,
        amountVnd: plan.priceVnd,
        planCode: plan.code,
        durationDays: plan.durationDays,
      });
    }

    const confirmation = await this.database.confirmPaymentAndUpgradeVip({
      txnRef: targetTxnRef,
      vnpTransactionNo: `SBX${Date.now()}`,
      rawIpnPayload: {
        provider: 'sandbox',
        activatedBy: userId,
        planCode,
      },
      paidStatus: 'PAID',
      vipDays,
      planCode,
    });

    if (
      confirmation.outcome === 'NOT_FOUND' ||
      !confirmation.transaction
    ) {
      throw new NotFoundException('Payment transaction not found');
    }

    const upgradedUser =
      confirmation.user ?? (await this.database.findUserById(userId));
    if (upgradedUser?.email && this.notifications) {
      try {
        await this.notifications.sendVipInvoiceEmail({
          toEmail: upgradedUser.email,
          fullName: upgradedUser.fullName,
          txnRef: confirmation.transaction.txnRef,
          amountVnd: confirmation.transaction.amountVnd,
          vipExpiresAt:
            upgradedUser.vipExpiresAt ??
            new Date(Date.now() + vipDays * 86_400_000),
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unknown error';
        this.logger.warn(
          `Sandbox VIP email notice skipped for ${confirmation.transaction.txnRef}: ${message}`,
        );
      }
    }

    const latestStatus = await this.getStatus(userId);
    const finalUser = upgradedUser ?? user;

    return {
      user: toAuthenticatedUser(finalUser),
      subscription:
        confirmation.subscription ?? latestStatus.activeSubscription,
      transaction: confirmation.transaction,
      status: latestStatus,
    };
  }

  async getHistory(userId: string): Promise<ProHistoryDto> {
    const user = await this.database.findUserById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const [subscriptions, transactions] = await Promise.all([
      this.database.listUserSubscriptions(userId, 20),
      this.database.listUserPayments(userId, 20),
    ]);

    return {
      subscriptions,
      transactions,
    };
  }

  async cancelSubscription(userId: string): Promise<{
    cancelledSubscription: UserSubscriptionRecord | null;
    status: ProStatusDto;
  }> {
    const user = await this.database.findUserById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const cancelledSubscription =
      await this.database.cancelActiveSubscription(userId);
    const status = await this.getStatus(userId);

    return {
      cancelledSubscription,
      status,
    };
  }
}
