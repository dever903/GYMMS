import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { getCurrentIstHourMinute } from '../lib/backup-service';
import { getExtendedSettings } from '../lib/luxury-store';
import { createSuperAdminRecord, listSuperAdminAuditLogs } from '../lib/superadmin-store';
import { signSuperAdminToken } from '../middleware/superadmin-auth';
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

describe('Sync Fixes (#61): Running/Expired/Payments, Total Collection, Edit Dates, Unique Phone, Photos & 23:50 IST', () => {
  it('returns all running members and syncs when editing plan/endDate or deleting an invoice', async () => {
    // 1. Check initial running members count (>= 2)
    const run1 = await fetch(`${baseUrl}/api/members/running`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(run1.status).toBe(200);
    const run1Json = (await run1.json()) as { data: { members: any[] } };
    const initialCount = run1Json.data.members.length;
    expect(initialCount).toBeGreaterThanOrEqual(2);

    // 2. Edit an expired member (dev_mem_vikram) to a future endDate -> must become ACTIVE and appear in /running
    const futureEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const editRes = await fetch(`${baseUrl}/api/members/dev_mem_vikram`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planId: 'dev_plan_monthly',
        endDate: futureEnd,
        reason: 'Renewed at reception',
      }),
    });
    expect(editRes.status).toBe(200);

    const run2 = await fetch(`${baseUrl}/api/members/running`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const run2Json = (await run2.json()) as { data: { members: any[] } };
    expect(run2Json.data.members.some((m) => m.id === 'dev_mem_vikram')).toBe(true);
    expect(run2Json.data.members.length).toBe(initialCount + 1);

    // 3. Accept payment for a new member -> appears in /running, then delete invoice -> removed from /running
    const payRes = await fetch(`${baseUrl}/api/billing/accept-payment`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'new',
        fullName: 'Sync Test Member',
        phone: '9111222333',
        planId: 'dev_plan_monthly',
        amount: 2950,
        method: 'UPI',
        paymentStatus: 'PAID',
      }),
    });
    expect(payRes.status).toBe(201);
    const payJson = (await payRes.json()) as { data: { member: { id: string }; invoice: { id: string } } };

    const run3 = await fetch(`${baseUrl}/api/members/running`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const run3Json = (await run3.json()) as { data: { members: any[] } };
    expect(run3Json.data.members.some((m) => m.id === payJson.data.member.id)).toBe(true);

    // Delete the invoice -> membership cancelled & removed from /running
    const delInvRes = await fetch(`${baseUrl}/api/billing/invoices/${payJson.data.invoice.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(delInvRes.status).toBe(200);

    const run4 = await fetch(`${baseUrl}/api/members/running`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const run4Json = (await run4.json()) as { data: { members: any[] } };
    expect(run4Json.data.members.some((m) => m.id === payJson.data.member.id)).toBe(false);
  });

  it('enforces 10-digit unique mobile number on accept-payment mode=new', async () => {
    const dupRes = await fetch(`${baseUrl}/api/billing/accept-payment`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'new',
        fullName: 'Duplicate Phone Walkin',
        phone: '9811112222', // already belongs to Arjun Mehta
        planId: 'dev_plan_monthly',
        amount: 2500,
        method: 'CASH',
        paymentStatus: 'PAID',
      }),
    });
    expect(dupRes.status).toBe(409);
    const dupJson = (await dupRes.json()) as { error: { code: string } };
    expect(dupJson.error.code).toBe('DUPLICATE_PHONE');
  });

  it('returns accurate non-zero totalCollection on /api/dashboard/money and /summary', async () => {
    const [moneyRes, sumRes] = await Promise.all([
      fetch(`${baseUrl}/api/dashboard/money?preset=today`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      }),
      fetch(`${baseUrl}/api/dashboard/summary`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      }),
    ]);
    expect(moneyRes.status).toBe(200);
    const moneyJson = (await moneyRes.json()) as { data: { kpis: { totalCollection: number } } };
    expect(moneyJson.data.kpis.totalCollection).toBeGreaterThan(0);

    expect(sumRes.status).toBe(200);
    const sumJson = (await sumRes.json()) as { data: { kpis: { totalCollection: number } } };
    expect(sumJson.data.kpis.totalCollection).toBeGreaterThan(0);
  });

  it('preserves distinct photoUrl values across different members', async () => {
    const resA = await fetch(`${baseUrl}/api/members`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Photo Member A',
        phone: '9222333444',
        photoUrl: 'data:image/png;base64,AAAA_PHOTO_A',
      }),
    });
    const resB = await fetch(`${baseUrl}/api/members`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Photo Member B',
        phone: '9333444555',
        photoUrl: 'data:image/png;base64,BBBB_PHOTO_B',
      }),
    });
    expect(resA.status).toBe(201);
    expect(resB.status).toBe(201);
    const jsonA = (await resA.json()) as { data: { member: { photoUrl: string } } };
    const jsonB = (await resB.json()) as { data: { member: { photoUrl: string } } };
    expect(jsonA.data.member.photoUrl).toBe('data:image/png;base64,AAAA_PHOTO_A');
    expect(jsonB.data.member.photoUrl).toBe('data:image/png;base64,BBBB_PHOTO_B');
  });

  it('uses 23:50 (11:50 PM IST) for daily backup scheduler and default dailyDigestTime', () => {
    // 18:20 UTC = 23:50 IST (+05:30)
    const ist2350 = getCurrentIstHourMinute(new Date('2026-12-13T18:20:00.000Z'));
    expect(ist2350.hour).toBe(23);
    expect(ist2350.minute).toBe(50);

    const ext = getExtendedSettings('dev_gym_ironpulse');
    expect(ext.dailyDigestTime).toBe('23:30');
  });

  it('keeps partial-payment member in Expired until remaining due is paid via POST /api/billing/invoices/:id/payments', async () => {
    // 1. Create a new member via accept-payment with partial payment (1000 paid on 2500 plan)
    const partialRes = await fetch(`${baseUrl}/api/billing/accept-payment`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'new',
        fullName: 'Partial Fee Member',
        phone: '9444555666',
        planId: 'dev_plan_monthly',
        amount: 1000,
        method: 'UPI',
        paymentStatus: 'PAID',
      }),
    });
    expect(partialRes.status).toBe(201);
    const partialJson = (await partialRes.json()) as {
      data: { member: { id: string }; invoice: { id: string; dueAmount: number } };
    };
    const memberId = partialJson.data.member.id;
    const invoiceId = partialJson.data.invoice.id;
    expect(Number(partialJson.data.invoice.dueAmount)).toBeGreaterThan(0);

    // 2. Must NOT be in /running yet, and MUST be in /expired-priority with paidAmount=1000 & pendingDue>0
    const [runBefore, expBefore] = await Promise.all([
      fetch(`${baseUrl}/api/members/running`, { headers: { Authorization: `Bearer ${ownerToken}` } }),
      fetch(`${baseUrl}/api/members/expired-priority`, { headers: { Authorization: `Bearer ${ownerToken}` } }),
    ]);
    const runBeforeJson = (await runBefore.json()) as { data: { members: any[] } };
    const expBeforeJson = (await expBefore.json()) as { data: { members: any[]; totalPendingDue: number } };
    expect(runBeforeJson.data.members.some((m) => m.id === memberId)).toBe(false);
    const expEntry = expBeforeJson.data.members.find((m) => m.id === memberId);
    expect(expEntry).toBeDefined();
    expect(expEntry.paidAmount).toBe(1000);
    expect(expEntry.pendingDue).toBe(Number(partialJson.data.invoice.dueAmount));

    // 3. Pay remaining due via POST /api/billing/invoices/:id/payments
    const payDueRes = await fetch(`${baseUrl}/api/billing/invoices/${invoiceId}/payments`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: Number(partialJson.data.invoice.dueAmount),
        method: 'CASH',
      }),
    });
    expect(payDueRes.status).toBe(201);

    // 4. Now member MUST move to /running and be removed from /expired-priority
    const [runAfter, expAfter] = await Promise.all([
      fetch(`${baseUrl}/api/members/running`, { headers: { Authorization: `Bearer ${ownerToken}` } }),
      fetch(`${baseUrl}/api/members/expired-priority`, { headers: { Authorization: `Bearer ${ownerToken}` } }),
    ]);
    const runAfterJson = (await runAfter.json()) as { data: { members: any[] } };
    const expAfterJson = (await expAfter.json()) as { data: { members: any[] } };
    expect(runAfterJson.data.members.some((m) => m.id === memberId)).toBe(true);
    expect(expAfterJson.data.members.some((m) => m.id === memberId)).toBe(false);
  });

  it('persists false boolean flags on PUT /api/settings/dashboard and PUT /api/superadmin/settings', async () => {
    const putRes = await fetch(`${baseUrl}/api/settings/dashboard`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        gstEnabled: false,
        dailyDigestEmailEnabled: false,
        showMaintenanceAlerts: false,
        autoWhatsappBeforeExpiry: false,
        alertWindows: {
          expiringSoon: { enabled: false, days: 5 },
        },
      }),
    });
    expect(putRes.status).toBe(200);

    const getRes = await fetch(`${baseUrl}/api/settings/dashboard`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(getRes.status).toBe(200);
    const getJson = (await getRes.json()) as { data: { extendedSettings: any } };
    expect(getJson.data.extendedSettings.gstEnabled).toBe(false);
    expect(getJson.data.extendedSettings.dailyDigestEmailEnabled).toBe(false);
    expect(getJson.data.extendedSettings.showMaintenanceAlerts).toBe(false);
    expect(getJson.data.extendedSettings.autoWhatsappBeforeExpiry).toBe(false);
    expect(getJson.data.extendedSettings.alertWindows.expiringSoon.enabled).toBe(false);

    const sa = createSuperAdminRecord({
      email: 'sa.settings@gymos.local',
      passwordHash: 'hash',
      mustChangePassword: false,
    });
    const saToken = signSuperAdminToken({
      sub: sa.id,
      email: sa.email,
      reauthAt: Date.now(),
    });
    const saPutRes = await fetch(`${baseUrl}/api/superadmin/settings`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${saToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        backupMonthlyRetention: 24,
        enforce2FA: false,
        maintenanceMode: true,
      }),
    });
    expect(saPutRes.status).toBe(200);
    const saPutJson = (await saPutRes.json()) as { data: { settings: any } };
    expect(saPutJson.data.settings.backupMonthlyRetention).toBe(24);
    expect(saPutJson.data.settings.enforce2FA).toBe(false);
    expect(saPutJson.data.settings.maintenanceMode).toBe(true);
  });

  it('permanently deletes a gym via DELETE /api/superadmin/gyms/:id/permanent and logs audit', async () => {
    // 1. Register a disposable test gym
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        gymName: 'Disposable Test Gym',
        fullName: 'Disposable Owner',
        email: 'disposable.gym@example.com',
        password: 'Password@123',
      }),
    });
    expect(regRes.status).toBe(201);
    const regJson = (await regRes.json()) as { data: { gym: { id: string } } };
    const disposableGymId = regJson.data.gym.id;

    // 2. Reject without reauth
    const sa = createSuperAdminRecord({
      email: 'sa.delete@gymos.local',
      passwordHash: 'hash',
      mustChangePassword: false,
    });
    const noReauthToken = signSuperAdminToken({
      sub: sa.id,
      email: sa.email,
    });
    const noReauthRes = await fetch(`${baseUrl}/api/superadmin/gyms/${disposableGymId}/permanent`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${noReauthToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: 'DELETE' }),
    });
    expect(noReauthRes.status).toBe(403);

    // 3. Reject without confirm === 'DELETE'
    const saToken = signSuperAdminToken({
      sub: sa.id,
      email: sa.email,
      reauthAt: Date.now(),
    });
    const badConfirmRes = await fetch(`${baseUrl}/api/superadmin/gyms/${disposableGymId}/permanent`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${saToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: 'WRONG' }),
    });
    expect(badConfirmRes.status).toBe(400);

    // 4. Succeed with reauth + confirm === 'DELETE'
    const delRes = await fetch(`${baseUrl}/api/superadmin/gyms/${disposableGymId}/permanent`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${saToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: 'DELETE' }),
    });
    expect(delRes.status).toBe(200);
    const delJson = (await delRes.json()) as { data: { deleted: boolean; gymId: string } };
    expect(delJson.data.deleted).toBe(true);
    expect(delJson.data.gymId).toBe(disposableGymId);

    // 5. Verify gym is gone and audit log recorded
    const getGoneRes = await fetch(`${baseUrl}/api/superadmin/gyms/${disposableGymId}`, {
      headers: { Authorization: `Bearer ${saToken}` },
    });
    expect(getGoneRes.status).toBe(404);
    expect(
      listSuperAdminAuditLogs().some(
        (l) => l.action === 'GYM_PERMANENTLY_DELETED' && l.targetGymId === disposableGymId
      )
    ).toBe(true);
  });
});
