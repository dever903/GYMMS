import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { prisma } from '../lib/prisma';
import { requireAuth, requirePermission, requireRole, requireTenant } from '../middleware/auth';
import { AppError } from '../utils/errors';
import { signAccessToken, signRefreshToken, verifyAccessToken, verifyRefreshToken } from '../utils/jwt';
import {
  computeEndDate,
  computeRenewalDates,
  computeUnfreezeEndDate,
  resolveDateRange,
} from '../utils/membership';
import { generateOtpCode, hashOtp, verifyOtpHash } from '../utils/otp';
import { hashPassword, verifyPassword } from '../utils/password';
import { verifyRazorpayPaymentSignature, verifyRazorpayWebhookSignature } from '../utils/razorpay';

function mockReq(overrides: Partial<Request> = {}): Request {
  return {
    headers: {},
    query: {},
    body: {},
    params: {},
    ...overrides,
  } as unknown as Request;
}

const mockRes = {} as Response;
const noopNext: NextFunction = () => {};

describe('Password & OTP utilities', () => {
  it('hashes and verifies passwords with scrypt', async () => {
    const hash = await hashPassword('StrongPass@123');
    expect(hash).toContain(':');
    expect(await verifyPassword('StrongPass@123', hash)).toBe(true);
    expect(await verifyPassword('WrongPass@123', hash)).toBe(false);
  });

  it('generates 6-digit OTP and verifies SHA-256 hash', () => {
    const code = generateOtpCode();
    expect(code).toMatch(/^\d{6}$/);
    const hashed = hashOtp(code);
    expect(verifyOtpHash(code, hashed)).toBe(true);
    expect(verifyOtpHash('000000', hashed)).toBe(code === '000000');
  });
});

describe('JWT utilities', () => {
  it('signs and verifies access and refresh tokens', () => {
    const access = signAccessToken({
      sub: 'user-1',
      gymId: 'gym-1',
      branchId: 'branch-1',
      role: 'GYM_OWNER',
      email: 'owner@gym.com',
    });
    const decodedAccess = verifyAccessToken(access);
    expect(decodedAccess.sub).toBe('user-1');
    expect(decodedAccess.gymId).toBe('gym-1');
    expect(decodedAccess.role).toBe('GYM_OWNER');

    const refresh = signRefreshToken('user-1', 'jti-123');
    const decodedRefresh = verifyRefreshToken(refresh);
    expect(decodedRefresh.sub).toBe('user-1');
    expect(decodedRefresh.jti).toBe('jti-123');
  });
});

describe('RBAC & Tenant Isolation Middleware', () => {
  it('rejects missing authorization header', () => {
    const req = mockReq();
    expect(() => requireAuth(req, mockRes, noopNext)).toThrow(AppError);
  });

  it('enforces tenant gymId strictly from verified JWT, ignoring client query/body', async () => {
    vi.spyOn(prisma.gym, 'findUnique').mockResolvedValueOnce({
      status: 'ACTIVE',
      createdAt: new Date(),
    } as never);
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce({
      isActive: true,
    } as never);
    const token = signAccessToken({
      sub: 'user-2',
      gymId: 'gym-alpha',
      branchId: 'branch-1',
      role: 'RECEPTIONIST',
      email: 'rec@alpha.com',
    });
    const req = mockReq({
      headers: { authorization: `Bearer ${token}` },
      query: { gymId: 'gym-beta' } as unknown as Request['query'],
      body: { gymId: 'gym-beta' },
    });

    requireAuth(req, mockRes, noopNext);
    await new Promise<void>((resolve, reject) => {
      requireTenant(req, mockRes, (err?: unknown) => (err ? reject(err) : resolve()));
    });
    expect(req.tenantGymId).toBe('gym-alpha');
  });

  it('allows SUPER_ADMIN to scope to a requested gymId', () => {
    const token = signAccessToken({
      sub: 'admin-1',
      gymId: null,
      branchId: null,
      role: 'SUPER_ADMIN',
      email: 'admin@gymos.com',
    });
    const req = mockReq({
      headers: { authorization: `Bearer ${token}` },
      query: { gymId: 'gym-beta' } as unknown as Request['query'],
    });

    requireAuth(req, mockRes, noopNext);
    requireTenant(req, mockRes, noopNext);
    expect(req.tenantGymId).toBe('gym-beta');
  });

  it('enforces role and permission checks', () => {
    const req = mockReq({
      user: {
        sub: 'trainer-1',
        gymId: 'gym-1',
        branchId: 'branch-1',
        role: 'TRAINER',
        email: 'trainer@gym.com',
        tokenType: 'access',
      },
    });

    expect(() => requireRole('GYM_OWNER')(req, mockRes, noopNext)).toThrow(AppError);
    expect(() => requirePermission('billing:refund')(req, mockRes, noopNext)).toThrow(AppError);
    expect(() => requirePermission('attendance:write')(req, mockRes, noopNext)).not.toThrow();
  });
});

