import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createDevMemoryDb } from '../lib/dev-memory-db';
import { signAccessToken } from '../utils/jwt';

const devDb = vi.hoisted(() => ({ instance: null as any }));

vi.mock('../lib/prisma', async () => {
  const { createDevMemoryDb: createDb } = await import('../lib/dev-memory-db');
  devDb.instance = createDb();
  return { prisma: devDb.instance };
});

import app from '../app';

let server: http.Server;
let baseUrl: string;

const ownerToken = signAccessToken({
  sub: 'dev_user_rahul_owner',
  gymId: 'dev_gym_ironpulse',
  branchId: 'dev_branch_main',
  role: 'GYM_OWNER',
  email: 'rahul@gmail.com',
});

const trainerToken = signAccessToken({
  sub: 'dev_user_trainer',
  gymId: 'dev_gym_ironpulse',
  branchId: 'dev_branch_main',
  role: 'TRAINER',
  email: 'trainer@ironpulse.local',
});

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('Luxury GYM OS SaaS Suite (42+ Members, Money/Members Tabs, Drilldown, Spend, Staff, Activity, Recycle Bin)', () => {
  it('seeds 42+ members in dev-memory-db', async () => {
    const db = createDevMemoryDb();
    const count = await db.member.count({ where: { gymId: 'dev_gym_ironpulse' } });
    expect(count).toBeGreaterThanOrEqual(42);
  });

  it('GET /api/dashboard/money & /members-tab & /drilldown/:metric return complete analytics and respect TRAINER redaction', async () => {
    const moneyRes = await fetch(`${baseUrl}/api/dashboard/money?preset=30d&compare=true`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(moneyRes.status).toBe(200);
    const moneyJson = (await moneyRes.json()) as { data: any };
    expect(moneyJson.data.kpis.collection.amount).toBeTypeOf('number');
    expect(moneyJson.data.charts.duesAgeing.length).toBe(4);
    expect(moneyJson.data.charts.dailyHeatCalendar.length).toBe(30);
    expect(moneyJson.data.charts.monthlyReport.length).toBe(6);
    expect(moneyJson.data.charts.spendByCategory[0].category).toBeTypeOf('string');
    if (moneyJson.data.recentTransactions.length > 0) {
      expect(moneyJson.data.recentTransactions[0].memberName).toBeTypeOf('string');
    }

    const trainerMoneyRes = await fetch(`${baseUrl}/api/dashboard/money?preset=30d`, {
      headers: { Authorization: `Bearer ${trainerToken}` },
    });
    expect(trainerMoneyRes.status).toBe(200);
    const trainerMoneyJson = (await trainerMoneyRes.json()) as { data: any };
    expect(trainerMoneyJson.data.rbac.financialRedacted).toBe(true);
    expect(trainerMoneyJson.data.kpis.collection.amount).toBeNull();

    const membersTabRes = await fetch(`${baseUrl}/api/dashboard/members-tab?preset=30d`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(membersTabRes.status).toBe(200);
    const membersTabJson = (await membersTabRes.json()) as { data: any };
    expect(membersTabJson.data.kpis.totalMembers).toBeGreaterThanOrEqual(42);
    expect(membersTabJson.data.birthdays).toBeUndefined();
    expect(membersTabJson.data.charts.newVsExpiredByMonth).toBeUndefined();
    expect(membersTabJson.data.charts.memberGrowthTrend.length).toBe(6);
    expect(membersTabJson.data.charts.memberGrowthTrend[0].label).toBeTypeOf('string');
    expect(membersTabJson.data.charts.memberGrowthTrend[0].count).toBeTypeOf('number');
    expect(membersTabJson.data.renewalTabs.recentlyExpired.every((m: any) => typeof m.daysExpired === 'number' && m.daysExpired >= 0)).toBe(true);
    expect(membersTabJson.data.charts.trainerWiseCount.length).toBe(5);

    const drillRes = await fetch(`${baseUrl}/api/dashboard/drilldown/collection?preset=30d&page=1&limit=10`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(drillRes.status).toBe(200);
    const drillJson = (await drillRes.json()) as { data: any };
    expect(drillJson.data.metric).toBe('collection');
    expect(drillJson.data.insights.length).toBeGreaterThan(0);
    expect(Array.isArray(drillJson.data.rows)).toBe(true);
  });

  it('supports Spend categories, entries, soft-delete -> Recycle Bin -> Restore & Purge', async () => {
    const createRes = await fetch(`${baseUrl}/api/spend`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ categoryId: 'scat_1', amount: 12500, paymentMode: 'UPI', notes: 'Barbell collars' }),
    });
    expect(createRes.status).toBe(201);
    const createJson = (await createRes.json()) as { data: { entry: { id: string } } };

    const delRes = await fetch(`${baseUrl}/api/spend/${createJson.data.entry.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(delRes.status).toBe(200);
    const delJson = (await delRes.json()) as { data: { recycleItem: { id: string } } };

    const binRes = await fetch(`${baseUrl}/api/recycle-bin`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(binRes.status).toBe(200);
    const binJson = (await binRes.json()) as { data: { items: Array<{ id: string }> } };
    expect(binJson.data.items.some((i) => i.id === delJson.data.recycleItem.id)).toBe(true);

    const restoreRes = await fetch(`${baseUrl}/api/recycle-bin/${delJson.data.recycleItem.id}/restore`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(restoreRes.status).toBe(200);
  });

  it('supports Staff permissions, 8-digit Gym Security Code lifecycle, and Activity Log', async () => {
    const gen1 = await fetch(`${baseUrl}/api/staff/security-code/generate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(gen1.status).toBe(201);
    const gen1Json = (await gen1.json()) as { data: { code: string } };
    expect(gen1Json.data.code).toMatch(/^\d{8}$/);

    // Second generate without reset must return 409
    const gen2 = await fetch(`${baseUrl}/api/staff/security-code/generate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(gen2.status).toBe(409);

    // Staff verifies gym code on first device
    const verifyCodeRes = await fetch(`${baseUrl}/api/auth/verify-gym-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'manager@ironpulse.local',
        code: gen1Json.data.code,
        deviceId: 'device-test-1',
      }),
    });
    expect(verifyCodeRes.status).toBe(200);

    // Reset requires admin password
    const badReset = await fetch(`${baseUrl}/api/staff/security-code/reset`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminPassword: 'wrong' }),
    });
    expect(badReset.status).toBe(401);

    const okReset = await fetch(`${baseUrl}/api/staff/security-code/reset`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminPassword: 'rahul123' }),
    });
    expect(okReset.status).toBe(200);

    // Activity Log
    const actRes = await fetch(`${baseUrl}/api/activity-log`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(actRes.status).toBe(200);
    const actJson = (await actRes.json()) as { data: { logs: any[]; todaySummary: any } };
    expect(actJson.data.logs.length).toBeGreaterThan(0);
    expect(actJson.data.todaySummary.totalToday).toBeGreaterThan(0);
  });

  it('supports manual member status override and reset-auto', async () => {
    const overrideRes = await fetch(`${baseUrl}/api/members/dev_mem_arjun/status`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'INACTIVE', reason: 'Medical pause requested' }),
    });
    expect(overrideRes.status).toBe(200);
    const ovJson = (await overrideRes.json()) as { data: { member: { status: string; isManualOverride: boolean } } };
    expect(ovJson.data.member.status).toBe('INACTIVE');
    expect(ovJson.data.member.isManualOverride).toBe(true);

    const resetRes = await fetch(`${baseUrl}/api/members/dev_mem_arjun/status/reset-auto`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(resetRes.status).toBe(200);
    const rstJson = (await resetRes.json()) as { data: { member: { status: string; isManualOverride: boolean } } };
    expect(rstJson.data.member.status).toBe('ACTIVE');
    expect(rstJson.data.member.isManualOverride).toBe(false);
  });
});
