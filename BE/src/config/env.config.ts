import { existsSync, readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { parseEnv } from 'node:util';
import { Global, Injectable, Module } from '@nestjs/common';

export type DbMode = 'mysql' | 'memory';

export interface ValidatedEnv {
  aiChat: {
    enabled: boolean;
    streaming: boolean;
    historyLimit: number;
    maxInput: number;
    maxOutputTokens: number;
    timeoutMs: number;
    rateLimit: number;
    rateWindowMs: number;
  };
  smtp: {
    enabled: boolean;
    host: string;
    port: number;
    secure: boolean;
    user: string;
    pass: string;
    fromName: string;
    fromEmail: string;
  };
  otp?: { secret: string; expires: number; cooldown: number; maxAttempts: number; maxSends: number };
  port: number;
  nodeEnv: string;
  frontendUrl: string;
  databaseUrl: string;
  dbMode: DbMode;
  devFallbackMemory: boolean;
  jwtSecret: string;
  jwtExpiresInSeconds: number;
  googleClientId: string;
  geminiApiKey: string;
  geminiModel: string;
  youtubeApiKey: string;
  youtube: {
    enabled: boolean;
    apiKey: string;
    regionCode: string;
    relevanceLanguage: string;
    maxResults: number;
    timeoutMs: number;
  };
  vnpayTmnCode: string;
  vnpayHashSecret: string;
  vnpayUrl: string;
  vnpayReturnUrl: string;
  cloudinaryCloudName: string;
  cloudinaryApiKey: string;
  cloudinaryApiSecret: string;
  resendApiKey: string;
  resendFromEmail: string;
}

const testJwtSecret = randomBytes(32).toString('hex');
const DEFAULT_VNPAY_URL = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
const DEFAULT_VNPAY_RETURN_URL =
  'http://localhost:3001/api/v1/payments/vnpay/return';

function loadRootEnvironment(): NodeJS.ProcessEnv {
  if (process.env.NODE_ENV === 'test') return process.env;
  const rootFile = new URL('../../../.env', import.meta.url);
  const fileEnv = existsSync(rootFile) ? parseEnv(readFileSync(rootFile, 'utf8')) : {};
  return { ...fileEnv, ...process.env };
}

function optionalHttpUrl(raw: string): string {
  try {
    return raw && validateHttpUrl(raw, 'integration URL');
  } catch {
    return '';
  }
}

function boundedSetting(raw: string | undefined, fallback: number, min: number, max: number) {
  try {
    const value = parsePositiveInt(raw, fallback, 'integration setting', max);
    return value >= min ? value : undefined;
  } catch {
    return undefined;
  }
}

function booleanSetting(raw: string | undefined, field: string): boolean {
  const value = raw?.trim() || 'true';
  if (value !== 'true' && value !== 'false') throw new Error(`Invalid ${field}: expected true or false`);
  return value === 'true';
}

function parsePositiveInt(
  raw: string | undefined,
  defaultValue: number,
  fieldName: string,
  max?: number,
): number {
  if (raw === undefined || raw.trim() === '') {
    return defaultValue;
  }
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(
      `Invalid ${fieldName}: expected positive integer`,
    );
  }
  const num = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(num) || num < 1 || (max !== undefined && num > max)) {
    throw new Error(
      `Invalid ${fieldName}: must be between 1 and ${max ?? 'MAX_SAFE_INTEGER'}`,
    );
  }
  return num;
}

function validateHttpUrl(raw: string, fieldName: string): string {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`Invalid ${fieldName}: expected a valid URL`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(
      `Invalid ${fieldName}: must use http or https protocol`,
    );
  }
  return raw;
}

function validateMysqlUrl(raw: string): string {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('Invalid DATABASE_URL: expected a valid MySQL URL');
  }
  if (parsed.protocol !== 'mysql:' || !parsed.hostname || parsed.pathname.length < 2 || parsed.port === '0') {
    throw new Error(
      `Invalid DATABASE_URL: expected mysql:// with a host, valid port and database name`,
    );
  }
  return raw;
}

export function loadAndValidateEnv(rawEnv?: NodeJS.ProcessEnv): ValidatedEnv {
  return validateEnv(rawEnv ?? loadRootEnvironment());
}

