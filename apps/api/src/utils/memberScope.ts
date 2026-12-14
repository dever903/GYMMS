import { Request } from 'express';
import { prisma } from '../lib/prisma';
import { AppError } from './errors';

/**
 * When the authenticated user has role === 'MEMBER', resolves their own Member.id
 * within the current tenant so they cannot access other members' records (IDOR prevention).
 * Returns null for staff/admin roles.
 */
export async function getMemberScopeId(req: Request): Promise<string | null> {
  if (!req.user || req.user.role !== 'MEMBER') {
    return null;
  }

  const gymId = req.tenantGymId;
  if (!gymId) {
    throw new AppError(403, 'TENANT_REQUIRED', 'Tenant context is required');
  }

  const member = await prisma.member.findFirst({
    where: {
      gymId,
      OR: [{ userId: req.user.sub }, { email: req.user.email }],
    },
    select: { id: true },
  });

  if (!member) {
    throw new AppError(403, 'MEMBER_PROFILE_NOT_FOUND', 'No member profile linked to this account');
  }

  return member.id;
}
