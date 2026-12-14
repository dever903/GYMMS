import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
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

const memberToken = signAccessToken({
  sub: 'dev_user_member',
  gymId: 'dev_gym_ironpulse',
  branchId: 'dev_branch_main',
  role: 'MEMBER',
  email: 'arjun.member@ironpulse.local',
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

describe('API Health, Auth Guards & Attendance Removal', () => {
  it('GET /api/health returns ok', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { success: boolean; status: string };
    expect(json.success).toBe(true);
    expect(json.status).toBe('ok');
  });

  it('GET /api/attendance returns 404 ROUTE_NOT_FOUND (attendance removed)', async () => {
    const res = await fetch(`${baseUrl}/api/attendance`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(res.status).toBe(404);
  });

  it('GET /api/members rejects unauthenticated requests with 401', async () => {
    const res = await fetch(`${baseUrl}/api/members`);
    expect(res.status).toBe(401);
  });

  it('GET /api/dashboard/admin rejects GYM_OWNER with 403', async () => {
    const res = await fetch(`${baseUrl}/api/dashboard/admin`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(res.status).toBe(403);
  });

  it('scopes MEMBER billing queries to their own memberId (IDOR prevention)', async () => {
    const res = await fetch(`${baseUrl}/api/billing/invoices?memberId=dev_mem_priya`, {
      headers: { Authorization: `Bearer ${memberToken}` },
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { data: { invoices: Array<{ memberId: string }> } };
    expect(json.data.invoices.every((inv) => inv.memberId === 'dev_mem_arjun')).toBe(true);
  });
});

describe('Member Search, Duplicate Phone, Renew, Collect Due & Edit Reason', () => {
  it('supports partial 4-digit phone search on /api/members/search', async () => {
    const res = await fetch(`${baseUrl}/api/members/search?phone=2222`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { data: { members: any[] } };
    expect(json.data.members.some((m) => m.fullName === 'Arjun Mehta')).toBe(true);
  });

  it('rejects duplicate 10-digit phone on POST /api/members with 409 DUPLICATE_PHONE', async () => {
    const res = await fetch(`${baseUrl}/api/members`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fullName: 'Duplicate Arjun',
        phone: '9811112222', // matches +91-9811112222
        planId: 'dev_plan_monthly',
      }),
    });
    expect(res.status).toBe(409);
    const json = (await res.json()) as { error: { code: string; details: { existingMember: { id: string } } } };
    expect(json.error.code).toBe('DUPLICATE_PHONE');
    expect(json.error.details.existingMember.id).toBe('dev_mem_arjun');
  });

  it('requires reason when modifying plan/dates on PUT /api/members/:id', async () => {
    const failRes = await fetch(`${baseUrl}/api/members/dev_mem_arjun`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        endDate: '2027-06-01T00:00:00.000Z',
      }),
    });
    expect(failRes.status).toBe(400);

    const okRes = await fetch(`${baseUrl}/api/members/dev_mem_arjun`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        endDate: '2027-06-01T00:00:00.000Z',
        reason: 'Complimentary 15-day extension for loyalty',
      }),
    });
    expect(okRes.status).toBe(200);
  });

  it('supports easy renew, collect-due, and extend on /api/members/:id/*', async () => {
    const renewRes = await fetch(`${baseUrl}/api/members/dev_mem_vikram/renew`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        planId: 'dev_plan_monthly',
        discount: 200,
        paidAmount: 1500,
        paymentMode: 'UPI',
        notes: 'Partial renewal payment',
      }),
    });
    expect(renewRes.status).toBe(201);
    const renewJson = (await renewRes.json()) as { data: { invoice: { dueAmount: number } } };
    expect(renewJson.data.invoice.dueAmount).toBeGreaterThan(0);

    const collectRes = await fetch(`${baseUrl}/api/members/dev_mem_vikram/collect-due`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: 500,
        paymentMode: 'CASH',
      }),
    });
    expect(collectRes.status).toBe(201);

    const extendRes = await fetch(`${baseUrl}/api/members/dev_mem_vikram/extend`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        days: 7,
        reason: 'Festival bonus days',
      }),
    });
    expect(extendRes.status).toBe(200);
  });
});

describe('Trainers, Expenses & Settings Alias', () => {
  it('lists 5 trainers, blocks deactivation with assigned members, and auto-creates Salary expense on payout', async () => {
    const listRes = await fetch(`${baseUrl}/api/trainers`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as { data: { trainers: any[] } };
    expect(listJson.data.trainers.length).toBeGreaterThanOrEqual(5);

    const deactRes = await fetch(`${baseUrl}/api/trainers/trn_1/deactivate`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(deactRes.status).toBe(409);

    const payoutRes = await fetch(`${baseUrl}/api/trainers/trn_1/payout`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ amount: 35000, mode: 'BANK_TRANSFER', note: 'Jan salary' }),
    });
    expect(payoutRes.status).toBe(201);
    const payoutJson = (await payoutRes.json()) as { data: { expense: { category: string; amount: number } } };
    expect(payoutJson.data.expense.category).toBe('Salary');
    expect(payoutJson.data.expense.amount).toBe(35000);
  });

  it('supports /api/expenses and /api/settings/dashboard', async () => {
    const expRes = await fetch(`${baseUrl}/api/expenses`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ category: 'Supplements', amount: 4200, notes: 'Pre-workout stock' }),
    });
    expect(expRes.status).toBe(201);

    const setRes = await fetch(`${baseUrl}/api/settings/dashboard`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expiringSoonDays: 10 }),
    });
    expect(setRes.status).toBe(200);
  });
});
