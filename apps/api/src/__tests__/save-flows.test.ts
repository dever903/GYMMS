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

describe('Save & Add Endpoints End-to-End (POST & PUT)', () => {
  it('PUT /api/settings/dashboard updates gymProfile (name & gstNumber) and reflects in GET /api/auth/me', async () => {
    const putRes = await fetch(`${baseUrl}/api/settings/dashboard`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        gymProfile: {
          name: 'IronPulse Elite HQ',
          gstNumber: '29AABCI9999K1Z8',
          phone: '+91-9876500000',
          email: 'hq@ironpulse.local',
          address: 'Indiranagar 100ft Rd, Bengaluru',
        },
        alertWindows: {
          expiringSoon: { enabled: true, days: 10 },
          recentlyExpired: { enabled: true, days: 7 },
        },
        recycleBinRetentionDays: 45,
      }),
    });
    expect(putRes.status).toBe(200);
    const putJson = (await putRes.json()) as { data: { gymProfile: { name: string; gstNumber: string } } };
    expect(putJson.data.gymProfile.name).toBe('IronPulse Elite HQ');
    expect(putJson.data.gymProfile.gstNumber).toBe('29AABCI9999K1Z8');

    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(meRes.status).toBe(200);
    const meJson = (await meRes.json()) as { data: { user: { gym: { name: string } } } };
    expect(meJson.data.user.gym.name).toBe('IronPulse Elite HQ');
  });

  it('POST /api/members accepts empty optional strings cleanly', async () => {
    const res = await fetch(`${baseUrl}/api/members`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Empty Opts Member',
        phone: '+91-9898989898',
        email: '',
        gender: '',
        trainerId: '',
        photoUrl: '',
        dueDate: '',
        startDate: '',
        endDate: '',
        paymentDate: '',
        planId: 'dev_plan_monthly',
        paidAmount: 2950,
        paymentMode: 'UPI',
        notes: '',
      }),
    });
    expect(res.status).toBe(201);
    const json = (await res.json()) as { data: { member: { fullName: string } } };
    expect(json.data.member.fullName).toBe('Empty Opts Member');
  });

  it('POST /api/plans creates a plan cleanly', async () => {
    const res = await fetch(`${baseUrl}/api/plans`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        branchId: '',
        name: 'Weekend Warrior',
        description: '',
        planType: 'CUSTOM',
        durationDays: 45,
        price: 3500,
        gstRate: 18,
      }),
    });
    expect(res.status).toBe(201);
  });

  it('POST /api/spend & /api/spend/categories create spend & category cleanly', async () => {
    const catRes = await fetch(`${baseUrl}/api/spend/categories`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Supplements', monthlyBudget: 15000, color: '#3985FF' }),
    });
    expect(catRes.status).toBe(201);
    const catJson = (await catRes.json()) as { data: { category: { id: string } } };

    const spRes = await fetch(`${baseUrl}/api/spend`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        categoryId: catJson.data.category.id,
        amount: 4500,
        date: '',
        paymentMode: 'UPI',
        vendor: '',
        notes: 'Whey stock',
      }),
    });
    expect(spRes.status).toBe(201);
  });

  it('POST /api/dashboard/enquiries, /api/trainers, /api/staff, and /api/dashboard/announcements succeed', async () => {
    const enqRes = await fetch(`${baseUrl}/api/dashboard/enquiries`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Save Flow Lead',
        phone: '+91-9777766666',
        email: '',
        source: 'WALK_IN',
        followUpDate: '',
      }),
    });
    expect(enqRes.status).toBe(201);

    const trnRes = await fetch(`${baseUrl}/api/trainers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Coach Vikram',
        phone: '+91-9666655555',
        email: '',
        specialization: 'CrossFit',
        experienceYears: 5,
        joiningDate: '',
        salaryType: 'FIXED',
        salaryAmount: 32000,
        photoUrl: '',
        notes: '',
      }),
    });
    expect(trnRes.status).toBe(201);

    const stfRes = await fetch(`${baseUrl}/api/staff`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'New Receptionist',
        email: 'new.rec@ironpulse.local',
        phone: '+91-9555544444',
        password: 'StaffPass@123',
        role: 'RECEPTIONIST',
      }),
    });
    expect(stfRes.status).toBe(201);

    const annRes = await fetch(`${baseUrl}/api/dashboard/announcements`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'New Equipment Arrived',
        message: 'Check out the new squat racks in Zone B.',
        priority: 'INFO',
      }),
    });
    expect(annRes.status).toBe(201);
  });
});
