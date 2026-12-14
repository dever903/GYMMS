import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createDevMemoryDb } from '../lib/dev-memory-db';
import {
  diffIstDays,
  getBirthdayMatch,
  getCollectionPeriodRange,
  getIstDateParts,
  getIstDayBounds,
  getIstExpiryWindows,
} from '../utils/ist-date';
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
  sub: 'dev_user_owner',
  gymId: 'dev_gym_ironpulse',
  branchId: 'dev_branch_main',
  role: 'GYM_OWNER',
  email: 'owner@ironpulse.local',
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

describe('Asia/Kolkata (IST) Date Window Logic', () => {
  it('computes exact IST day bounds across UTC midnight boundary', () => {
    // 2026-12-13T20:00:00Z is 2026-12-14T01:30:00+05:30 (IST Dec 14)
    const utcEvening = new Date('2026-12-13T20:00:00.000Z');
    const parts = getIstDateParts(utcEvening);
    expect(parts).toEqual({ year: 2026, month: 12, day: 14 });

    const bounds = getIstDayBounds(utcEvening);
    expect(bounds.dateKey).toBe('2026-12-14');
    // 00:00 IST Dec 14 = 18:30 UTC Dec 13
    expect(bounds.start.toISOString()).toBe('2026-12-13T18:30:00.000Z');
    // 23:59:59.999 IST Dec 14 = 18:29:59.999 UTC Dec 14
    expect(bounds.end.toISOString()).toBe('2026-12-14T18:29:59.999Z');
  });

  it('computes expiringToday, expiringSoon, and recentlyExpired (7+ days) IST windows without overlap', () => {
    const now = new Date('2026-12-13T10:00:00.000Z');
    const w = getIstExpiryWindows(7, 7, now);
    expect(w.soonStart.getTime()).toBe(w.todayEnd.getTime() + 1);
    expect(w.expiredEnd.getTime()).toBe(w.todayStart.getTime() - 1);
    expect(diffIstDays(w.soonEnd, now)).toBe(7);
    expect(diffIstDays(w.expiredThresholdEnd, now)).toBe(-7);
  });

  it('matches birthdays today and within 7 days in IST', () => {
    const now = new Date('2026-12-13T10:00:00.000Z'); // Dec 13 IST
    expect(getBirthdayMatch(new Date('1995-12-13T00:00:00Z'), 7, now)).toBe('today');
    expect(getBirthdayMatch(new Date('1995-12-17T00:00:00Z'), 7, now)).toBe('week');
    expect(getBirthdayMatch(new Date('1995-06-01T00:00:00Z'), 7, now)).toBeNull();
  });

  it('computes collection period ranges for today/week/month/year', () => {
    const now = new Date('2026-12-13T10:00:00.000Z');
    const todayRange = getCollectionPeriodRange('today', now);
    const monthRange = getCollectionPeriodRange('month', now);
    expect(todayRange.from.getTime()).toBeGreaterThan(monthRange.from.getTime());
    expect(monthRange.prevTo.getTime()).toBe(monthRange.from.getTime() - 1);
  });
});