describe('Membership expiry & freeze math', () => {
  it('computes end date accurately', () => {
    const start = new Date('2026-01-01T00:00:00.000Z');
    const end = computeEndDate(start, 30);
    expect(end.toISOString()).toBe('2026-01-31T00:00:00.000Z');
  });

  it('extends end date by frozen days on unfreeze', () => {
    const currentEnd = new Date('2026-02-01T00:00:00.000Z');
    const frozenAt = new Date('2026-01-10T00:00:00.000Z');
    const unfrozenAt = new Date('2026-01-17T00:00:00.000Z'); // 7 days frozen

    const { newEndDate, frozenDaysAdded } = computeUnfreezeEndDate(currentEnd, frozenAt, unfrozenAt);
    expect(frozenDaysAdded).toBe(7);
    expect(newEndDate.toISOString()).toBe('2026-02-08T00:00:00.000Z');
  });

  it('renews from existing end date if still active, or from now if expired', () => {
    const now = new Date('2026-03-01T00:00:00.000Z');
    const activeEnd = new Date('2026-03-10T00:00:00.000Z');
    const renewedActive = computeRenewalDates(activeEnd, 30, now);
    expect(renewedActive.startDate.toISOString()).toBe('2026-03-10T00:00:00.000Z');
    expect(renewedActive.endDate.toISOString()).toBe('2026-04-09T00:00:00.000Z');

    const expiredEnd = new Date('2026-02-15T00:00:00.000Z');
    const renewedExpired = computeRenewalDates(expiredEnd, 30, now);
    expect(renewedExpired.startDate.toISOString()).toBe('2026-03-01T00:00:00.000Z');
    expect(renewedExpired.endDate.toISOString()).toBe('2026-03-31T00:00:00.000Z');
  });

  it('resolves dashboard date filter presets', () => {
    const now = new Date('2026-03-15T12:00:00.000Z');
    const today = resolveDateRange('today', undefined, undefined, now);
    expect(today.from.toISOString()).toBe('2026-03-15T00:00:00.000Z');
    expect(today.to.toISOString()).toBe('2026-03-15T23:59:59.999Z');

    const lastMonth = resolveDateRange('last_month', undefined, undefined, now);
    expect(lastMonth.from.toISOString()).toBe('2026-02-01T00:00:00.000Z');
    expect(lastMonth.to.toISOString()).toBe('2026-02-28T23:59:59.999Z');
  });
});

describe('Razorpay HMAC verification', () => {
  it('verifies valid webhook and payment signatures and rejects tampered ones', () => {
    const secret = 'test_webhook_secret_123';
    const body = JSON.stringify({ event: 'payment.captured', payload: { id: 'pay_123' } });
    const validSig = crypto.createHmac('sha256', secret).update(body).digest('hex');

    expect(verifyRazorpayWebhookSignature(body, validSig, secret)).toBe(true);
    expect(verifyRazorpayWebhookSignature(body, 'invalid_sig', secret)).toBe(false);

    const keySecret = 'test_key_secret_456';
    const paySig = crypto.createHmac('sha256', keySecret).update('order_1|pay_1').digest('hex');
    expect(verifyRazorpayPaymentSignature('order_1', 'pay_1', paySig, keySecret)).toBe(true);
    expect(verifyRazorpayPaymentSignature('order_1', 'pay_2', paySig, keySecret)).toBe(false);
  });
});
