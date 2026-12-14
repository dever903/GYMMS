import { MemberStatus } from '@prisma/client';
import { getIstDayBounds } from './ist-date';

export interface MemberStatusInput {
  currentStatus: MemberStatus;
  isManualOverride: boolean;
  memberships: Array<{
    status: string;
    endDate: Date;
  }>;
}

/**
 * Computes automatic Active/Inactive status from memberships in Asia/Kolkata (IST)
 * unless `isManualOverride` is true.
 */
export function computeAutoMemberStatus(
  input: MemberStatusInput,
  now: Date = new Date()
): MemberStatus {
  if (input.currentStatus === 'ARCHIVED') {
    return 'ARCHIVED';
  }
  if (input.isManualOverride) {
    return input.currentStatus;
  }

  const todayStart = getIstDayBounds(now).start;
  const hasActiveMembership = input.memberships.some(
    (ms) => ms.status === 'ACTIVE' && ms.endDate.getTime() >= todayStart.getTime()
  );
  if (hasActiveMembership) {
    return 'ACTIVE';
  }

  const hasFrozen = input.memberships.some((ms) => ms.status === 'FROZEN');
  if (hasFrozen) {
    return 'FROZEN';
  }

  return 'INACTIVE';
}
