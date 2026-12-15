import crypto from 'node:crypto';
import { BadRequestException, Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { AppConfigService } from '../../config/env.config.js';
import { DatabaseService } from '../../database/database.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { VnpaySigner } from './vnpay.signer.js';

export interface CreateVnpayUrlDto {
  amountVnd?: number;
  orderInfo?: string;
  bankCode?: string;
  locale?: 'vn' | 'en';
}

export interface CreateVnpayUrlResult {
  paymentUrl: string;
  txnRef: string;
  amountVnd: number;
  provider: 'vnpay' | 'sandbox';
}

export interface VnpayIpnResponse {
  RspCode: string;
  Message: string;
}

export interface VnpayReturnResult {
  verified: boolean;
  code: string;
  txnRef: string;
}

const DEFAULT_VIP_PRICE_VND = 49000;

function formatVnpayDate(date: Date): string {
  const vnTime = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const yyyy = vnTime.getUTCFullYear();
  const mm = String(vnTime.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(vnTime.getUTCDate()).padStart(2, '0');
  const hh = String(vnTime.getUTCHours()).padStart(2, '0');
  const mi = String(vnTime.getUTCMinutes()).padStart(2, '0');
  const ss = String(vnTime.getUTCSeconds()).padStart(2, '0');
  return `${yyyy}${mm}${dd}${hh}${mi}${ss}`;
}

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Inject(VnpaySigner) private readonly vnpaySigner: VnpaySigner,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
  ) {}

  async createPaymentUrl(
    dto: CreateVnpayUrlDto | undefined,
    userId: string,
    clientIp = '127.0.0.1',
  ): Promise<CreateVnpayUrlResult> {
    const merchant = this.merchant();
    if (!merchant) throw new ServiceUnavailableException('VNPay is not configured');
    if ((dto?.orderInfo !== undefined && (typeof dto.orderInfo !== 'string' || dto.orderInfo.length > 200)) ||
        (dto?.bankCode !== undefined && (typeof dto.bankCode !== 'string' || !/^[A-Za-z0-9]{1,24}$/.test(dto.bankCode)))) {
      throw new BadRequestException('Invalid payment details');
    }
    const amountVnd = DEFAULT_VIP_PRICE_VND;
    if (dto?.amountVnd !== undefined && dto.amountVnd !== amountVnd) {
      throw new BadRequestException('Amount does not match the VIP plan price');
    }

    const txnRef = `DMP${Date.now()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    await this.database.createPaymentTransaction({
      txnRef,
      userId,
      amountVnd,
    });

    const { tmnCode, hashSecret } = merchant;
    const baseUrl = this.config.vnpayUrl;
    const returnUrl = this.config.vnpayReturnUrl;

    const params: Record<string, string | number> = {
      vnp_Version: '2.1.0',
      vnp_Command: 'pay',
      vnp_TmnCode: tmnCode,
      vnp_Amount: amountVnd * 100,
      vnp_CurrCode: 'VND',
      vnp_TxnRef: txnRef,
      vnp_OrderInfo: dto?.orderInfo?.trim() || `Nang cap DMPTiFy VIP 30 ngay - ${txnRef}`,
      vnp_OrderType: 'other',
      vnp_Locale: dto?.locale === 'en' ? 'en' : 'vn',
      vnp_ReturnUrl: returnUrl,
      vnp_IpAddr: clientIp || '127.0.0.1',
      vnp_CreateDate: formatVnpayDate(new Date()),
    };

    if (dto?.bankCode?.trim()) {
      params.vnp_BankCode = dto.bankCode.trim();
    }

    const paymentUrl = this.vnpaySigner.createSignedUrl(baseUrl, params, hashSecret);

    return {
      paymentUrl,
      txnRef,
      amountVnd,
      provider: 'vnpay',
    };
  }

  async handleIpn(query: Record<string, unknown>): Promise<VnpayIpnResponse> {
    const merchant = this.merchant();
    if (!merchant) throw new ServiceUnavailableException('VNPay is not configured');
    if (query.vnp_TmnCode !== merchant.tmnCode || !this.vnpaySigner.verifySignature(query, merchant.hashSecret)) {
      return { RspCode: '97', Message: 'Invalid Checksum' };
    }

    const txnRef = typeof query.vnp_TxnRef === 'string' ? query.vnp_TxnRef.trim() : '';
    if (!txnRef) {
      return { RspCode: '01', Message: 'Order not Found' };
    }

    const txn = await this.database.findPaymentByTxnRef(txnRef);
    if (!txn) {
      return { RspCode: '01', Message: 'Order not Found' };
    }

    if (typeof query.vnp_Amount !== 'string' || !/^\d+$/.test(query.vnp_Amount) ||
        Number(query.vnp_Amount) !== txn.amountVnd * 100) {
      return { RspCode: '04', Message: 'Invalid Amount' };
    }

    if (txn.status !== 'PENDING') {
      return { RspCode: '02', Message: 'Order already confirmed' };
    }

    const responseCode = typeof query.vnp_ResponseCode === 'string' ? query.vnp_ResponseCode : '';
    const transactionStatus = query.vnp_TransactionStatus;
    if (!/^\d{2}$/.test(responseCode) || typeof transactionStatus !== 'string' || !/^\d{2}$/.test(transactionStatus)) {
      return { RspCode: '99', Message: 'Invalid payment status' };
    }
    const isSuccess = responseCode === '00' && transactionStatus === '00';
    const paidStatus = isSuccess ? 'PAID' : 'FAILED';
    const vnpTransactionNo =
      typeof query.vnp_TransactionNo === 'string' ? query.vnp_TransactionNo : '';

    const result = await this.database.confirmPaymentAndUpgradeVip({
      txnRef,
      vnpTransactionNo,
      rawIpnPayload: { ...query },
      paidStatus,
      vipDays: isSuccess ? 30 : undefined,
    });

    if (result.outcome === 'NOT_FOUND') {
      return { RspCode: '01', Message: 'Order not Found' };
    }

    if (result.outcome === 'ALREADY_CONFIRMED') {
      return { RspCode: '02', Message: 'Order already confirmed' };
    }

    if (result.outcome === 'UPDATED_PAID') {
      const upgradedUser = result.user ?? (await this.database.findUserById(txn.userId));
      if (upgradedUser?.email) {
        try {
          await this.notifications.sendVipInvoiceEmail({
            toEmail: upgradedUser.email,
            fullName: upgradedUser.fullName,
            txnRef: txn.txnRef,
            amountVnd: txn.amountVnd,
            vipExpiresAt:
              upgradedUser.vipExpiresAt ?? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          });
        } catch (error) {
          const reason = error instanceof Error ? error.message : 'Unknown error';
          this.logger.warn(`Failed to send VIP invoice email for ${txn.txnRef}: ${reason}`);
        }
      }
    }

    return { RspCode: '00', Message: 'Confirm Success' };
  }

  handleReturn(query: Record<string, unknown>): VnpayReturnResult {
    const merchant = this.merchant();
    const vnpParams: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(query)) {
      if (key.startsWith('vnp_')) {
        vnpParams[key] = value;
      }
    }
    const verified = !!merchant && vnpParams.vnp_TmnCode === merchant.tmnCode &&
      this.vnpaySigner.verifySignature(vnpParams, merchant.hashSecret);
    const code = typeof vnpParams.vnp_ResponseCode === 'string' ? vnpParams.vnp_ResponseCode : '';
    const txnRef = typeof vnpParams.vnp_TxnRef === 'string' ? vnpParams.vnp_TxnRef : '';
    return {
      verified,
      code,
      txnRef,
    };
  }

  buildFrontendReturnUrl(query: Record<string, unknown>): string {
    const target = new URL('/payment/result', this.config.frontendUrl);
    for (const [key, rawValue] of Object.entries(query)) {
      if (!key.startsWith('vnp_')) continue;
      const value = Array.isArray(rawValue) ? rawValue[0] : rawValue;
      if (typeof value === 'string' && value.length > 0 && value.length <= 512) {
        target.searchParams.set(key, value);
      }
    }
    return target.toString();
  }

  private merchant() {
    const tmnCode = this.config.vnpayTmnCode?.trim();
    const hashSecret = this.config.vnpayHashSecret?.trim();
    if (!this.config.vnpayUrl || !this.config.vnpayReturnUrl || !tmnCode || !hashSecret || /^(dmptify|replace|your|example|change|placeholder)/i.test(hashSecret) ||
        /^DMPTIFY(?:1|_SANDBOX)$/i.test(tmnCode)) return null;
    if (this.config.nodeEnv === 'production') {
      const urls = [this.config.vnpayUrl, this.config.vnpayReturnUrl].map(value => new URL(value));
      if (urls.some(url => url.protocol !== 'https:' || url.hostname === 'sandbox.vnpayment.vn')) return null;
    }
    return { tmnCode, hashSecret };
  }
}
