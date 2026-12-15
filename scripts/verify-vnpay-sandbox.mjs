#!/usr/bin/env node
/**
 * Live verification script for VNPay Sandbox integration.
 *
 * Checks:
 *  1. Root .env has valid non-placeholder VNPAY_TMN_CODE and VNPAY_HASH_SECRET.
 *  2. Live HTTPS handshake against VNPay Sandbox payment gateway (verifies merchant + HMAC-SHA512).
 *  3. Optional local Backend verification (if BE is running on PORT):
 *     - GET /api/v1/payments/vnpay/return (Accept: text/html -> 302 redirect to FE /payment/result)
 *     - GET /api/v1/payments/vnpay/return?format=json -> verified: true
 *     - GET /api/v1/payments/vnpay/ipn (tampered checksum -> RspCode 97; signed unknown order -> RspCode 01)
 */

import crypto from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';

const rootDir = path.resolve(import.meta.dirname, '..');
const envPath = path.join(rootDir, '.env');
const fileEnv = existsSync(envPath) ? parseEnv(readFileSync(envPath, 'utf8')) : {};
const env = { ...fileEnv, ...process.env };

const tmnCode = (env.VNPAY_TMN_CODE ?? '').trim();
const hashSecret = (env.VNPAY_HASH_SECRET ?? '').trim();
const vnpayUrl = (env.VNPAY_URL ?? 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html').trim();
const returnUrl = (
  env.VNPAY_RETURN_URL ?? 'http://localhost:3001/api/v1/payments/vnpay/return'
).trim();
const frontendUrl = (env.FRONTEND_URL ?? 'http://localhost:3000').trim();
const port = Number(env.PORT ?? 3001) || 3001;
const backendBase = `http://localhost:${port}`;

function encodeVnpayValue(value) {
  return encodeURIComponent(String(value)).replace(/%20/g, '+');
}

function buildSignedUrl(baseUrl, params, secret) {
  const keys = Object.keys(params)
    .filter((k) => k !== 'vnp_SecureHash' && k !== 'vnp_SecureHashType')
    .sort();
  const pairs = [];
  for (const key of keys) {
    const val = params[key];
    if (val === undefined || val === null || val === '') continue;
    pairs.push(`${encodeVnpayValue(key)}=${encodeVnpayValue(val)}`);
  }
  const hashData = pairs.join('&');
  const secureHash = crypto
    .createHmac('sha512', secret)
    .update(hashData, 'utf8')
    .digest('hex')
    .toLowerCase();
  const sep = baseUrl.includes('?') ? '&' : '?';
  return `${baseUrl}${sep}${hashData}&vnp_SecureHash=${secureHash}`;
}

function formatVnpayDate(date) {
  const vn = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${vn.getUTCFullYear()}${pad(vn.getUTCMonth() + 1)}${pad(vn.getUTCDate())}` +
    `${pad(vn.getUTCHours())}${pad(vn.getUTCMinutes())}${pad(vn.getUTCSeconds())}`
  );
}

console.log('=== DMPTiFy VNPay Sandbox Verification ===');
console.log(`VNPAY_URL        : ${vnpayUrl}`);
console.log(`VNPAY_RETURN_URL : ${returnUrl}`);
console.log(`FRONTEND_URL     : ${frontendUrl}`);
console.log(`VNPAY_TMN_CODE   : ${tmnCode ? `(set, len=${tmnCode.length})` : '(empty)'}`);
console.log(`VNPAY_HASH_SECRET: ${hashSecret ? `(set, len=${hashSecret.length})` : '(empty)'}`);

const isPlaceholder =
  !tmnCode ||
  !hashSecret ||
  /^DMPTIFY(?:1|_SANDBOX)$/i.test(tmnCode) ||
  /^(dmptify|replace|your|example|change|placeholder)/i.test(hashSecret);

if (isPlaceholder) {
  console.error('\n[BLOCKED] VNPAY_TMN_CODE hoặc VNPAY_HASH_SECRET chưa được cấu hình trong .env.');
  console.error('Hướng dẫn:');
  console.error('  1. Đăng ký Sandbox miễn phí tại: https://sandbox.vnpayment.vn/devreg/');
  console.error('  2. Điền VNPAY_TMN_CODE và VNPAY_HASH_SECRET từ email VNPay vào file .env');
  console.error('  3. Khởi động lại Backend và chạy lại: npm run verify:vnpay');
  process.exit(1);
}

const txnRef = `DMPTEST${Date.now()}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
const payParams = {
  vnp_Version: '2.1.0',
  vnp_Command: 'pay',
  vnp_TmnCode: tmnCode,
  vnp_Amount: 49000 * 100,
  vnp_CurrCode: 'VND',
  vnp_TxnRef: txnRef,
  vnp_OrderInfo: `Kiem thu DMPTiFy VIP Sandbox - ${txnRef}`,
  vnp_OrderType: 'other',
  vnp_Locale: 'vn',
  vnp_ReturnUrl: returnUrl,
  vnp_IpAddr: '127.0.0.1',
  vnp_CreateDate: formatVnpayDate(new Date()),
};

const livePaymentUrl = buildSignedUrl(vnpayUrl, payParams, hashSecret);

console.log('\n[1/3] Checking live VNPay Sandbox gateway handshake...');
let failed = false;
try {
  const response = await fetch(livePaymentUrl, {
    method: 'GET',
    redirect: 'follow',
    headers: { 'User-Agent': 'DMPTiFy-VNPay-Verifier/1.0' },
  });
  const body = await response.text();
  const finalUrl = response.url;
  const vnpErrorMatch =
    finalUrl.match(/Error\.html\?code=(\d+)/i) ||
    body.match(/Mã lỗi[:\s]*(\d{2})/i) ||
    body.match(/Error code[:\s]*(\d{2})/i);

  if (!response.ok || vnpErrorMatch) {
    failed = true;
    const errCode = vnpErrorMatch ? vnpErrorMatch[1] : `HTTP ${response.status}`;
    console.error(`  FAIL: VNPay Sandbox rejected the signed request (${errCode}).`);
    console.error(`  Final URL: ${finalUrl}`);
    if (errCode === '70') {
      console.error('  Gợi ý: Mã lỗi 70 = Sai chữ ký (kiểm tra lại VNPAY_HASH_SECRET).');
    } else if (errCode === '03' || errCode === '71') {
      console.error('  Gợi ý: Kiểm tra lại VNPAY_TMN_CODE hoặc trạng thái website sandbox.');
    }
  } else {
    console.log(`  PASS: VNPay Sandbox accepted merchant & HMAC-SHA512 signature (HTTP ${response.status}).`);
    console.log(`  Checkout page reached: ${finalUrl.split('?')[0]}`);
  }
} catch (err) {
  failed = true;
  console.error(`  FAIL: Could not reach VNPay Sandbox: ${err instanceof Error ? err.message : String(err)}`);
}

console.log(`\n[2/3] Checking local Backend return redirect & JSON verification (${backendBase})...`);
const mockReturnParams = {
  vnp_TmnCode: tmnCode,
  vnp_TxnRef: txnRef,
  vnp_Amount: String(49000 * 100),
  vnp_ResponseCode: '00',
  vnp_TransactionStatus: '00',
  vnp_TransactionNo: '14999999',
  vnp_BankCode: 'NCB',
  vnp_PayDate: formatVnpayDate(new Date()),
};
const signedReturnUrl = buildSignedUrl(`${backendBase}/api/v1/payments/vnpay/return`, mockReturnParams, hashSecret);

let backendReachable = false;
try {
  const htmlRes = await fetch(signedReturnUrl, {
    redirect: 'manual',
    headers: { Accept: 'text/html,application/xhtml+xml' },
  });
  backendReachable = true;
  const location = htmlRes.headers.get('location') ?? '';
  const expectedPrefix = new URL('/payment/result', frontendUrl).toString();

  if (htmlRes.status === 302 && location.startsWith(expectedPrefix)) {
    console.log(`  PASS: Browser Return redirected 302 -> ${expectedPrefix}?...`);
  } else {
    failed = true;
    console.error(`  FAIL: Expected 302 to ${expectedPrefix}, got HTTP ${htmlRes.status} (Location: ${location})`);
  }

  const jsonRes = await fetch(`${signedReturnUrl}&format=json`, {
    headers: { Accept: 'application/json' },
  });
  const jsonBody = await jsonRes.json();
  if (jsonRes.ok && jsonBody?.success === true && jsonBody?.data?.verified === true) {
    console.log('  PASS: Return JSON verification returned verified=true.');
  } else {
    failed = true;
    console.error(`  FAIL: Return JSON verification unexpected response: ${JSON.stringify(jsonBody)}`);
  }
} catch {
  console.log(`  SKIP: Local Backend not running at ${backendBase} (start with "npm run dev" to verify local endpoints).`);
}

if (backendReachable) {
  console.log('\n[3/3] Checking local Backend IPN signature & order guards...');
  const signedIpnUrl = buildSignedUrl(`${backendBase}/api/v1/payments/vnpay/ipn`, mockReturnParams, hashSecret);

  const badUrl = new URL(signedIpnUrl);
  badUrl.searchParams.set('vnp_SecureHash', '0'.repeat(128));
  const badIpn = await (await fetch(badUrl)).json();
  if (badIpn?.RspCode === '97') {
    console.log('  PASS: Tampered IPN rejected with RspCode=97.');
  } else {
    failed = true;
    console.error(`  FAIL: Expected RspCode=97 for tampered IPN, got ${JSON.stringify(badIpn)}`);
  }

  const unknownOrderIpn = await (await fetch(signedIpnUrl)).json();
  if (unknownOrderIpn?.RspCode === '01') {
    console.log('  PASS: Signed IPN for unknown order returned RspCode=01 (signature accepted).');
  } else {
    failed = true;
    console.error(`  FAIL: Expected RspCode=01 for unknown order, got ${JSON.stringify(unknownOrderIpn)}`);
  }
} else {
  console.log('\n[3/3] SKIP: Local Backend IPN check skipped because BE is not running.');
}

console.log('\nDone.');
if (failed) {
  process.exit(1);
}