function validateEnv(env: NodeJS.ProcessEnv, isolatedFixture = false): ValidatedEnv {
  const nodeEnv = (env.NODE_ENV ?? 'development').trim();
  if (
    nodeEnv !== 'development' &&
    nodeEnv !== 'production' &&
    nodeEnv !== 'test'
  ) {
    throw new Error(
      `Invalid NODE_ENV: expected development | production | test`,
    );
  }

  const port = parsePositiveInt(env.PORT, 3001, 'PORT', 65535);
  const frontendUrl = validateHttpUrl(
    (env.FRONTEND_URL ?? 'http://localhost:3000').trim(),
    'FRONTEND_URL',
  );
  const rawDbMode = (env.DB_MODE ?? (nodeEnv === 'test' ? 'memory' : 'mysql')).trim();
  if (rawDbMode !== 'auto' && rawDbMode !== 'mysql' && rawDbMode !== 'memory') {
    throw new Error(
      `Invalid DB_MODE: expected auto | mysql | memory`,
    );
  }
  const dbMode: DbMode = rawDbMode === 'memory' ? 'memory' : 'mysql';
  if (nodeEnv !== 'test' && dbMode === 'memory' && !isolatedFixture) throw new Error('DB_MODE=memory is only supported in tests');

  const aiOnly = process.argv.includes('--ai-only');
  const jwtSecret = env.JWT_SECRET?.trim() || (nodeEnv === 'test' || isolatedFixture ? testJwtSecret : '');
  const minimumJwtLength = nodeEnv === 'production' ? 32 : 8;
  if (!aiOnly && (jwtSecret.length < minimumJwtLength ||
      (nodeEnv === 'production' && /^(dmptify-dev-jwt-secret|replace[-_]|change[-_]|example[-_])/i.test(jwtSecret)))) {
    throw new Error(`Invalid JWT_SECRET: configure a custom secret of at least ${minimumJwtLength} characters`);
  }

  const databaseUrl = !aiOnly && (dbMode === 'mysql' || env.DATABASE_URL)
    ? validateMysqlUrl(env.DATABASE_URL?.trim() || '')
    : '';

  const jwtExpiresInSeconds = parsePositiveInt(
    env.JWT_EXPIRES_IN_SECONDS,
    86400,
    'JWT_EXPIRES_IN_SECONDS',
  );

  const vnpayUrl = optionalHttpUrl(
    env.VNPAY_URL?.trim() || (nodeEnv === 'production' ? '' : DEFAULT_VNPAY_URL),
  );
  const vnpayReturnUrl = optionalHttpUrl(
    env.VNPAY_RETURN_URL?.trim() || (nodeEnv === 'production' ? '' : DEFAULT_VNPAY_RETURN_URL),
  );
  const smtpPort = boundedSetting(env.SMTP_PORT, 587, 1, 65535);
  const smtpSecure = env.SMTP_SECURE?.trim() || 'false';
  const smtpUser = env.SMTP_USER?.trim() || '';
  const smtpPass = env.SMTP_PASS || '';
  const smtp = {
    enabled: Boolean(smtpUser && smtpPass && smtpPort && ['true', 'false'].includes(smtpSecure)),
    host: env.SMTP_HOST?.trim() || 'smtp.gmail.com',
    port: smtpPort ?? 587,
    secure: smtpSecure === 'true',
    user: smtpUser,
    pass: smtpPass,
    fromName: env.SMTP_FROM_NAME?.trim() || 'DMPTiFy',
    fromEmail: env.SMTP_FROM_EMAIL?.trim() || smtpUser,
  };
  const otpSecret = env.OTP_SECRET || '';
  const expires = boundedSetting(env.OTP_EXPIRES_SECONDS, 300, 60, 900);
  const cooldown = boundedSetting(env.OTP_RESEND_COOLDOWN_SECONDS, 60, 60, 900);
  const maxAttempts = boundedSetting(env.OTP_MAX_ATTEMPTS, 5, 1, 10);
  const maxSends = boundedSetting(env.OTP_MAX_SENDS_PER_HOUR, 5, 1, 10);
  const otp = expires && cooldown && maxAttempts && maxSends && otpSecret.length >= 32
    ? { secret: otpSecret, expires, cooldown, maxAttempts, maxSends }
    : undefined;

  return {
    aiChat: {
      enabled: booleanSetting(env.GEMINI_ENABLED, 'GEMINI_ENABLED') &&
        booleanSetting(env.AI_CHAT_ENABLED, 'AI_CHAT_ENABLED'),
      streaming: booleanSetting(env.AI_CHAT_STREAMING, 'AI_CHAT_STREAMING'),
      historyLimit: parsePositiveInt(env.AI_CHAT_HISTORY_LIMIT, 20, 'AI_CHAT_HISTORY_LIMIT', 40),
      maxInput: parsePositiveInt(env.AI_CHAT_MAX_INPUT_LENGTH, 4000, 'AI_CHAT_MAX_INPUT_LENGTH', 4000),
      maxOutputTokens: parsePositiveInt(env.AI_CHAT_MAX_OUTPUT_TOKENS, 2048, 'AI_CHAT_MAX_OUTPUT_TOKENS', 4096),
      timeoutMs: parsePositiveInt(env.AI_CHAT_TIMEOUT_MS, 30000, 'AI_CHAT_TIMEOUT_MS', 120000),
      rateLimit: parsePositiveInt(env.AI_CHAT_RATE_LIMIT, 20, 'AI_CHAT_RATE_LIMIT', 120),
      rateWindowMs: parsePositiveInt(env.AI_CHAT_RATE_WINDOW_SECONDS, 60, 'AI_CHAT_RATE_WINDOW_SECONDS', 600) * 1000,
    },
    smtp,
    otp,
    port,
    nodeEnv,
    frontendUrl,
    databaseUrl,
    dbMode,
    devFallbackMemory: nodeEnv === 'development' && env.DEV_FALLBACK_MEMORY?.trim() === 'true',
    jwtSecret,
    jwtExpiresInSeconds,
    googleClientId: (env.GOOGLE_CLIENT_ID ?? '').trim(),
    geminiApiKey: (env.GEMINI_API_KEY ?? '').trim(),
    geminiModel: (env.GEMINI_MODEL ?? '').trim(),
    youtubeApiKey: (env.YOUTUBE_API_KEY ?? '').trim(),
    youtube: {
      enabled: booleanSetting(env.YOUTUBE_ENABLED, 'YOUTUBE_ENABLED'),
      apiKey: (env.YOUTUBE_API_KEY ?? '').trim(),
      regionCode: /^[A-Z]{2}$/.test((env.YOUTUBE_REGION_CODE ?? '').trim().toUpperCase())
        ? (env.YOUTUBE_REGION_CODE ?? '').trim().toUpperCase()
        : 'VN',
      relevanceLanguage: /^[a-z]{2}(?:-[A-Za-z]{2,4})?$/.test((env.YOUTUBE_RELEVANCE_LANGUAGE ?? '').trim())
        ? (env.YOUTUBE_RELEVANCE_LANGUAGE ?? '').trim()
        : 'vi',
      maxResults: parsePositiveInt(env.YOUTUBE_MAX_RESULTS, 20, 'YOUTUBE_MAX_RESULTS', 50),
      timeoutMs: parsePositiveInt(env.YOUTUBE_TIMEOUT_MS, 8000, 'YOUTUBE_TIMEOUT_MS', 30000),
    },
    vnpayTmnCode: (env.VNPAY_TMN_CODE ?? '').trim(),
    vnpayHashSecret: (env.VNPAY_HASH_SECRET ?? '').trim(),
    vnpayUrl,
    vnpayReturnUrl,
    cloudinaryCloudName: (env.CLOUDINARY_CLOUD_NAME ?? '').trim(),
    cloudinaryApiKey: (env.CLOUDINARY_API_KEY ?? '').trim(),
    cloudinaryApiSecret: (env.CLOUDINARY_API_SECRET ?? '').trim(),
    resendApiKey: (env.RESEND_API_KEY ?? '').trim(),
    resendFromEmail:
      (env.RESEND_FROM_EMAIL ?? 'DMPTiFy <onboarding@resend.dev>').trim() ||
      'DMPTiFy <onboarding@resend.dev>',
  };
}

