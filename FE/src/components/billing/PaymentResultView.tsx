'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Crown,
  Loader2,
  Receipt,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import {
  createVipCheckout,
  fetchBillingHistoryApi,
  verifyVnpayReturnApi,
  type BillingTransactionDto,
  type VnpayReturnVerificationDto,
} from '../../lib/api-client';
import {
  formatVnpayPayDate,
  getVnpayResponseInfo,
  parseVnpayReturnParams,
  resolvePaymentResultStage,
} from '../../lib/vnpay-result';
import { useAuthStore } from '../../store/useAuthStore';

const AUTO_POLL_MAX_ATTEMPTS = 3;
const AUTO_POLL_INTERVAL_MS = 3000;

export function PaymentResultView() {
  const searchParams = useSearchParams();
  const rawQuery = searchParams.toString();
  const parsed = useMemo(() => parseVnpayReturnParams(rawQuery), [rawQuery]);

  const user = useAuthStore((s) => s.user);
  const hydrateAuth = useAuthStore((s) => s.hydrateAuth);

  const [verifyState, setVerifyState] = useState<{
    query: string;
    verification: VnpayReturnVerificationDto;
    error: string | null;
  } | null>(null);
  const [dbTransaction, setDbTransaction] = useState<BillingTransactionDto | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [retryingCheckout, setRetryingCheckout] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const verifying = parsed.hasParams && verifyState?.query !== rawQuery;
  const verification = verifyState?.query === rawQuery ? verifyState.verification : null;
  const verifyError = verifyState?.query === rawQuery ? verifyState.error : null;

  const syncAccountAndTransaction = useCallback(
    async (txnRef: string) => {
      const currentUser = await hydrateAuth();
      if (!currentUser || !txnRef) return null;
      const historyRes = await fetchBillingHistoryApi();
      if (!historyRes.ok) return null;
      const matched = historyRes.data.find((item) => item.txnRef === txnRef) ?? null;
      setDbTransaction(matched);
      return matched;
    },
    [hydrateAuth],
  );

  useEffect(() => {
    if (!parsed.hasParams) return;
    let active = true;

    void verifyVnpayReturnApi(parsed.verifyQueryString).then(async (res) => {
      if (!active) return;
      if (!res.ok) {
        setVerifyState({
          query: rawQuery,
          verification: { verified: false, code: parsed.responseCode, txnRef: parsed.txnRef },
          error: res.error,
        });
        return;
      }
      const targetTxnRef = res.data.txnRef || parsed.txnRef;
      await syncAccountAndTransaction(targetTxnRef);
      if (active) {
        setVerifyState({
          query: rawQuery,
          verification: res.data,
          error: null,
        });
      }
    });

    return () => {
      active = false;
    };
  }, [parsed, rawQuery, syncAccountAndTransaction]);

  const effectiveCode = verification?.code || parsed.responseCode;
  const effectiveTxnRef = verification?.txnRef || parsed.txnRef;
  const stage = resolvePaymentResultStage({
    hasParams: parsed.hasParams,
    verifying,
    verified: verification ? verification.verified : null,
    responseCode: effectiveCode,
    transactionStatus: parsed.transactionStatus,
    dbTransaction,
  });

  // Auto-poll briefly if VNPay return succeeded before IPN completed
  useEffect(() => {
    if (stage !== 'success_pending_ipn' || !effectiveTxnRef) return;

    let active = true;
    let attempts = 0;
    const timer = window.setInterval(() => {
      attempts += 1;
      void syncAccountAndTransaction(effectiveTxnRef).then((matched) => {
        if (!active) return;
        if (matched?.status === 'PAID' || matched?.status === 'FAILED' || attempts >= AUTO_POLL_MAX_ATTEMPTS) {
          window.clearInterval(timer);
        }
      });
    }, AUTO_POLL_INTERVAL_MS);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [stage, effectiveTxnRef, syncAccountAndTransaction]);

  const handleRefreshStatus = async () => {
    if (!effectiveTxnRef) return;
    setRefreshing(true);
    setActionError(null);
    await syncAccountAndTransaction(effectiveTxnRef);
    setRefreshing(false);
  };

  const handleRetryCheckout = async () => {
    setRetryingCheckout(true);
    setActionError(null);
    const res = await createVipCheckout();
    setRetryingCheckout(false);
    if (!res.ok) {
      setActionError(res.error);
      return;
    }
    window.location.assign(res.data.paymentUrl);
  };

  const responseInfo = getVnpayResponseInfo(effectiveCode);
  const formattedPayDate = formatVnpayPayDate(parsed.payDate);
  const displayAmount = dbTransaction?.amountVnd ?? parsed.amountVnd;
  const displayTransactionNo = dbTransaction?.vnpTransactionNo || parsed.transactionNo;

  return (
    <div className="min-h-dvh w-full overflow-y-auto bg-surface-canvas px-4 py-8 text-slate-900 dark:text-white sm:px-8">
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border-hairline bg-surface-card px-4 py-2 text-sm font-semibold hover:bg-surface-card-hover"
          >
            <ArrowLeft size={16} />
            <span>Quay lại DMPTiFy</span>
          </Link>
          <Link
            href="/profile"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border-hairline bg-surface-card px-4 py-2 text-sm font-semibold hover:bg-surface-card-hover"
          >
            <Receipt size={16} />
            <span>Hồ sơ & Hóa đơn</span>
          </Link>
        </div>

        <section className="glass-card flex flex-col gap-6 rounded-2xl border border-border-hairline bg-surface-card p-6 sm:p-8">
          {stage === 'empty' && (
            <div className="flex flex-col items-center gap-4 py-6 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-500/15 text-slate-500 dark:text-slate-300">
                <Receipt size={32} />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-2xl font-bold tracking-tight">Chưa có thông tin giao dịch</h1>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Trang này hiển thị kết quả sau khi bạn hoàn tất thanh toán gói VIP qua cổng VNPay.
                </p>
              </div>
              <div className="mt-2 flex flex-wrap justify-center gap-3">
                <Link
                  href="/profile"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  <Crown size={16} />
                  <span>Đi tới nâng cấp VIP</span>
                </Link>
              </div>
            </div>
          )}

          {stage === 'verifying' && (
            <div className="flex flex-col items-center gap-4 py-8 text-center">
              <Loader2 size={40} className="animate-spin text-emerald-500" />
              <div className="space-y-1">
                <h1 className="text-xl font-bold">Đang xác thực kết quả VNPay...</h1>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Hệ thống đang kiểm tra chữ ký bảo mật và đồng bộ trạng thái gói VIP của bạn.
                </p>
              </div>
            </div>
          )}

          {stage === 'invalid_signature' && (
            <div className="flex flex-col items-center gap-4 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-500">
                <ShieldAlert size={34} />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-2xl font-bold tracking-tight text-rose-500">
                  Không thể xác thực chữ ký giao dịch
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {verifyError ||
                    'Dữ liệu trả về từ VNPay không khớp chữ ký bảo mật hoặc cấu hình VNPay trên máy chủ chưa sẵn sàng.'}
                </p>
              </div>
            </div>
          )}

          {stage === 'success_confirmed' && (
            <div className="flex flex-col items-center gap-4 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
                <CheckCircle2 size={36} />
              </div>
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-bold text-amber-500">
                  <Crown size={13} />
                  DMPTiFy VIP Đã Kích Hoạt
                </span>
                <h1 className="text-2xl font-bold tracking-tight">Thanh toán thành công!</h1>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Gói VIP 30 ngày đã được kích hoạt cho tài khoản của bạn.
                  {user?.vipExpiresAt
                    ? ` Hiệu lực đến ${new Date(user.vipExpiresAt).toLocaleDateString('vi-VN')}.`
                    : ''}
                </p>
              </div>
            </div>
          )}

          {stage === 'success_pending_ipn' && (
            <div className="flex flex-col items-center gap-4 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500">
                <Clock3 size={34} />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-2xl font-bold tracking-tight">
                  VNPay đã ghi nhận thanh toán
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Chữ ký VNPay hợp lệ (mã 00). Hệ thống đang chờ tín hiệu xác nhận IPN từ VNPay để
                  tự động nâng cấp VIP trong cơ sở dữ liệu.
                </p>
              </div>
              <button
                type="button"
                disabled={refreshing}
                onClick={() => void handleRefreshStatus()}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border-hairline bg-surface-raised px-5 py-2 text-sm font-semibold hover:bg-surface-card-hover disabled:opacity-50"
              >
                <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
                <span>{refreshing ? 'Đang kiểm tra...' : 'Kiểm tra lại trạng thái'}</span>
              </button>
            </div>
          )}

          {stage === 'failed' && (
            <div className="flex flex-col items-center gap-4 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-500">
                <XCircle size={36} />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-2xl font-bold tracking-tight">{responseInfo.title}</h1>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {responseInfo.description}
                </p>
              </div>
            </div>
          )}

          {parsed.hasParams && stage !== 'verifying' && (
            <>
              <div className="rounded-xl border border-border-hairline bg-surface-raised/60 p-4">
                <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Chi tiết giao dịch
                </h2>
                <dl className="grid grid-cols-1 gap-2.5 text-sm sm:grid-cols-2">
                  <div className="flex flex-col">
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Mã đơn hàng</dt>
                    <dd className="font-mono font-semibold">{effectiveTxnRef || '—'}</dd>
                  </div>
                  <div className="flex flex-col">
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Số tiền</dt>
                    <dd className="font-semibold tabular-nums">
                      {displayAmount !== null ? `${displayAmount.toLocaleString('vi-VN')}đ` : '—'}
                    </dd>
                  </div>
                  <div className="flex flex-col">
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Mã giao dịch VNPay</dt>
                    <dd className="font-mono">{displayTransactionNo || '—'}</dd>
                  </div>
                  <div className="flex flex-col">
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Ngân hàng / Thẻ</dt>
                    <dd>
                      {[parsed.bankCode, parsed.cardType].filter(Boolean).join(' · ') || '—'}
                    </dd>
                  </div>
                  <div className="flex flex-col">
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Mã phản hồi VNPay</dt>
                    <dd className="font-mono">{effectiveCode || '—'}</dd>
                  </div>
                  <div className="flex flex-col">
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Thời gian thanh toán</dt>
                    <dd className="tabular-nums">{formattedPayDate || '—'}</dd>
                  </div>
                  <div className="flex flex-col sm:col-span-2">
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Trạng thái hệ thống</dt>
                    <dd className="font-semibold">
                      {dbTransaction?.status === 'PAID'
                        ? 'PAID — Đã xác nhận & kích hoạt VIP'
                        : dbTransaction?.status === 'FAILED'
                          ? 'FAILED — Giao dịch thất bại'
                          : dbTransaction?.status === 'PENDING'
                            ? 'PENDING — Chờ xác nhận IPN'
                            : verification?.verified
                              ? 'Chữ ký VNPay hợp lệ'
                              : 'Chưa xác thực'}
                    </dd>
                  </div>
                </dl>
              </div>

              {actionError && (
                <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-500">
                  {actionError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <Link
                  href="/profile"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  <Receipt size={16} />
                  <span>Xem hồ sơ & hóa đơn</span>
                </Link>
                {(stage === 'failed' || stage === 'invalid_signature') && user && (
                  <button
                    type="button"
                    disabled={retryingCheckout}
                    onClick={() => void handleRetryCheckout()}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border-hairline bg-surface-raised px-5 py-2.5 text-sm font-semibold hover:bg-surface-card-hover disabled:opacity-50"
                  >
                    <Crown size={16} />
                    <span>{retryingCheckout ? 'Đang tạo liên kết...' : 'Thử thanh toán lại'}</span>
                  </button>
                )}
                <Link
                  href="/"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border-hairline bg-surface-card px-5 py-2.5 text-sm font-semibold hover:bg-surface-card-hover"
                >
                  <span>Nghe nhạc ngay</span>
                </Link>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
