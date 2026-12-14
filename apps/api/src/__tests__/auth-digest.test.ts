import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createDevMemoryDb } from '../lib/dev-memory-db';
import { signAccessToken } from '../utils/jwt';
import { verifyPassword } from '../utils/password';

const devDb = vi.hoisted(() => ({ instance: null as any }));
const capturedOtps = vi.hoisted(() => [] as Array<{ email: string; otp: string; purpose: string }>);

vi.mock('../lib/prisma', async () => {
  const { createDevMemoryDb: createDb } = await import('../lib/dev-memory-db');
  devDb.instance = createDb();
  return { prisma: devDb.instance };
});

vi.mock('../utils/otp', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/otp')>();
  return {
    ...actual,
    sendOtpEmail: vi.fn(async (email: string, otp: string, _gymName?: string, purpose = 'VERIFY_EMAIL') => {
      capturedOtps.push({ email, otp, purpose });
    }),
  };
});

import app from '../app';

let server: http.Server;
let baseUrl: string;

const rahulToken = signAccessToken({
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

describe('New Seed Credentials (super@gmail.com & rahul@gmail.com)', () => {
  it('seeds super@gmail.com and rahul@gmail.com with verified emails', async () => {
    const db = createDevMemoryDb();
    const superUser = await db.user.findUnique({ where: { email: 'super@gmail.com' } });
    expect(superUser).not.toBeNull();
    expect(superUser!.role).toBe('SUPER_ADMIN');
    expect(superUser!.isEmailVerified).toBe(true);
    expect(await verifyPassword('super123', superUser!.passwordHash)).toBe(true);

    const rahulUser = await db.user.findUnique({ where: { email: 'rahul@gmail.com' } });
    expect(rahulUser).not.toBeNull();
    expect(rahulUser!.role).toBe('GYM_OWNER');
    expect(rahulUser!.gymId).toBe('dev_gym_ironpulse');
    expect(rahulUser!.isEmailVerified).toBe(true);
    expect(await verifyPassword('rahul123', rahulUser!.passwordHash)).toBe(true);
  });
});

describe('Email Verification & Forgot/Reset Password Flow', () => {
  it('enforces email verification on login and supports OTP verification + password reset with token revocation', async () => {
    const email = 'newowner.test@example.com';

    // 1. Register
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        gymName: 'Test Barbell Club',
        fullName: 'Test Owner',
        email,
        password: 'Password@123',
      }),
    });
    expect(regRes.status).toBe(201);
    const verifyOtpEntry = capturedOtps.find((o) => o.email === email && o.purpose === 'VERIFY_EMAIL');
    expect(verifyOtpEntry).toBeDefined();

    // 2. Login before verification -> 403 EMAIL_NOT_VERIFIED
    const unverifiedLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'Password@123' }),
    });
    expect(unverifiedLogin.status).toBe(403);
    const unverifiedJson = (await unverifiedLogin.json()) as { error: { code: string } };
    expect(unverifiedJson.error.code).toBe('EMAIL_NOT_VERIFIED');

    // 3. Verify OTP
    const verifyRes = await fetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otp: verifyOtpEntry!.otp }),
    });
    expect(verifyRes.status).toBe(200);
    const verifyJson = (await verifyRes.json()) as { data: { verified: boolean; accessToken: string; refreshToken: string } };
    expect(verifyJson.data.verified).toBe(true);
    expect(verifyJson.data.refreshToken).toBeDefined();

    // 4. Forgot password (known and unknown email both return 200)
    const unknownForgot = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'doesnotexist@example.com' }),
    });
    expect(unknownForgot.status).toBe(200);

    const forgotRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    expect(forgotRes.status).toBe(200);
    const resetOtpEntry = capturedOtps.find((o) => o.email === email && o.purpose === 'PASSWORD_RESET');
    expect(resetOtpEntry).toBeDefined();

    // 5. Reset password
    const resetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otp: resetOtpEntry!.otp, newPassword: 'NewPass@456' }),
    });
    expect(resetRes.status).toBe(200);

    // 6. Old refresh token must be revoked!
    const refreshAfterReset = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: verifyJson.data.refreshToken }),
    });
    expect(refreshAfterReset.status).toBe(401);

    // 7. Login with new password succeeds
    const newLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'NewPass@456' }),
    });
    expect(newLoginRes.status).toBe(200);
  });
});

describe('Removed Digest Routes', () => {
  it('returns 404 for removed /api/dashboard/digest/* endpoints', async () => {
    const res = await fetch(`${baseUrl}/api/dashboard/digest/preview`, {
      headers: { Authorization: `Bearer ${rahulToken}` },
    });
    expect(res.status).toBe(404);
  });
});
