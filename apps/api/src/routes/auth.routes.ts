import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import {
  computeStaggeredDigestTime,
  findStaffByUserId,
  isDeviceTrusted,
  logActivity,
  recordStaffSession,
  updateExtendedSettings,
  verifyGymSecurityCode,
} from '../lib/luxury-store';
import { prisma } from '../lib/prisma';
import { getGymFeatureFlags, getOrCreateGymCodeEntry } from '../lib/superadmin-store';
import { requireAuth } from '../middleware/auth';
import { authRateLimiter } from '../middleware/security';
import { recordAuditLog } from '../utils/audit';
import { AppError, asyncHandler } from '../utils/errors';
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/jwt';
import { generateOtpCode, hashOtp, sendOtpEmail, verifyOtpHash } from '../utils/otp';
import { hashPassword, verifyPassword } from '../utils/password';
import { saveEncryptedUserPassword } from '../lib/password-vault';
import { evaluateGymAccess, evaluateMaintenanceMode, getOrCreateGymAccess } from '../lib/gym-access-store';

const router = Router();
router.use(authRateLimiter);

const registerSchema = z.object({
  gymName: z.string().min(2).max(120),
  branchName: z.string().min(2).max(120).optional(),
  fullName: z.string().min(2).max(120),
  email: z.string().email().toLowerCase(),
  password: z.string().min(8).max(128),
  phone: z.string().min(6).max(20).optional(),
});

const loginSchema = z
  .object({
    email: z.string().trim().min(3).optional(),
    identifier: z.string().trim().min(3).optional(),
    password: z.string().min(1),
  })
  .refine((data) => Boolean(data.email || data.identifier), {
    message: 'Email or mobile number is required',
    path: ['email'],
  });

const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

const verifyOtpSchema = z.object({
  email: z.string().email().toLowerCase(),
  otp: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits'),
});

const resendOtpSchema = z.object({
  email: z.string().email().toLowerCase(),
});

const forgotPasswordSchema = z.object({
  email: z.string().email().toLowerCase(),
});

