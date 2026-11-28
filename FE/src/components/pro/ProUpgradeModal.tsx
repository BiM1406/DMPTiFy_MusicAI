'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  LoaderCircle,
  LogIn,
  Minus,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  activateSandboxPro,
  checkoutProPlan,
  fetchProPlans,
  type ProSubscriptionPlanDto,
} from '../../lib/api-client';
import { usePanelFocus } from '../../hooks/usePanelFocus';
import { useAuthStore } from '../../store/useAuthStore';
import { useProUiStore } from '../../store/useProUiStore';

const STANDARD_ITEMS: ReadonlyArray<string> = [
  'Bố cục 3 vùng cố định với thanh phát nhạc ở đáy',
  'Nền phẳng hoặc hiệu ứng kính theo giao diện hệ thống',
  'Hộp thoại lời bài hát dạng danh sách cuộn',
  'Chuyển bài trực tiếp trong danh sách phát chuẩn',
];

const PRO_ITEMS: ReadonlyArray<string> = [
  'Sân khấu toàn màn hình không viền, tự ẩn thanh điều khiển khi đứng yên',
  'MV YouTube phát trực tiếp làm nền, chỉnh độ mờ 0–20px và độ tối 20–75%',
  'Ánh sáng viền 4 cạnh theo màu bìa và nhịp BPM, tắt hẳn khi tạm dừng',
  'Lời bài hát trồi từng dòng, đồng hồ kính, cột tiếp theo và Cover Flow 3D',
  'Đồng bộ cấu hình Pro Stage và thời hạn gói VIP vào cơ sở dữ liệu',
];

const FALLBACK_PLANS: ProSubscriptionPlanDto[] = [
  {
    code: 'pro-monthly',
    name: 'DMPTiFy Pro · 1 Tháng',
    description: 'Mở khóa toàn bộ Pro Stage trong 30 ngày.',
    priceVnd: 49000,
    durationDays: 30,
    savingsPercent: 0,
    badgeText: null,
    features: PRO_ITEMS.slice(0, 4),
    isRecommended: false,
    isActive: true,
    sortOrder: 1,
  },
  {
    code: 'pro-quarterly',
    name: 'DMPTiFy Pro · 3 Tháng',
    description: 'Tiết kiệm 12% cho chu kỳ 90 ngày.',
    priceVnd: 129000,
    durationDays: 90,
    savingsPercent: 12,
    badgeText: 'Phổ biến nhất',
    features: PRO_ITEMS.slice(),
    isRecommended: true,
    isActive: true,
    sortOrder: 2,
  },
  {
    code: 'pro-yearly',
    name: 'DMPTiFy Pro · 1 Năm',
    description: 'Tiết kiệm 15% cho trọn 365 ngày.',
    priceVnd: 499000,
    durationDays: 365,
    savingsPercent: 15,
    badgeText: 'Tiết kiệm nhất',
    features: PRO_ITEMS.slice(),
    isRecommended: false,
    isActive: true,
    sortOrder: 3,
  },
];

function formatVnd(amount: number): string {
  return `${amount.toLocaleString('vi-VN')}đ`;
}

