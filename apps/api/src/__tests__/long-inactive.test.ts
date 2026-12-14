import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Server } from 'node:http';

const devDb = vi.hoisted(() => ({ instance: null as any }));
vi.mock('../lib/prisma', async () => {
  const { createDevMemoryDb: createDb } = await import('../lib/dev-memory-db');
  if (!devDb.instance) devDb.instance = createDb();
  return { prisma: devDb.instance };
});

import app from '../app';
import { prisma } from '../lib/prisma';
import {
  classifyMember,
  isLongInactive,
  LONG_INACTIVE_DAYS,
  type ClassifiableMember,
} from '../utils/member-classification';

function makeMember(overrides: Partial<ClassifiableMember> = {}): ClassifiableMember {
  return {
    id: 'm_test',
    status: 'EXPIRED',
    memberships: [
      {
        id: 'ms_test',
        planId: 'p_1',
        status: 'EXPIRED',
        startDate: new Date('2026-10-01T06:30:00.000Z'),
        endDate: new Date('2026-11-24T06:30:00.000Z'), // 20 days before 2026-12-14
        plan: { id: 'p_1', name: 'Monthly', price: 1500, durationDays: 30, planType: 'MONTHLY' },
      },
    ],
    invoices: [],
    payments: [],
    ...overrides,
  };
}

describe('Part A: isLongInactive unit tests (20-day IST calendar rule)', () => {
  const now = new Date('2026-12-14T06:00:00.000Z'); // 14 Dec 2026 11:30 IST

  it('uses LONG_INACTIVE_DAYS = 20 and separates day 19 (false) from day 20 and 21 (true)', () => {
    expect(LONG_INACTIVE_DAYS).toBe(20);

    const day19 = makeMember({
      memberships: [
        {
          id: 'ms_19',
          planId: 'p_1',
          status: 'EXPIRED',
          startDate: new Date('2026-10-25T06:30:00.000Z'),
          endDate: new Date('2026-11-25T06:30:00.000Z'), // 19 days before Dec 14
        },
      ],
    });
    const day20 = makeMember(); // 2026-11-24 -> 20 days before Dec 14
    const day21 = makeMember({
      memberships: [
        {
          id: 'ms_21',
          planId: 'p_1',
          status: 'EXPIRED',
          startDate: new Date('2026-10-23T06:30:00.000Z'),
          endDate: new Date('2026-11-23T06:30:00.000Z'), // 21 days before Dec 14
        },
      ],
    });

    expect(isLongInactive(day19, now, 'Asia/Kolkata')).toBe(false);
    expect(isLongInactive(day20, now, 'Asia/Kolkata')).toBe(true);
    expect(isLongInactive(day21, now, 'Asia/Kolkata')).toBe(true);
  });

  it('respects exact-midnight IST boundaries (18:29:59Z vs 18:30:00Z)', () => {
    // Expiry on 2026-11-24 IST:
    // 2026-12-13T18:29:59.999Z is 2026-12-13 23:59:59.999 IST (day 19 -> false)
    // 2026-12-13T18:30:00.000Z is 2026-12-14 00:00:00.000 IST (day 20 -> true)
    const member = makeMember();
    expect(isLongInactive(member, new Date('2026-12-13T18:29:59.999Z'), 'Asia/Kolkata')).toBe(false);
    expect(isLongInactive(member, new Date('2026-12-13T18:30:00.000Z'), 'Asia/Kolkata')).toBe(true);
  });

  it('returns false when paid or partially paid after expiry, frozen, lifetime, or no expiry', () => {
    const paidAfter = makeMember({
      payments: [{ paidAt: new Date('2026-12-01T10:00:00.000Z'), status: 'COMPLETED', amount: 1500 }],
    });
    const partialAfter = makeMember({
      invoices: [
        {
          dueAmount: 500,
          paidAmount: 500,
          payments: [{ paidAt: new Date('2026-12-05T10:00:00.000Z'), status: 'COMPLETED', amount: 500 }],
        },
      ],
    });
    const frozen = makeMember({ status: 'FROZEN' });
    const lifetime = makeMember({
      memberships: [
        {
          id: 'ms_life',
          planId: 'p_life',
          status: 'EXPIRED',
          startDate: new Date('2020-01-01T00:00:00.000Z'),
          endDate: new Date('2026-11-01T00:00:00.000Z'),
          plan: { id: 'p_life', name: 'Lifetime', planType: 'LIFETIME' },
        },
      ],
    });
    const noExpiry = makeMember({ memberships: [] });

    expect(isLongInactive(paidAfter, now)).toBe(false);
    expect(isLongInactive(partialAfter, now)).toBe(false);
    expect(isLongInactive(frozen, now)).toBe(false);
    expect(isLongInactive(lifetime, now)).toBe(false);
    expect(isLongInactive(noExpiry, now)).toBe(false);
  });

  it('excludes long-inactive due from classifyMember.pendingDue while preserving inactiveDueAmount', () => {
    const member = makeMember({
      invoices: [{ dueAmount: 1200, paidAmount: 0 }],
    });
    const c = classifyMember(member, { now });
    expect(c.isLongInactive).toBe(true);
    expect(c.pendingDue).toBe(0);
    expect(c.inactiveDueAmount).toBe(1200);
  });
});