@Injectable()
export class AppConfigService {
  private readonly env: ValidatedEnv;

  constructor() {
    this.env = loadAndValidateEnv();
  }

  static fromRawEnv(rawEnv: NodeJS.ProcessEnv): AppConfigService {
    const instance = Object.create(AppConfigService.prototype) as AppConfigService;
    Object.assign(instance, { env: validateEnv(rawEnv, process.env.NODE_ENV === 'test' && rawEnv.NODE_ENV !== 'production') });
    return instance;
  }

  get smtp(): ValidatedEnv['smtp'] {
    return this.env.smtp;
  }

  get otp(): NonNullable<ValidatedEnv['otp']> | undefined {
    return this.env.otp;
  }

  get port(): number {
    return this.env.port;
  }

  get nodeEnv(): string {
    return this.env.nodeEnv;
  }

  get frontendUrl(): string {
    return this.env.frontendUrl;
  }

  get databaseUrl(): string {
    return this.env.databaseUrl;
  }

  get dbMode(): DbMode {
    return this.env.dbMode;
  }

  get devFallbackMemory(): boolean {
    return this.env.devFallbackMemory;
  }

  get jwtSecret(): string {
    return this.env.jwtSecret;
  }

  get jwtExpiresInSeconds(): number {
    return this.env.jwtExpiresInSeconds;
  }

  get googleClientId(): string {
    return this.env.googleClientId;
  }

  get geminiApiKey(): string {
    return this.env.geminiApiKey;
  }

  get aiChat(): ValidatedEnv['aiChat'] {
    return this.env.aiChat;
  }

  get geminiModel(): string {
    return this.env.geminiModel;
  }

  get youtubeApiKey(): string {
    return this.env.youtubeApiKey;
  }

  get youtube(): ValidatedEnv['youtube'] {
    return this.env.youtube;
  }

  get vnpayTmnCode(): string {
    return this.env.vnpayTmnCode;
  }

  get vnpayHashSecret(): string {
    return this.env.vnpayHashSecret;
  }

  get vnpayUrl(): string {
    return this.env.vnpayUrl;
  }

  get vnpayReturnUrl(): string {
    return this.env.vnpayReturnUrl;
  }

  get cloudinaryCloudName(): string {
    return this.env.cloudinaryCloudName;
  }

  get cloudinaryApiKey(): string {
    return this.env.cloudinaryApiKey;
  }

  get cloudinaryApiSecret(): string {
    return this.env.cloudinaryApiSecret;
  }

  get resendApiKey(): string {
    return this.env.resendApiKey;
  }

  get resendFromEmail(): string {
    return this.env.resendFromEmail;
  }
}

@Global()
@Module({
  providers: [AppConfigService],
  exports: [AppConfigService],
})
export class AppConfigModule {}