export const ProUpgradeModal: React.FC = () => {
  const isUpgradeModalOpen = useProUiStore((s) => s.isUpgradeModalOpen);
  const closeUpgradeModal = useProUiStore((s) => s.closeUpgradeModal);
  const openProStage = useProUiStore((s) => s.openProStage);

  const authUser = useAuthStore((s) => s.user);
  const openAuthModal = useAuthStore((s) => s.openAuthModal);
  const setUser = useAuthStore((s) => s.setUser);
  const isVip = authUser?.planTier === 'VIP';

  const [plans, setPlans] = useState<ProSubscriptionPlanDto[]>(FALLBACK_PLANS);
  const [selectedPlanCode, setSelectedPlanCode] = useState<string>('pro-monthly');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isActivatingSandbox, setIsActivatingSandbox] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentNotice, setPaymentNotice] = useState<string | null>(null);
  const [fallbackPaymentUrl, setFallbackPaymentUrl] = useState<string | null>(
    null,
  );
  const [pendingSandboxTxnRef, setPendingSandboxTxnRef] = useState<
    string | null
  >(null);

  const panelRef = useRef<HTMLDivElement>(null);
  usePanelFocus(panelRef, isUpgradeModalOpen, false);

  const selectedPlan =
    plans.find((plan) => plan.code === selectedPlanCode) ??
    plans[0] ??
    FALLBACK_PLANS[0];

  const resetMessages = () => {
    setPaymentError(null);
    setPaymentNotice(null);
    setFallbackPaymentUrl(null);
    setPendingSandboxTxnRef(null);
  };

  const handleClose = () => {
    resetMessages();
    closeUpgradeModal();
  };

  useEffect(() => {
    if (!isUpgradeModalOpen) return;
    const controller = new AbortController();
    void fetchProPlans(controller.signal).then((remotePlans) => {
      if (controller.signal.aborted || !remotePlans || remotePlans.length === 0) {
        return;
      }
      setPlans(remotePlans);
      setSelectedPlanCode((prev) =>
        remotePlans.some((p) => p.code === prev) ? prev : remotePlans[0].code,
      );
    });
    return () => controller.abort();
  }, [isUpgradeModalOpen]);

  useEffect(() => {
    if (!isUpgradeModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      setPaymentError(null);
      setPaymentNotice(null);
      setFallbackPaymentUrl(null);
      setPendingSandboxTxnRef(null);
      closeUpgradeModal();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isUpgradeModalOpen, closeUpgradeModal]);

  if (!isUpgradeModalOpen) {
    return null;
  }

  const handleUpgrade = async () => {
    if (isSubmitting) return;

    if (!authUser) {
      resetMessages();
      closeUpgradeModal();
      openAuthModal('login');
      return;
    }

    setIsSubmitting(true);
    resetMessages();

    const res = await checkoutProPlan({
      planCode: selectedPlan.code,
      locale: 'vn',
    });
    setIsSubmitting(false);

    if (!res.ok) {
      if (res.statusCode === 401) {
        closeUpgradeModal();
        openAuthModal('login');
        return;
      }
      setPaymentError(res.error);
      return;
    }

    const paymentUrl = res.data?.paymentUrl?.trim();
    if (!paymentUrl) {
      setPaymentError('Không nhận được đường dẫn thanh toán từ VNPay.');
      return;
    }

    if (res.data.provider === 'sandbox') {
      setPendingSandboxTxnRef(res.data.txnRef);
    }

    if (typeof window !== 'undefined') {
      const popup = window.open(paymentUrl, '_blank', 'noopener,noreferrer');
      if (popup) {
        setPaymentNotice(
          res.data.provider === 'sandbox'
            ? `Đã tạo đơn ${res.data.txnRef} (${formatVnd(res.data.amountVnd)}) và mở cổng VNPay Sandbox ở tab mới.`
            : 'Đã mở cổng thanh toán VNPay ở tab mới.',
        );
      } else {
        setFallbackPaymentUrl(paymentUrl);
      }
    }
  };

  const handleActivateSandbox = async () => {
    if (isActivatingSandbox || !pendingSandboxTxnRef) return;
    setIsActivatingSandbox(true);
    setPaymentError(null);

    const res = await activateSandboxPro({
      txnRef: pendingSandboxTxnRef,
      planCode: selectedPlan.code,
    });
    setIsActivatingSandbox(false);

    if (!res.ok) {
      setPaymentError(res.error);
      return;
    }

    setUser(res.data.user);
    resetMessages();
    closeUpgradeModal();
    openProStage();
  };

  const upgradeCtaLabel = !authUser
    ? 'Đăng nhập để tiếp tục'
    : isSubmitting
      ? 'Đang tạo liên kết VNPay…'
      : `Nâng cấp · ${formatVnd(selectedPlan.priceVnd)}`;

  return (
    <>
      <button
        data-panel-backdrop
        type="button"
        aria-label="Đóng hộp thoại nâng cấp VIP Pro"
        onClick={handleClose}
        className="fixed inset-0 z-[80] bg-black/65"
      />
      <div
        data-overlay-panel
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pro-upgrade-modal-title"
        tabIndex={-1}
        className="fixed left-1/2 top-1/2 z-[85] max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto spotify-scroll rounded-2xl border border-border-hairline bg-surface-chrome p-6 text-slate-900 transition-colors dark:text-white"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border-hairline pb-4">
          <div>
            <h2
              id="pro-upgrade-modal-title"
              className="text-lg font-medium text-slate-900 dark:text-white"
            >
              Giao diện sân khấu DMPTiFy Pro Stage
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Đối chiếu giao diện bản thường và gói DMPTiFy Pro theo trạng thái tài khoản
            </p>
          </div>
          <button
            type="button"
            data-panel-initial-focus
            onClick={handleClose}
            aria-label="Đóng hộp thoại nâng cấp Pro"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-surface-card-hover hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <X size={20} strokeWidth={1.75} />
          </button>
        </div>

        {/* Plan Selector */}
        {!isVip && (
          <div
            role="radiogroup"
            aria-label="Chọn chu kỳ gói VIP Pro"
            className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3"
          >
            {plans.map((plan) => {
              const isSelected = plan.code === selectedPlan.code;
              return (
                <button
                  key={plan.code}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => {
                    setSelectedPlanCode(plan.code);
                    resetMessages();
                  }}
                  className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${
                    isSelected
                      ? 'border-emerald-500 bg-surface-card-active'
                      : 'border-border-hairline bg-surface-raised hover:bg-surface-card-hover'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                      {plan.durationDays} ngày
                    </span>
                    {plan.badgeText && (
                      <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                        {plan.badgeText}
                      </span>
                    )}
                  </div>
                  <span className="text-base font-medium tabular-nums text-slate-900 dark:text-white">
                    {formatVnd(plan.priceVnd)}
                  </span>
                  {plan.savingsPercent > 0 && (
                    <span className="text-[11px] tabular-nums text-emerald-700 dark:text-emerald-300">
                      Tiết kiệm {plan.savingsPercent}%
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Standard column */}
          <section
            aria-labelledby="compare-standard-title"
            className="rounded-xl border border-border-hairline bg-surface-raised p-4"
          >
            <h3
              id="compare-standard-title"
              className="text-sm font-medium text-slate-900 dark:text-white"
            >
              Bản Thường (Standard UI)
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Mặc định miễn phí cho mọi tài khoản
            </p>
            <ul className="mt-3 flex flex-col gap-2.5">
              {STANDARD_ITEMS.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300"
                >
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center text-slate-500 dark:text-slate-400">
                    <Minus size={14} strokeWidth={1.75} />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Pro Stage column */}
          <section
            aria-labelledby="compare-pro-title"
            className="rounded-xl border border-emerald-500/40 bg-surface-card p-4"
          >
            <h3
              id="compare-pro-title"
              className="text-sm font-medium text-slate-900 dark:text-white"
            >
              Bản Pro (Pro Stage UI)
            </h3>
            <p className="mt-1 text-xs font-medium tabular-nums text-emerald-700 dark:text-emerald-300">
              {formatVnd(selectedPlan.priceVnd)} cho {selectedPlan.durationDays} ngày gói VIP
            </p>
            <ul className="mt-3 flex flex-col gap-2.5">
              {PRO_ITEMS.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-800 dark:text-slate-200"
                >
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center text-emerald-600 dark:text-emerald-400">
                    <Check size={15} strokeWidth={2} />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {paymentError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300"
          >
            {paymentError}
          </div>
        )}

        {paymentNotice && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-sm text-emerald-800 dark:text-emerald-200"
          >
            {paymentNotice}
          </div>
        )}

        {fallbackPaymentUrl && (
          <div
            role="status"
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-hairline bg-surface-raised px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-200"
          >
            <span>
              Trình duyệt đã chặn cửa sổ bật lên. Mở liên kết thanh toán trực tiếp:
            </span>
            <a
              href={fallbackPaymentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-800"
            >
              <span>Mở VNPay</span>
              <ExternalLink size={14} strokeWidth={1.75} />
            </a>
          </div>
        )}

        {pendingSandboxTxnRef && (
          <div
            role="status"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-surface-raised px-3.5 py-2.5"
          >
            <span className="text-xs text-slate-700 dark:text-slate-200">
              Đang dùng môi trường VNPay Sandbox. Bấm kích hoạt để hoàn tất đơn{' '}
              <strong className="font-mono">{pendingSandboxTxnRef}</strong> ngay vào tài khoản.
            </span>
            <button
              type="button"
              disabled={isActivatingSandbox}
              onClick={() => void handleActivateSandbox()}
              className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-800 disabled:opacity-45"
            >
              {isActivatingSandbox ? (
                <LoaderCircle size={14} className="motion-safe:animate-spin" />
              ) : (
                <ShieldCheck size={14} strokeWidth={1.75} />
              )}
              <span>Kích hoạt ngay</span>
            </button>
          </div>
        )}

        <div className="mt-5 flex flex-col-reverse gap-2.5 border-t border-border-hairline pt-4 sm:flex-row sm:items-center sm:justify-end">
          {isVip ? (
            <button
              type="button"
              onClick={() => {
                handleClose();
                openProStage();
              }}
              className="flex min-h-11 items-center justify-center whitespace-nowrap rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-emerald-800"
            >
              Mở giao diện Pro Stage
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="flex min-h-11 items-center justify-center whitespace-nowrap rounded-lg border border-border-hairline bg-surface-raised px-4 py-2.5 text-sm font-medium text-slate-900 transition-colors hover:bg-surface-card-hover dark:text-white"
              >
                Tiếp tục dùng Bản Thường
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleUpgrade()}
                className="flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium tabular-nums text-white transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {!authUser && <LogIn size={16} strokeWidth={1.75} />}
                {isSubmitting && (
                  <LoaderCircle size={16} className="motion-safe:animate-spin" />
                )}
                <span>{upgradeCtaLabel}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </>
  );
};