describe('Part A: API Pending Due exclusion & Expired tab integration', () => {
  let server: Server;
  let baseUrl = '';
  let ownerToken = '';
  let gymId = '';
  let branchId = '';
  let createdMemberId = '';

  beforeAll(async () => {
    server = app.listen(0);
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Failed to start test server');
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'rahul@gmail.com', password: 'rahul123' }),
    });
    const loginJson = (await loginRes.json()) as { data: { accessToken: string; user: { gymId: string; branchId: string } } };
    ownerToken = loginJson.data.accessToken;
    gymId = loginJson.data.user.gymId;
    branchId = loginJson.data.user.branchId;
  });

  afterAll(async () => {
    if (createdMemberId) {
      await prisma.invoice.deleteMany({ where: { memberId: createdMemberId } });
      await prisma.memberMembership.deleteMany({ where: { memberId: createdMemberId } });
      await prisma.member.deleteMany({ where: { id: createdMemberId } });
    }
    server?.close();
  });

  it('excludes 20+ day inactive member due from dashboard and expired totals, then reactivates on payment', async () => {
    const beforeMoneyRes = await fetch(`${baseUrl}/api/dashboard/money`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const beforeMoney = (await beforeMoneyRes.json()) as { data: { kpis: { pendingDues: { amount: number } } } };
    const baselineDue = beforeMoney.data.kpis.pendingDues.amount;

    // Seed a 25-day expired member with a ₹1,800 unpaid invoice directly
    const oldEnd = new Date(Date.now() - 25 * 24 * 60 * 60 * 1000);
    const oldStart = new Date(Date.now() - 55 * 24 * 60 * 60 * 1000);
    const member = await prisma.member.create({
      data: {
        gymId,
        branchId,
        memberCode: 'GYM-9920',
        qrToken: 'qr-long-inactive-test',
        fullName: 'Long Inactive Test',
        phone: '9899001122',
        status: 'EXPIRED',
        joinedAt: oldStart,
      },
    });
    createdMemberId = member.id;

    const ms = await prisma.memberMembership.create({
      data: {
        gymId,
        branchId,
        memberId: member.id,
        planId: 'dev_plan_monthly',
        status: 'EXPIRED',
        startDate: oldStart,
        endDate: oldEnd,
        priceAtPurchase: 1800,
      },
    });

    const inv = await prisma.invoice.create({
      data: {
        gymId,
        branchId,
        memberId: member.id,
        membershipId: ms.id,
        invoiceNumber: 'INV-LONG-20',
        subtotal: 1800,
        discount: 0,
        gstRate: 0,
        gstAmount: 0,
        totalAmount: 1800,
        paidAmount: 0,
        dueAmount: 1800,
        status: 'ISSUED',
        issuedAt: oldStart,
        dueDate: oldStart,
      },
    });

    // Dashboard pending dues total must NOT include ₹1,800
    const afterMoneyRes = await fetch(`${baseUrl}/api/dashboard/money`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const afterMoney = (await afterMoneyRes.json()) as { data: { kpis: { pendingDues: { amount: number } } } };
    expect(afterMoney.data.kpis.pendingDues.amount).toBe(baselineDue);

    // Expired tab lists the member as isLongInactive=true with pendingDue=0 and inactiveDueAmount=1800
    const expRes = await fetch(`${baseUrl}/api/members/expired-priority`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const expJson = (await expRes.json()) as { data: { members: any[]; totalPendingDue: number } };
    const row = expJson.data.members.find((m) => m.id === member.id);
    expect(row).toBeDefined();
    expect(row.isLongInactive).toBe(true);
    expect(row.pendingDue).toBe(0);
    expect(row.inactiveDueAmount).toBe(1800);

    // Member profile preserves isLongInactive + inactiveDueAmount
    const profRes = await fetch(`${baseUrl}/api/members/${member.id}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const profJson = (await profRes.json()) as { data: { member: { isLongInactive: boolean; inactiveDueAmount: number } } };
    expect(profJson.data.member.isLongInactive).toBe(true);
    expect(profJson.data.member.inactiveDueAmount).toBe(1800);

    // Clear old due + renew -> returns to Active/Running & clears isLongInactive
    const clearDueRes = await fetch(`${baseUrl}/api/billing/invoices/${inv.id}/payments`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: 1800, method: 'UPI' }),
    });
    expect(clearDueRes.status).toBe(201);

    const plansRes = await fetch(`${baseUrl}/api/plans`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const plansJson = (await plansRes.json()) as {
      data: { plans: Array<{ id: string; price: number; gstRate?: number }> };
    };
    const monthlyPlan = plansJson.data.plans.find((p) => p.id === 'dev_plan_monthly') ?? plansJson.data.plans[0];
    const fullTotal = Math.ceil(Number(monthlyPlan.price) * (1 + Number(monthlyPlan.gstRate ?? 0) / 100));

    const reactRes = await fetch(`${baseUrl}/api/members/${member.id}/renew`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planId: monthlyPlan.id,
        paidAmount: fullTotal,
        method: 'UPI',
      }),
    });
    expect(reactRes.status).toBe(201);

    const runRes = await fetch(`${baseUrl}/api/members/running`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const runJson = (await runRes.json()) as { data: { members: any[] } };
    expect(runJson.data.members.some((m) => m.id === member.id)).toBe(true);
  });
});
