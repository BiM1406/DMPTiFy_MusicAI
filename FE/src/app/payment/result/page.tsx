import React, { Suspense } from 'react';
import { PaymentResultView } from '../../../components/billing/PaymentResultView';

export default function PaymentResultPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh w-full items-center justify-center bg-surface-canvas p-6 text-sm text-slate-500">
          Đang tải kết quả thanh toán VNPay...
        </div>
      }
    >
      <PaymentResultView />
    </Suspense>
  );
}
