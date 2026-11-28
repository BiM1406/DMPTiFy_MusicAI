import type { AuthenticatedUser, UserRecord } from '../../common/types/domain.types.js';

export function isActiveVip(
  record: Pick<UserRecord, 'planTier' | 'vipExpiresAt'>,
  now: Date = new Date(),
): boolean {
  if (record.planTier !== 'VIP') {
    return false;
  }
  if (!record.vipExpiresAt) {
    return true;
  }
  return record.vipExpiresAt.getTime() > now.getTime();
}

export function toAuthenticatedUser(record: UserRecord): AuthenticatedUser {
  const effectiveTier = isActiveVip(record) ? 'VIP' : 'FREE';
  return {
    id: record.id,
    email: record.email,
    fullName: record.fullName,
    role: record.role,
    planTier: effectiveTier,
    vipExpiresAt: record.vipExpiresAt ? record.vipExpiresAt.toISOString() : null,
    avatarUrl: record.avatarUrl,
  };
}
