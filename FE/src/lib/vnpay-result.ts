export interface ParsedVnpayReturnParams {
  hasParams: boolean;
  txnRef: string;
  responseCode: string;
  transactionStatus: string;
  amountVnd: number | null;
  transactionNo: string;
  bankCode: string;
  cardType: string;
  payDate: string;
  orderInfo: string;
  verifyQueryString: string;
}

export interface VnpayResponseInfo {
  title: string;
  description: string;
  isSuccessCode: boolean;
}

export type PaymentResultStage =
  | 'empty'
  | 'verifying'
  | 'invalid_signature'
  | 'success_confirmed'
  | 'success_pending_ipn'
  | 'failed';

export interface PaymentTransactionSummary {
  txnRef: string;
  status: 'PENDING' | 'PAID' | 'FAILED';
  amountVnd: number;
  vnpTransactionNo: string | null;
  paidAt: string | null;
}

const VNPAY_RESPONSE_MAP: Record<string, { title: string; description: string }> = {
  '00': {
    title: 'Giao dịch thành công',
    description: 'Cổng thanh toán VNPay đã xác nhận thanh toán thành công.',
  },
  '07': {
    title: 'Giao dịch bị nghi ngờ',
    description: 'Trừ tiền thành công nhưng giao dịch bị nghi ngờ liên quan đến lừa đảo hoặc bất thường.',
  },
  '09': {
    title: 'Thẻ chưa đăng ký Internet Banking',
    description: 'Thẻ hoặc tài khoản ngân hàng chưa đăng ký dịch vụ Internet Banking.',
  },
  '10': {
    title: 'Xác thực thông tin quá 3 lần',
    description: 'Bạn đã nhập sai thông tin thẻ hoặc tài khoản quá 3 lần cho phép.',
  },
  '11': {
    title: 'Hết thời gian chờ thanh toán',
    description: 'Phiên thanh toán VNPay đã hết hạn. Vui lòng tạo giao dịch mới.',
  },
  '12': {
    title: 'Thẻ hoặc tài khoản đang bị khóa',
    description: 'Vui lòng liên hệ ngân hàng phát hành thẻ để kiểm tra trạng thái tài khoản.',
  },
  '13': {
    title: 'Sai mã xác thực OTP',
    description: 'Mã OTP nhập vào không chính xác. Vui lòng thử lại giao dịch.',
  },
  '24': {
    title: 'Bạn đã hủy giao dịch',
    description: 'Giao dịch nâng cấp VIP đã bị hủy trước khi hoàn tất trên cổng VNPay.',
  },
  '51': {
    title: 'Số dư tài khoản không đủ',
    description: 'Tài khoản ngân hàng không đủ số dư để thực hiện thanh toán.',
  },
  '65': {
    title: 'Vượt hạn mức giao dịch trong ngày',
    description: 'Tài khoản đã vượt quá hạn mức giao dịch cho phép trong ngày.',
  },
  '75': {
    title: 'Ngân hàng đang bảo trì',
    description: 'Ngân hàng thanh toán hiện đang tạm bảo trì. Vui lòng thử lại sau.',
  },
  '79': {
    title: 'Nhập sai mật khẩu quá số lần quy định',
    description: 'Bạn đã nhập sai mật khẩu thanh toán quá số lần quy định. Vui lòng thực hiện lại.',
  },
};

export function parseVnpayReturnParams(
  input: string | URLSearchParams,
): ParsedVnpayReturnParams {
  const params = typeof input === 'string' ? new URLSearchParams(input) : input;
  const vnpOnly = new URLSearchParams();
  let hasParams = false;

  params.forEach((value, key) => {
    if (key.startsWith('vnp_') && value !== '') {
      vnpOnly.set(key, value);
      hasParams = true;
    }
  });

  const rawAmount = vnpOnly.get('vnp_Amount') ?? '';
  const parsedAmount = /^\d+$/.test(rawAmount) ? Math.round(Number(rawAmount) / 100) : null;

  return {
    hasParams,
    txnRef: vnpOnly.get('vnp_TxnRef') ?? '',
    responseCode: vnpOnly.get('vnp_ResponseCode') ?? '',
    transactionStatus: vnpOnly.get('vnp_TransactionStatus') ?? '',
    amountVnd: parsedAmount,
    transactionNo: vnpOnly.get('vnp_TransactionNo') ?? '',
    bankCode: vnpOnly.get('vnp_BankCode') ?? '',
    cardType: vnpOnly.get('vnp_CardType') ?? '',
    payDate: vnpOnly.get('vnp_PayDate') ?? '',
    orderInfo: vnpOnly.get('vnp_OrderInfo') ?? '',
    verifyQueryString: vnpOnly.toString(),
  };
}

export function getVnpayResponseInfo(code: string): VnpayResponseInfo {
  const normalized = code.trim();
  const matched = VNPAY_RESPONSE_MAP[normalized];
  if (matched) {
    return {
      ...matched,
      isSuccessCode: normalized === '00',
    };
  }
  return {
    title: 'Thanh toán không thành công',
    description: normalized
      ? `VNPay trả về mã phản hồi ${normalized}. Vui lòng kiểm tra lại giao dịch hoặc thử lại.`
      : 'Không nhận được mã kết quả hợp lệ từ cổng thanh toán VNPay.',
    isSuccessCode: false,
  };
}

export function formatVnpayPayDate(raw: string): string {
  const digits = raw.trim();
  if (!/^\d{14}$/.test(digits)) return '';
  const yyyy = digits.slice(0, 4);
  const mm = digits.slice(4, 6);
  const dd = digits.slice(6, 8);
  const hh = digits.slice(8, 10);
  const mi = digits.slice(10, 12);
  const ss = digits.slice(12, 14);
  return `${dd}/${mm}/${yyyy} ${hh}:${mi}:${ss}`;
}

export function resolvePaymentResultStage(input: {
  hasParams: boolean;
  verifying: boolean;
  verified: boolean | null;
  responseCode: string;
  transactionStatus?: string;
  dbTransaction?: PaymentTransactionSummary | null;
}): PaymentResultStage {
  if (!input.hasParams) return 'empty';
  if (input.verifying || input.verified === null) return 'verifying';
  if (!input.verified) return 'invalid_signature';

  const statusOk = !input.transactionStatus || input.transactionStatus === '00';
  const vnpaySucceeded = input.responseCode === '00' && statusOk;

  if (input.dbTransaction?.status === 'PAID') {
    return 'success_confirmed';
  }
  if (input.dbTransaction?.status === 'FAILED') {
    return 'failed';
  }
  if (vnpaySucceeded) {
    return 'success_pending_ipn';
  }
  return 'failed';
}