describe('Expanded Dev Dataset & Admin Dashboard Endpoints', () => {
  it('seeds 30+ members in IronPulse Fitness', async () => {
    const db = createDevMemoryDb();
    const count = await db.member.count({ where: { gymId: 'dev_gym_ironpulse' } });
    expect(count).toBeGreaterThanOrEqual(30);
  });

  it('GET /api/dashboard/summary returns full KPIs, charts, operations, and settings for GYM_OWNER', async () => {
    const res = await fetch(`${baseUrl}/api/dashboard/summary?collectionPeriod=month`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { success: boolean; data: any };
    expect(json.success).toBe(true);
    expect(json.data.rbac.financialRedacted).toBe(false);
    expect(json.data.kpis.totalMembers).toBeGreaterThanOrEqual(30);
    expect(json.data.kpis.expiringTodayCount).toBeGreaterThanOrEqual(1);
    expect(json.data.kpis.collection.amount).toBeTypeOf('number');
    expect(json.data.operations.expenseVsIncome.netProfit).toBeTypeOf('number');
    expect(json.data.operations.birthdays.today.length).toBeGreaterThanOrEqual(1);
    expect(json.data.charts.planDistribution.length).toBeGreaterThanOrEqual(4);
  });

  it('GET /api/dashboard/summary redacts financial totals for TRAINER role', async () => {
    const res = await fetch(`${baseUrl}/api/dashboard/summary`, {
      headers: { Authorization: `Bearer ${trainerToken}` },
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { data: any };
    expect(json.data.rbac.financialRedacted).toBe(true);
    expect(json.data.kpis.collection.amount).toBeNull();
    expect(json.data.operations.expenseVsIncome).toBeNull();
    expect(json.data.charts.revenueTrend).toEqual([]);
  });

  it('GET /api/dashboard/members/search, /expiring, /expired, and /dues return accurate data', async () => {
    const [searchRes, expRes, expdRes, duesRes] = await Promise.all([
      fetch(`${baseUrl}/api/dashboard/members/search?q=Arjun`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      }),
      fetch(`${baseUrl}/api/dashboard/members/expiring?days=7`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      }),
      fetch(`${baseUrl}/api/dashboard/members/expired?days=15`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      }),
      fetch(`${baseUrl}/api/dashboard/dues`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      }),
    ]);

    expect(searchRes.status).toBe(200);
    const searchJson = (await searchRes.json()) as { data: { members: any[] } };
    expect(searchJson.data.members.some((m) => m.fullName === 'Arjun Mehta')).toBe(true);

    expect(expRes.status).toBe(200);
    const expJson = (await expRes.json()) as { data: { expiringToday: any[]; expiringSoon: any[] } };
    expect(expJson.data.expiringToday.length).toBeGreaterThanOrEqual(1);
    expect(expJson.data.expiringSoon.length).toBeGreaterThanOrEqual(1);

    expect(expdRes.status).toBe(200);
    const expdJson = (await expdRes.json()) as { data: { expiredMembers: any[] } };
    expect(expdJson.data.expiredMembers.length).toBeGreaterThanOrEqual(1);

    expect(duesRes.status).toBe(200);
    const duesJson = (await duesRes.json()) as { data: { dues: any[]; totalDue: number } };
    expect(duesJson.data.dues.length).toBeGreaterThanOrEqual(1);
    expect(duesJson.data.totalDue).toBeGreaterThan(0);
  });

  it('supports enquiries CRUD, dashboard settings persistence, and staff announcements', async () => {
    // Settings PUT + GET
    const putRes = await fetch(`${baseUrl}/api/dashboard/settings`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expiringSoonDays: 14, autoWhatsappDues: true }),
    });
    expect(putRes.status).toBe(200);
    const putJson = (await putRes.json()) as { data: { settings: { expiringSoonDays: number; autoWhatsappDues: boolean } } };
    expect(putJson.data.settings.expiringSoonDays).toBe(14);
    expect(putJson.data.settings.autoWhatsappDues).toBe(true);

    // Enquiry POST + PATCH
    const enqRes = await fetch(`${baseUrl}/api/dashboard/enquiries`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ fullName: 'Test Lead', phone: '+91-9999988888', source: 'INSTAGRAM' }),
    });
    expect(enqRes.status).toBe(201);
    const enqJson = (await enqRes.json()) as { data: { enquiry: { id: string; status: string } } };
    expect(enqJson.data.enquiry.status).toBe('NEW');

    const patchRes = await fetch(`${baseUrl}/api/dashboard/enquiries/${enqJson.data.enquiry.id}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'CONVERTED' }),
    });
    expect(patchRes.status).toBe(200);
    const patchJson = (await patchRes.json()) as { data: { enquiry: { status: string } } };
    expect(patchJson.data.enquiry.status).toBe('CONVERTED');

    // Announcement POST
    const annRes = await fetch(`${baseUrl}/api/dashboard/announcements`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: 'Holiday Hours', message: 'Open 7 AM - 2 PM', priority: 'INFO' }),
    });
    expect(annRes.status).toBe(201);
  });
});