const resetPasswordSchema = z.object({
  email: z.string().email().toLowerCase(),
  otp: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits'),
  newPassword: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

const verifyGymCodeSchema = z.object({
  email: z.string().trim().min(3).optional(),
  identifier: z.string().trim().min(3).optional(),
  code: z.string().regex(/^\d{8}$/, 'Gym security code must be 8 digits'),
  deviceId: z.string().min(2).max(120).optional(),
});

const emailOtpRateMap = new Map<string, { count: number; windowStart: number }>();
const EMAIL_OTP_WINDOW_MS = 15 * 60 * 1000;
const EMAIL_OTP_MAX_PER_EMAIL = 5;

function enforceEmailOtpRateLimit(email: string, purpose: 'VERIFY_EMAIL' | 'PASSWORD_RESET'): void {
  const key = `${purpose}:${email.toLowerCase()}`;
  const now = Date.now();
  const entry = emailOtpRateMap.get(key);
  if (!entry || now - entry.windowStart > EMAIL_OTP_WINDOW_MS) {
    emailOtpRateMap.set(key, { count: 1, windowStart: now });
    return;
  }
  if (entry.count >= EMAIL_OTP_MAX_PER_EMAIL) {
    throw new AppError(429, 'OTP_RATE_LIMIT_EXCEEDED', 'Too many OTP requests for this email. Please try again later.');
  }
  entry.count += 1;
}

const gymCodeFailureMap = new Map<string, { count: number; lockedUntil: number }>();

async function findUsersByEmailOrPhone(rawIdentifier: string) {
  const trimmed = rawIdentifier.trim();
  if (trimmed.includes('@')) {
    const user = await prisma.user.findUnique({
      where: { email: trimmed.toLowerCase() },
      include: { gym: true, branch: true },
    });
    return user ? [user] : [];
  }

  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 6) return [];
  const last10 = digits.length > 10 ? digits.slice(-10) : digits;
  const last4 = digits.slice(-4);

  const candidates = await prisma.user.findMany({
    where: {
      phone: { not: null },
      OR: [
        { phone: trimmed },
        { phone: digits },
        ...(last10.length === 10 ? [{ phone: { endsWith: last10 } }] : []),
        ...(last4.length === 4 ? [{ phone: { endsWith: last4 } }] : []),
      ],
    },
    include: { gym: true, branch: true },
    take: 25,
  });
  return candidates.filter((u) => {
    if (!u.phone) return false;
    const uDigits = u.phone.replace(/\D/g, '');
    if (!uDigits) return false;
    return (
      u.phone.trim() === trimmed ||
      uDigits === digits ||
      (last10.length === 10 && uDigits.slice(-10) === last10)
    );
  });
}

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'gym'}-${suffix}`;
}

async function issueTokenPair(
  user: { id: string; gymId: string | null; branchId: string | null; role: string; email: string },
  familyId?: string,
  userAgent?: string,
  ipAddress?: string
) {
  const jti = crypto.randomUUID();
  const famId = familyId ?? crypto.randomUUID();
  const accessToken = signAccessToken({
    sub: user.id,
    gymId: user.gymId,
    branchId: user.branchId,
    role: user.role,
    email: user.email,
  });
  const refreshToken = signRefreshToken(user.id, jti);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const created = await prisma.refreshToken.create({
    data: {
      id: jti,
      gymId: user.gymId,
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      familyId: famId,
      expiresAt,
      userAgent: userAgent ?? null,
      ipAddress: ipAddress ?? null,
    },
  });

  return { accessToken, refreshToken, tokenId: created.id, familyId: famId };
}

// POST /api/auth/register
router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const body = registerSchema.parse(req.body);

    const existing = await prisma.user.findUnique({ where: { email: body.email } });
    if (existing) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
    }

    const passwordHash = await hashPassword(body.password);
    const otpCode = generateOtpCode();
    const otpHash = hashOtp(otpCode);
    const otpExpiresAt = new Date(Date.now() + env.OTP_EXPIRES_MINUTES * 60 * 1000);

    const result = await prisma.$transaction(async (tx) => {
      let gymCode = String(crypto.randomInt(100000, 1000000));
      for (let attempt = 0; attempt < 5; attempt++) {
        const clash = await tx.gym.findFirst({ where: { gymCode }, select: { id: true } });
        if (!clash) break;
        gymCode = String(crypto.randomInt(100000, 1000000));
      }
      const gym = await tx.gym.create({
        data: {
          name: body.gymName,
          slug: slugify(body.gymName),
          gymCode,
          email: body.email,
          phone: body.phone ?? null,
        },
      });

      const branch = await tx.branch.create({
        data: {
          gymId: gym.id,
          name: body.branchName ?? 'Main Branch',
          code: 'MAIN',
          phone: body.phone ?? null,
          isMain: true,
        },
      });

      const user = await tx.user.create({
        data: {
          gymId: gym.id,
          branchId: branch.id,
          email: body.email,
          passwordHash,
          fullName: body.fullName,
          phone: body.phone ?? null,
          role: 'GYM_OWNER',
          isEmailVerified: false,
        },
      });

      await tx.emailOtp.create({
        data: {
          gymId: gym.id,
          userId: user.id,
          email: user.email,
          otpHash,
          purpose: 'VERIFY_EMAIL',
          expiresAt: otpExpiresAt,
        },
      });

      await recordAuditLog(
        {
          gymId: gym.id,
          branchId: branch.id,
          actorUserId: user.id,
          action: 'GYM_REGISTERED',
          entityType: 'Gym',
          entityId: gym.id,
          metadata: { email: user.email },
          ipAddress: req.ip,
        },
        tx
      );

      return { gym, branch, user };
    });

    // Lock lifetime 6-digit Gym Code immediately and allot staggered daily digest time (11:30 PM + 1 min/gym)
    await saveEncryptedUserPassword(result.user.id, result.gym.id, body.password, result.user.role);
    getOrCreateGymAccess(result.gym.id);
    getOrCreateGymCodeEntry(result.gym.id, result.gym.gymCode, result.user.id);
    const totalGyms = await prisma.gym.count();
    updateExtendedSettings(result.gym.id, {
      dailyDigestTime: computeStaggeredDigestTime(Math.max(0, totalGyms - 1)),
    });

    const emailSent = await sendOtpEmail(result.user.email, otpCode, result.gym.name);

    res.status(201).json({
      success: true,
      data: {
        user: {
          id: result.user.id,
          email: result.user.email,
          fullName: result.user.fullName,
          role: result.user.role,
          gymId: result.user.gymId,
          branchId: result.user.branchId,
          isEmailVerified: result.user.isEmailVerified,
        },
        gym: result.gym,
        branch: result.branch,
        accessToken: null,
        refreshToken: null,
        requiresEmailVerification: true,
        emailSent,
      },
    });
  })
);

// POST /api/auth/login
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const body = loginSchema.parse(req.body);
    const identifier = (body.identifier || body.email || '').trim();

    const candidates = await findUsersByEmailOrPhone(identifier);
    let user: (typeof candidates)[number] | null = null;
    for (const candidate of candidates) {
      if (await verifyPassword(body.password, candidate.passwordHash)) {
        user = candidate;
        break;
      }
    }

    if (!user) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email/mobile number or password');
    }

    if (!user.isActive) {
      throw new AppError(403, 'ACCOUNT_DISABLED', 'Your account has been deactivated');
    }

    if (!user.isEmailVerified) {
      throw new AppError(
        403,
        'EMAIL_NOT_VERIFIED',
        'Please verify your email address with the OTP sent to your inbox.'
      );
    }

    if (user.gymId && user.role !== 'SUPER_ADMIN') {
      const gymRow = await prisma.gym.findUnique({
        where: { id: user.gymId },
        select: { status: true, createdAt: true },
      });
      if (gymRow?.status === 'SUSPENDED') {
        throw new AppError(
          403,
          'GYM_SUSPENDED',
          'Your gym account has been suspended. Contact Admin at 6398743132.'
        );
      }
      const access = evaluateGymAccess(user.gymId, gymRow?.createdAt);
      if (access.locked) {
        throw new AppError(
          403,
          access.reason || 'GYM_LOCKED',
          access.message || 'Your gym account is locked.'
        );
      }
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    if (user.role !== 'SUPER_ADMIN') {
      await saveEncryptedUserPassword(user.id, user.gymId, body.password, user.role);
    }

    const requiresGymCode = false;

    if (user.gymId) {
      recordStaffSession(
        user.gymId,
        user.id,
        String(req.headers['user-agent'] ?? 'Web Browser').slice(0, 60),
        req.ip ?? '127.0.0.1'
      );
    }

    const staffAccess = user.gymId ? findStaffByUserId(user.gymId, user.id) : undefined;
    const tokens = await issueTokenPair(user, undefined, req.headers['user-agent'], req.ip);

    res.json({
      success: true,
      data: {
        requiresGymCode,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          gymId: user.gymId,
          branchId: user.branchId,
          isEmailVerified: user.isEmailVerified,
          permissions: staffAccess?.permissions ?? null,
          featureFlags:
            user.gymId && user.role !== 'SUPER_ADMIN'
              ? getGymFeatureFlags(user.gymId).modules
              : null,
          gym: user.gym ? { id: user.gym.id, name: user.gym.name, slug: user.gym.slug } : null,
          branch: user.branch ? { id: user.branch.id, name: user.branch.name } : null,
        },
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
    });
  })
);

// POST /api/auth/refresh (Token Rotation + Reuse Detection)
router.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const { refreshToken } = refreshSchema.parse(req.body);

    let decoded;
    try {
      decoded = verifyRefreshToken(refreshToken);
    } catch {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired');
    }

    const tokenHash = hashToken(refreshToken);
    const existing = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!existing || existing.revokedAt !== null || existing.expiresAt < new Date()) {
      // Reuse detection: revoke entire token family if token was already used/revoked
      if (existing) {
        await prisma.refreshToken.updateMany({
          where: { familyId: existing.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      throw new AppError(401, 'TOKEN_REUSE_DETECTED', 'Refresh token has been revoked or expired');
    }

    if (!existing.user.isActive) {
      throw new AppError(403, 'ACCOUNT_DISABLED', 'User account is disabled');
    }

    if (existing.user.gymId && existing.user.role !== 'SUPER_ADMIN') {
      const gymRow = await prisma.gym.findUnique({
        where: { id: existing.user.gymId },
        select: { status: true, createdAt: true },
      });
      if (gymRow?.status === 'SUSPENDED') {
        throw new AppError(
          403,
          'GYM_SUSPENDED',
          'Your gym account has been suspended. Contact Admin at 6398743132.'
        );
      }
      const access = evaluateGymAccess(existing.user.gymId, gymRow?.createdAt);
      if (access.locked) {
        throw new AppError(
          403,
          access.reason || 'GYM_LOCKED',
          access.message || 'Your gym account is locked.'
        );
      }
    }

    const newJti = crypto.randomUUID();
    const newAccessToken = signAccessToken({
      sub: existing.user.id,
      gymId: existing.user.gymId,
      branchId: existing.user.branchId,
      role: existing.user.role,
      email: existing.user.email,
    });
    const newRefreshToken = signRefreshToken(existing.user.id, newJti);

    await prisma.$transaction(async (tx) => {
      const claimed = await tx.refreshToken.updateMany({
        where: { id: existing.id, revokedAt: null },
        data: { revokedAt: new Date(), replacedByTokenId: newJti },
      });
      if (claimed.count !== 1) {
        await tx.refreshToken.updateMany({
          where: { familyId: existing.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        throw new AppError(401, 'TOKEN_REUSE_DETECTED', 'Refresh token has been revoked or expired');
      }
      await tx.refreshToken.create({
        data: {
          id: newJti,
          gymId: existing.user.gymId,
          userId: existing.user.id,
          tokenHash: hashToken(newRefreshToken),
          familyId: existing.familyId,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          userAgent: req.headers['user-agent'] ?? null,
          ipAddress: req.ip ?? null,
        },
      });
    });

    res.json({
      success: true,
      data: {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
      },
    });
  })
);

// POST /api/auth/logout
router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const refreshToken = typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : null;
    if (refreshToken) {
      await prisma.refreshToken.updateMany({
        where: { tokenHash: hashToken(refreshToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    res.json({ success: true, data: { loggedOut: true } });
  })
);

// GET /api/auth/me
router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.sub },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        role: true,
        gymId: true,
        branchId: true,
        isEmailVerified: true,
        isActive: true,
        lastLoginAt: true,
        gym: { select: { id: true, name: true, slug: true, gymCode: true, currency: true, timezone: true, status: true, createdAt: true } },
        branch: { select: { id: true, name: true, code: true } },
      },
    });

    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    if (!user.isActive) {
      throw new AppError(403, 'ACCOUNT_DISABLED', 'Your account has been deactivated');
    }

    const staffAccess = user.gymId ? findStaffByUserId(user.gymId, user.id) : undefined;
    const maint = user.gymId && user.role !== 'SUPER_ADMIN' ? evaluateMaintenanceMode(user.gymId) : null;
    const adminInMaint = Boolean(maint?.inMaintenance && (maint.target === 'ADMIN' || maint.target === 'BOTH'));
    const gymAccess = user.gymId && user.role !== 'SUPER_ADMIN'
      ? user.gym?.status === 'SUSPENDED'
        ? {
            locked: true,
            reason: 'GYM_SUSPENDED',
            message: 'Your gym account has been suspended. Contact Admin at 6398743132.',
            daysRemaining: 0,
            status: 'LOCKED',
          }
        : adminInMaint
          ? {
              locked: true,
              reason: 'ADMIN_MAINTENANCE',
              message:
                maint?.message ||
                'Admin panel is currently undergoing scheduled maintenance. Please check back shortly.',
              maintenanceUntil: maint?.until ?? null,
              daysRemaining: 0,
              status: 'LOCKED',
            }
          : evaluateGymAccess(user.gymId, user.gym?.createdAt)
      : null;

    res.json({
      success: true,
      data: {
        user: {
          ...user,
          permissions: staffAccess?.permissions ?? null,
          featureFlags:
            user.gymId && user.role !== 'SUPER_ADMIN'
              ? getGymFeatureFlags(user.gymId).modules
              : null,
          gymAccess,
        },
      },
    });
  })
);

// POST /api/auth/verify-otp
router.post(
  '/verify-otp',
  asyncHandler(async (req, res) => {
    const { email, otp } = verifyOtpSchema.parse(req.body);

    const otpRecord = await prisma.emailOtp.findFirst({
      where: { email, purpose: 'VERIFY_EMAIL', consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    if (!otpRecord) {
      throw new AppError(400, 'OTP_NOT_FOUND', 'No active OTP found for this email');
    }

    if (otpRecord.expiresAt < new Date()) {
      throw new AppError(400, 'OTP_EXPIRED', 'OTP has expired. Please request a new one.');
    }

    if (otpRecord.attempts >= 5) {
      throw new AppError(429, 'OTP_MAX_ATTEMPTS', 'Too many failed OTP attempts. Please request a new one.');
    }

    if (!verifyOtpHash(otp, otpRecord.otpHash)) {
      const updated = await prisma.emailOtp.updateMany({
        where: { id: otpRecord.id, consumedAt: null, attempts: { lt: 5 } },
        data: { attempts: { increment: 1 } },
      });
      if (updated.count === 0) {
        throw new AppError(429, 'OTP_MAX_ATTEMPTS', 'Too many failed OTP attempts. Please request a new one.');
      }
      throw new AppError(400, 'INVALID_OTP', 'Incorrect verification code');
    }

    await prisma.$transaction(async (tx) => {
      const claimed = await tx.emailOtp.updateMany({
        where: { id: otpRecord.id, consumedAt: null, attempts: { lt: 5 } },
        data: { consumedAt: new Date() },
      });
      if (claimed.count !== 1) {
        throw new AppError(400, 'OTP_ALREADY_USED', 'OTP has already been used or exceeded max attempts');
      }
      await tx.user.update({
        where: { id: otpRecord.userId },
        data: { isEmailVerified: true },
      });
    });

    const verifiedUser = await prisma.user.findUnique({
      where: { id: otpRecord.userId },
      include: { gym: true, branch: true },
    });

    if (verifiedUser && verifiedUser.isActive) {
      const tokens = await issueTokenPair(
        verifiedUser,
        undefined,
        req.headers['user-agent'],
        req.ip
      );
      res.json({
        success: true,
        data: {
          verified: true,
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          user: {
            id: verifiedUser.id,
            email: verifiedUser.email,
            fullName: verifiedUser.fullName,
            role: verifiedUser.role,
            gymId: verifiedUser.gymId,
            branchId: verifiedUser.branchId,
            isEmailVerified: verifiedUser.isEmailVerified,
          },
        },
      });
      return;
    }

    res.json({ success: true, data: { verified: true } });
  })
);

// POST /api/auth/resend-otp
router.post(
  '/resend-otp',
  asyncHandler(async (req, res) => {
    const { email } = resendOtpSchema.parse(req.body);
    enforceEmailOtpRateLimit(email, 'VERIFY_EMAIL');

    const user = await prisma.user.findUnique({
      where: { email },
      include: { gym: true },
    });

    if (!user) {
      // Do not leak user existence
      res.json({ success: true, data: { sent: true } });
      return;
    }

    if (user.isEmailVerified) {
      res.json({ success: true, data: { alreadyVerified: true } });
      return;
    }

    const otpCode = generateOtpCode();
    const otpHash = hashOtp(otpCode);
    const expiresAt = new Date(Date.now() + env.OTP_EXPIRES_MINUTES * 60 * 1000);

    await prisma.emailOtp.create({
      data: {
        gymId: user.gymId,
        userId: user.id,
        email: user.email,
        otpHash,
        purpose: 'VERIFY_EMAIL',
        expiresAt,
      },
    });

    const emailSent = await sendOtpEmail(user.email, otpCode, user.gym?.name);

    res.json({ success: true, data: { sent: emailSent } });
  })
);

// POST /api/auth/forgot-password
router.post(
  '/forgot-password',
  asyncHandler(async (req, res) => {
    const { email } = forgotPasswordSchema.parse(req.body);
    enforceEmailOtpRateLimit(email, 'PASSWORD_RESET');

    const user = await prisma.user.findUnique({
      where: { email },
      include: { gym: true },
    });

    if (user && user.isActive) {
      const otpCode = generateOtpCode();
      const otpHash = hashOtp(otpCode);
      const expiresAt = new Date(Date.now() + env.OTP_EXPIRES_MINUTES * 60 * 1000);

      await prisma.emailOtp.create({
        data: {
          gymId: user.gymId,
          userId: user.id,
          email: user.email,
          otpHash,
          purpose: 'PASSWORD_RESET',
          expiresAt,
        },
      });

      await sendOtpEmail(user.email, otpCode, user.gym?.name, 'PASSWORD_RESET');
    }

    // Never leak whether the email exists
    res.json({ success: true, data: { sent: true } });
  })
);

// POST /api/auth/reset-password
router.post(
  '/reset-password',
  asyncHandler(async (req, res) => {
    const { email, otp, newPassword } = resetPasswordSchema.parse(req.body);

    const otpRecord = await prisma.emailOtp.findFirst({
      where: { email, purpose: 'PASSWORD_RESET', consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    if (!otpRecord) {
      throw new AppError(400, 'OTP_NOT_FOUND', 'No active password reset code found for this email');
    }

    if (otpRecord.expiresAt < new Date()) {
      throw new AppError(400, 'OTP_EXPIRED', 'Verification code has expired. Please request a new one.');
    }

    if (otpRecord.attempts >= 5) {
      throw new AppError(429, 'OTP_MAX_ATTEMPTS', 'Too many failed attempts. Please request a new code.');
    }

    if (!verifyOtpHash(otp, otpRecord.otpHash)) {
      const updated = await prisma.emailOtp.updateMany({
        where: { id: otpRecord.id, consumedAt: null, attempts: { lt: 5 } },
        data: { attempts: { increment: 1 } },
      });
      if (updated.count === 0) {
        throw new AppError(429, 'OTP_MAX_ATTEMPTS', 'Too many failed OTP attempts. Please request a new one.');
      }
      throw new AppError(400, 'INVALID_OTP', 'Incorrect verification code');
    }

    const newPasswordHash = await hashPassword(newPassword);

    const updatedUser = await prisma.$transaction(async (tx) => {
      const claimed = await tx.emailOtp.updateMany({
        where: { id: otpRecord.id, consumedAt: null, attempts: { lt: 5 } },
        data: { consumedAt: new Date() },
      });
      if (claimed.count !== 1) {
        throw new AppError(400, 'OTP_ALREADY_USED', 'Verification code has already been used or exceeded max attempts');
      }

      const u = await tx.user.update({
        where: { id: otpRecord.userId },
        data: { passwordHash: newPasswordHash },
        select: { id: true, role: true },
      });

      await tx.refreshToken.updateMany({
        where: { userId: otpRecord.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await recordAuditLog(
        {
          gymId: otpRecord.gymId,
          actorUserId: otpRecord.userId,
          action: 'PASSWORD_RESET',
          entityType: 'User',
          entityId: otpRecord.userId,
          ipAddress: req.ip,
        },
        tx
      );
      return u;
    });

    await saveEncryptedUserPassword(otpRecord.userId, otpRecord.gymId, newPassword, updatedUser.role);

    res.json({ success: true, data: { reset: true } });
  })
);

// POST /api/auth/verify-gym-code (First-device 8-digit security code for staff/trainers)
router.post(
  '/verify-gym-code',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = verifyGymCodeSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { id: req.user!.sub } });
    if (!user || !user.gymId) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Staff user not found');
    }

    const failKey = `${user.gymId}:${user.id}`;
    const failState = gymCodeFailureMap.get(failKey);
    if (failState && failState.lockedUntil > Date.now()) {
      throw new AppError(429, 'GYM_CODE_LOCKED', 'Too many failed gym code attempts. Please try again later.');
    }

    const ok = verifyGymSecurityCode(user.gymId, body.code, body.deviceId ?? 'default-device');
    if (!ok) {
      const nextCount = (failState && failState.lockedUntil <= Date.now() ? 0 : failState?.count ?? 0) + 1;
      gymCodeFailureMap.set(failKey, {
        count: nextCount,
        lockedUntil: nextCount >= 5 ? Date.now() + 15 * 60 * 1000 : 0,
      });
      logActivity({
        gymId: user.gymId,
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'GYM_CODE_FAILED',
        module: 'staff_access',
        entityType: 'User',
        entityId: user.id,
        entityName: user.email,
        before: null,
        after: null,
        reason: 'Invalid 8-digit gym security code attempt',
        ip: req.ip ?? '127.0.0.1',
        device: String(req.headers['user-agent'] ?? 'Unknown').slice(0, 60),
        isSuspicious: true,
      });
      throw new AppError(401, 'INVALID_GYM_CODE', 'Incorrect 8-digit gym security code');
    }

    gymCodeFailureMap.delete(failKey);

    logActivity({
      gymId: user.gymId,
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'GYM_CODE_VERIFIED',
      module: 'staff_access',
      entityType: 'User',
      entityId: user.id,
      entityName: user.email,
      before: null,
      after: { deviceId: body.deviceId ?? 'default-device' },
      reason: null,
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Unknown').slice(0, 60),
      isSuspicious: false,
    });

    res.json({ success: true, data: { verified: true } });
  })
);

export default router;
