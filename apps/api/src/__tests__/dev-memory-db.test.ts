import { describe, expect, it } from 'vitest';
import { createDevMemoryDb } from '../lib/dev-memory-db';
import { verifyPassword } from '../utils/password';

describe('dev-memory-db fallback', () => {
  it('pre-seeds pk@gmail.com (SUPER_ADMIN) and IronPulse Fitness demo data', async () => {
    const db = createDevMemoryDb();

    const pk = await db.user.findUnique({ where: { email: 'pk@gmail.com' } });
    expect(pk).not.toBeNull();
    expect(pk!.role).toBe('SUPER_ADMIN');
    expect(pk!.isEmailVerified).toBe(true);
    expect(await verifyPassword('pk123', pk!.passwordHash)).toBe(true);

    const owner = await db.user.findUnique({
      where: { email: 'owner@ironpulse.local' },
      include: { gym: true, branch: true },
    });
    expect(owner).not.toBeNull();
    expect(owner!.role).toBe('GYM_OWNER');
    expect(owner!.gym?.slug).toBe('ironpulse-fitness');
    expect(await verifyPassword('Demo@1234', owner!.passwordHash)).toBe(true);

    const members = await db.member.findMany({
      where: { gymId: owner!.gymId, status: { not: 'ARCHIVED' } },
      orderBy: { joinedAt: 'desc' },
      include: { memberships: { include: { plan: true } } },
    });
    expect(members.length).toBeGreaterThanOrEqual(5);
    expect(members[0].memberships[0].plan).toBeDefined();

    const agg = await db.payment.aggregate({
      where: { gymId: owner!.gymId, status: 'COMPLETED' },
      _sum: { amount: true },
    });
    expect(agg._sum.amount).toBeGreaterThan(0);
  });

  it('supports $transaction and increment updates', async () => {
    const db = createDevMemoryDb();
    const res = await db.$transaction(async (tx: any) => {
      const m = await tx.memberMembership.findFirst({ where: { status: 'ACTIVE' } });
      return tx.memberMembership.update({
        where: { id: m.id },
        data: { sessionsUsed: { increment: 1 } },
      });
    });
    expect(res.sessionsUsed).toBe(1);
  });
});
