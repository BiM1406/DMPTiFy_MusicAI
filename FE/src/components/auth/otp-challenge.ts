import type { OtpChallenge } from '../../lib/api-client';

type StoredChallenge = OtpChallenge & { offset: number };
const cache = new Map<string, string | null>();
const eventName = 'dmptify-challenge';

export function parseChallenge(raw: string | null | undefined): StoredChallenge | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<StoredChallenge> | null;
    if (!value || typeof value.challengeId !== 'string' || !value.challengeId.trim() ||
        typeof value.emailMasked !== 'string' || !/^\S+\*{3}@\S+$/.test(value.emailMasked) ||
        typeof value.expiresAt !== 'number' || !Number.isFinite(value.expiresAt) ||
        typeof value.serverTime !== 'number' || !Number.isFinite(value.serverTime) ||
        typeof value.resendAt !== 'number' || !Number.isFinite(value.resendAt) ||
        typeof value.offset !== 'number' || !Number.isFinite(value.offset) ||
        typeof value.deliveryFailed !== 'boolean') return null;
    return {
      challengeId: value.challengeId, emailMasked: value.emailMasked,
      expiresAt: value.expiresAt, serverTime: value.serverTime, resendAt: value.resendAt,
      deliveryFailed: value.deliveryFailed, offset: value.offset,
    };
  } catch { return null; }
}

export function watchChallenge(change: () => void) {
  window.addEventListener(eventName, change);
  return () => window.removeEventListener(eventName, change);
}

export function readChallenge(key: string) {
  if (cache.has(key)) return cache.get(key) ?? null;
  try { return sessionStorage.getItem(key); }
  catch { return null; }
}

export function saveChallenge(key: string, challenge?: OtpChallenge) {
  const stored = challenge ? parseChallenge(JSON.stringify({
    ...challenge, offset: challenge.serverTime - Date.now(),
  })) : null;
  if (challenge && !stored) return false;
  const raw = stored ? JSON.stringify(stored) : null;
  try {
    if (raw) sessionStorage.setItem(key, raw);
    else sessionStorage.removeItem(key);
    cache.delete(key);
  } catch {
    cache.set(key, raw);
  }
  window.dispatchEvent(new Event(eventName));
  return true;
}

export function otpTiming(challenge: StoredChallenge, now: number) {
  const serverNow = Math.max(challenge.serverTime, now + challenge.offset);
  return {
    wait: Math.max(0, Math.ceil((challenge.resendAt - serverNow) / 1000)),
    expires: Math.max(0, Math.ceil((challenge.expiresAt - serverNow) / 1000)),
  };
}

export function formatCountdown(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map(part => String(part).padStart(2, '0')).join(':');
}
