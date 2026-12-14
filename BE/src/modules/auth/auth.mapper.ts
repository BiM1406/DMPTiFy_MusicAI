import type { AuthenticatedUser, UserRecord } from '../../common/types/domain.types.js';

export function toAuthenticatedUser(record: UserRecord): AuthenticatedUser {
  return {
    id: record.id,
    email: record.email,
    fullName: record.fullName,
    role: record.role,
    planTier: record.planTier === 'VIP' && record.vipExpiresAt && record.vipExpiresAt.getTime() > Date.now() ? 'VIP' : 'FREE',
    vipExpiresAt: record.vipExpiresAt ? record.vipExpiresAt.toISOString() : null,
    avatarUrl: record.avatarUrl,
  };
}
