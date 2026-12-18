import crypto from 'node:crypto';
import fs from 'node:fs';
import { Router } from 'express';
import { z } from 'zod';
import { createBackupSnapshot, listBackups, resolveSafeBackupPath } from '../lib/backup-service';
import { listEnquiries, listExpenses, listTrainers, purgeGymFromDashboardStore } from '../lib/dashboard-store';
import {
  buildTotpUri,
  generateRecoveryCodes,
  generateTotpSecret,
  verifyTotp,
} from '../lib/gym-code-crypto';
import { purgeGymFromLuxuryStore, listActivityLogs, listSpendEntries } from '../lib/luxury-store';
import { listAllGymWebsites, purgeWebsiteDataForGym, setWebsiteEditUnlocked } from '../lib/website-store';
import { prisma } from '../lib/prisma';
import { getDecryptedUserPasswords, saveEncryptedUserPassword } from '../lib/password-vault';
import {
  deleteWebsiteArchive,
  evaluateGymAccess,
  evaluateMaintenanceMode,
  listWebsiteArchives,
  purgeGymAccessData,
  updateGymAccess,
} from '../lib/gym-access-store';
import {
  ALL_FEATURE_MODULES,
  buildFeatureTemplate,
  findGymIdByPlainCode,
  findSuperAdminByEmail,
  findSuperAdminById,
  getGymFeatureFlags,
  getOrCreateGymCodeEntry,
  getPlatformSettings,
  listImageEvents,
  listMailLogs,
  listProblems,
  listSuperAdminAuditLogs,
  purgeExpiredMailLogs,
  purgeGymFromSuperadminStore,
  recordSuperAdminAudit,
  reopenProblem,
  resolveProblem,
  revealGymCodeForSuperAdmin,
  updateGymFeatureFlags,
  updatePlatformSettings,
  updateSuperAdminRecord,
} from '../lib/superadmin-store';
import {
  requireRecentReauth,
  requireSuperAdmin,
  signSuperAdminToken,
} from '../middleware/superadmin-auth';
import { authRateLimiter } from '../middleware/security';
import { AppError, asyncHandler } from '../utils/errors';
import { resolveIstDateRange } from '../utils/ist-date';
import { signAccessToken } from '../utils/jwt';
import { hashPassword, verifyPassword } from '../utils/password';

const router = Router();

// =============================================================================
// Super Admin Auth & 2FA
// =============================================================================
router.post(
  '/auth/login',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        email: z.string().email().toLowerCase(),
        password: z.string().min(1),
        totpCode: z.string().optional(),
      })
      .parse(req.body);

    const admin = findSuperAdminByEmail(body.email);
    if (!admin) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid Super Admin credentials');
    }

    if (admin.lockedUntil && new Date(admin.lockedUntil).getTime() > Date.now()) {
      throw new AppError(429, 'ACCOUNT_LOCKED', 'Too many failed attempts. Try again later.');
    }

    const ok = await verifyPassword(body.password, admin.passwordHash);
    if (!ok) {
      const fails = admin.failedAttempts + 1;
      updateSuperAdminRecord(admin.id, {
        failedAttempts: fails,
        lockedUntil: fails >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null,
      });
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid Super Admin credentials');
    }

    const settings = getPlatformSettings();
    if (settings.enforce2FA && !admin.totpEnabled) {
      throw new AppError(
        403,
        'TOTP_SETUP_REQUIRED',
        '2FA is enforced by platform settings. Enable authenticator 2FA before logging in.'
      );
    }
    if (admin.totpEnabled) {
      if (!admin.totpSecret) {
        throw new AppError(403, '2FA_REQUIRED', '2FA is enforced by platform settings');
      }
      if (!body.totpCode) {
        return res.json({
          success: true,
          data: { requires2FA: true, mustChangePassword: admin.mustChangePassword },
        });
      }
      const totpOk = verifyTotp(admin.totpSecret, body.totpCode);
      if (!totpOk) {
        const fails = admin.failedAttempts + 1;
        updateSuperAdminRecord(admin.id, {
          failedAttempts: fails,
          lockedUntil: fails >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null,
        });
        throw new AppError(401, 'INVALID_2FA', 'Invalid 2FA authenticator code');
      }
    }

    updateSuperAdminRecord(admin.id, {
      failedAttempts: 0,
      lockedUntil: null,
      lastLoginAt: new Date().toISOString(),
    });

    const token = signSuperAdminToken({
      sub: admin.id,
      email: admin.email,
      reauthAt: Date.now(),
    });

    recordSuperAdminAudit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: 'SUPERADMIN_LOGIN',
      targetGymId: null,
      before: null,
      after: { totpEnabled: admin.totpEnabled },
      ip: req.ip ?? '127.0.0.1',
    });

    res.json({
      success: true,
      data: {
        accessToken: token,
        user: {
          id: admin.id,
          email: admin.email,
          mustChangePassword: admin.mustChangePassword,
          totpEnabled: admin.totpEnabled,
        },
      },
    });
  })
);

router.use(requireSuperAdmin);

router.get(
  '/auth/me',
  asyncHandler(async (req, res) => {
    const admin = findSuperAdminById(req.superAdmin!.sub);
    if (!admin) throw new AppError(404, 'NOT_FOUND', 'Super Admin not found');
    res.json({
      success: true,
      data: {
        user: {
          id: admin.id,
          email: admin.email,
          mustChangePassword: admin.mustChangePassword,
          totpEnabled: admin.totpEnabled,
          lastLoginAt: admin.lastLoginAt,
        },
      },
    });
  })
);

router.post(
  '/auth/change-password',
  requireRecentReauth(10),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        currentPassword: z.string().min(1),
        newPassword: z.string().min(12, 'Password must be at least 12 characters').max(128),
      })
      .parse(req.body);

    const bootstrapPass = process.env.SUPERADMIN_PASSWORD;
    if (bootstrapPass && body.newPassword === bootstrapPass) {
      throw new AppError(400, 'WEAK_PASSWORD', 'Bootstrap password cannot be used as permanent password');
    }
    if (!/[A-Z]/.test(body.newPassword) || !/[a-z]/.test(body.newPassword) || !/\d/.test(body.newPassword)) {
      throw new AppError(400, 'WEAK_PASSWORD', 'Password must contain uppercase, lowercase, and numbers');
    }

    const admin = findSuperAdminById(req.superAdmin!.sub);
    if (!admin || !(await verifyPassword(body.currentPassword, admin.passwordHash))) {
      throw new AppError(401, 'INVALID_PASSWORD', 'Current password is incorrect');
    }

    const newHash = await hashPassword(body.newPassword);
    updateSuperAdminRecord(admin.id, { passwordHash: newHash, mustChangePassword: false });

    recordSuperAdminAudit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: 'SUPERADMIN_PASSWORD_CHANGED',
      targetGymId: null,
      before: null,
      after: { mustChangePassword: false },
      ip: req.ip ?? '127.0.0.1',
    });

    res.json({ success: true, data: { updated: true } });
  })
);

router.post(
  '/auth/setup-2fa',
  authRateLimiter,
  requireRecentReauth(10),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        currentPassword: z.string().min(1),
        totpCode: z.string().optional(),
      })
      .parse(req.body ?? {});

    const admin = findSuperAdminById(req.superAdmin!.sub);
    if (!admin) throw new AppError(404, 'NOT_FOUND', 'Super Admin not found');
    if (!(await verifyPassword(body.currentPassword, admin.passwordHash))) {
      throw new AppError(401, 'INVALID_PASSWORD', 'Current password is incorrect');
    }
    if (admin.totpEnabled && admin.totpSecret) {
      if (!body.totpCode || !verifyTotp(admin.totpSecret, body.totpCode)) {
        throw new AppError(401, 'INVALID_2FA', 'Valid 2FA code required to reconfigure 2FA');
      }
    }

    const secret = generateTotpSecret();
    const recoveryCodes = generateRecoveryCodes(8);
    const recoveryHashes = recoveryCodes.map((c) => crypto.createHash('sha256').update(c).digest('hex'));

    updateSuperAdminRecord(admin.id, {
      totpSecret: secret,
      recoveryCodeHashes: recoveryHashes,
    });

    res.json({
      success: true,
      data: {
        secret,
        otpauthUri: buildTotpUri(admin.email, secret),
        recoveryCodes,
      },
    });
  })
);

router.post(
  '/auth/verify-2fa',
  authRateLimiter,
  requireRecentReauth(10),
  asyncHandler(async (req, res) => {
    const { code } = z.object({ code: z.string().regex(/^\d{6}$/) }).parse(req.body);
    const admin = findSuperAdminById(req.superAdmin!.sub);
    if (!admin?.totpSecret) throw new AppError(400, 'NO_2FA_SECRET', 'Run setup-2fa first');
    if (!verifyTotp(admin.totpSecret, code)) {
      throw new AppError(400, 'INVALID_2FA', 'Invalid 6-digit authenticator code');
    }
    updateSuperAdminRecord(admin.id, { totpEnabled: true });
    recordSuperAdminAudit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: 'SUPERADMIN_2FA_ENABLED',
      targetGymId: null,
      before: null,
      after: { totpEnabled: true },
      ip: req.ip ?? '127.0.0.1',
    });
    res.json({ success: true, data: { totpEnabled: true } });
  })
);

router.post(
  '/auth/reauth',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        password: z.string().min(1),
        totpCode: z.string().optional(),
      })
      .parse(req.body);
    const admin = findSuperAdminById(req.superAdmin!.sub);
    if (!admin) {
      throw new AppError(401, 'INVALID_PASSWORD', 'Password verification failed');
    }
    if (admin.lockedUntil && new Date(admin.lockedUntil).getTime() > Date.now()) {
      throw new AppError(429, 'ACCOUNT_LOCKED', 'Too many failed attempts. Try again later.');
    }
    if (!(await verifyPassword(body.password, admin.passwordHash))) {
      const fails = admin.failedAttempts + 1;
      updateSuperAdminRecord(admin.id, {
        failedAttempts: fails,
        lockedUntil: fails >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null,
      });
      throw new AppError(401, 'INVALID_PASSWORD', 'Password verification failed');
    }
    if (admin.totpEnabled && admin.totpSecret) {
      if (!body.totpCode || !verifyTotp(admin.totpSecret, body.totpCode)) {
        const fails = admin.failedAttempts + 1;
        updateSuperAdminRecord(admin.id, {
          failedAttempts: fails,
          lockedUntil: fails >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null,
        });
        throw new AppError(401, 'INVALID_2FA', 'Valid 2FA code required');
      }
    }
    if (admin.failedAttempts > 0 || admin.lockedUntil) {
      updateSuperAdminRecord(admin.id, { failedAttempts: 0, lockedUntil: null });
    }
    const token = signSuperAdminToken({
      sub: admin.id,
      email: admin.email,
      reauthAt: Date.now(),
    });
    res.json({ success: true, data: { accessToken: token, reauthAt: Date.now() } });
  })
);

// =============================================================================
// Overview & Global DateRangeFilter
// =============================================================================
router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const range = resolveIstDateRange({
      preset: typeof req.query.preset === 'string' ? req.query.preset : 'this_month',
      from: typeof req.query.from === 'string' ? req.query.from : undefined,
      to: typeof req.query.to === 'string' ? req.query.to : undefined,
    });

    const [gyms, members, users, payments] = await Promise.all([
      prisma.gym.findMany(),
      prisma.member.findMany({ where: { status: { not: 'ARCHIVED' } } }),
      prisma.user.findMany({ where: { role: { in: ['BRANCH_MANAGER', 'RECEPTIONIST', 'TRAINER', 'ACCOUNTANT'] } } }),
      prisma.payment.findMany({
        where: { status: 'COMPLETED', paidAt: { gte: range.from, lte: range.to } },
      }),
    ]);

    const activeGyms = gyms.filter((g) => g.status === 'ACTIVE').length;
    const suspendedGyms = gyms.filter((g) => g.status === 'SUSPENDED').length;
    const newGyms = gyms.filter(
      (g) => new Date(g.createdAt) >= range.from && new Date(g.createdAt) <= range.to
    ).length;
    const platformCollection = payments.reduce((s, p) => s + Number(p.amount) - Number(p.refundedAmount ?? 0), 0);

    const settings = getPlatformSettings();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const mailLogs = listMailLogs();
    const emailsToday = mailLogs.filter((m) => new Date(m.sentAt) >= todayStart).length;
    const { backups, lastBackupAt } = listBackups();

    const topGyms = gyms
      .map((g) => ({
        id: g.id,
        name: g.name,
        members: members.filter((m) => m.gymId === g.id).length,
      }))
      .sort((a, b) => b.members - a.members)
      .slice(0, 10);

    const estimatedDbMb = Number(((members.length * 0.08 + payments.length * 0.03 + gyms.length * 0.5) || 1.2).toFixed(2));
    const storagePct = Math.min(100, Number(((estimatedDbMb / (settings.neonPlanLimitGb * 1024)) * 100).toFixed(1)));

    const alerts: Array<{ severity: 'HIGH' | 'MEDIUM'; message: string }> = [];
    if (storagePct >= settings.storageWarningPct) {
      alerts.push({ severity: 'HIGH', message: `Database storage usage at ${storagePct}%` });
    }
    if (emailsToday >= settings.mailDailyQuota * 0.8) {
      alerts.push({ severity: 'MEDIUM', message: `Mail quota at ${emailsToday} / ${settings.mailDailyQuota}` });
    }
    if (!lastBackupAt) {
      alerts.push({ severity: 'MEDIUM', message: 'No platform backup snapshot recorded yet' });
    }

    res.json({
      success: true,
      data: {
        kpis: {
          totalGyms: gyms.length,
          activeGyms,
          suspendedGyms,
          newGyms,
          totalMembers: members.length,
          totalStaffAndTrainers: users.length,
          platformCollection,
          storageUsedPct: storagePct,
          emailsToday,
          mailDailyQuota: settings.mailDailyQuota,
          backupsCount: backups.length,
          lastBackupAt,
        },
        charts: {
          topGyms,
        },
        alerts,
      },
    });
  })
);

// =============================================================================
// Gyms & Gym Owners & Impersonation
// =============================================================================
router.get(
  '/gyms',
  asyncHandler(async (_req, res) => {
    const [gyms, members, users] = await Promise.all([
      prisma.gym.findMany({ orderBy: { createdAt: 'desc' } }),
      prisma.member.findMany({ where: { status: { not: 'ARCHIVED' } } }),
      prisma.user.findMany(),
    ]);

    const rows = gyms.map((g) => {
      const codeEntry = getOrCreateGymCodeEntry(g.id, g.gymCode);
      const gymMembers = members.filter((m) => m.gymId === g.id);
      const owner = users.find((u) => u.gymId === g.id && u.role === 'GYM_OWNER');
      const staffCount = users.filter(
        (u) => u.gymId === g.id && ['BRANCH_MANAGER', 'RECEPTIONIST', 'ACCOUNTANT'].includes(u.role)
      ).length;
      const trainerCount = listTrainers(g.id).length;
      return {
        id: g.id,
        name: g.name,
        slug: g.slug,
        city: g.city,
        status: g.status,
        createdAt: g.createdAt,
        gymCodeMasked: '••••••',
        gymCodeGeneratedAt: codeEntry.generatedAt,
        owner: owner
          ? { id: owner.id, fullName: owner.fullName, email: owner.email, phone: owner.phone, lastLoginAt: owner.lastLoginAt }
          : null,
        totalMembers: gymMembers.length,
        activeMembers: gymMembers.filter((m) => m.status === 'ACTIVE').length,
        inactiveMembers: gymMembers.filter((m) => m.status !== 'ACTIVE').length,
        staffCount,
        trainerCount,
        features: getGymFeatureFlags(g.id),
      };
    });

    res.json({ success: true, data: { gyms: rows } });
  })
);

router.get(
  '/gyms/:id',
  asyncHandler(async (req, res) => {
    const gymId = String(req.params.id);
    const gym = await prisma.gym.findUnique({ where: { id: gymId } });
    if (!gym) throw new AppError(404, 'GYM_NOT_FOUND', 'Gym not found');

    const [members, users, invoices, payments] = await Promise.all([
      prisma.member.findMany({ where: { gymId }, orderBy: { joinedAt: 'desc' } }),
      prisma.user.findMany({ where: { gymId }, select: { id: true, fullName: true, email: true, phone: true, role: true, isActive: true, lastLoginAt: true } }),
      prisma.invoice.findMany({ where: { gymId }, orderBy: { issuedAt: 'desc' }, take: 50 }),
      prisma.payment.findMany({ where: { gymId }, orderBy: { paidAt: 'desc' }, take: 50 }),
    ]);

    res.json({
      success: true,
      data: {
        gym,
        gymCodeMasked: '••••••',
        members,
        users,
        trainers: listTrainers(gymId),
        invoices,
        payments,
        spends: listSpendEntries(gymId),
        expenses: listExpenses(gymId),
        enquiries: listEnquiries(gymId),
        activity: listActivityLogs(gymId).logs.slice(0, 50),
        features: getGymFeatureFlags(gymId),
      },
    });
  })
);

router.post(
  '/gyms/:id/reveal-code',
  requireRecentReauth(10),
  asyncHandler(async (req, res) => {
    const gymId = String(req.params.id);
    const gym = await prisma.gym.findUnique({ where: { id: gymId } });
    if (!gym) throw new AppError(404, 'GYM_NOT_FOUND', 'Gym not found');
    getOrCreateGymCodeEntry(gymId, gym.gymCode);
    const plainCode = revealGymCodeForSuperAdmin(gymId);

    recordSuperAdminAudit({
      actorId: req.superAdmin!.sub,
      actorEmail: req.superAdmin!.email,
      action: 'GYM_CODE_REVEALED',
      targetGymId: gymId,
      before: null,
      after: { revealed: true },
      ip: req.ip ?? '127.0.0.1',
    });

    res.json({ success: true, data: { gymId, gymCode: plainCode } });
  })
);

router.post(
  '/gyms/:id/status',
  requireRecentReauth(10),
  asyncHandler(async (req, res) => {
    const gymId = String(req.params.id);
    const { status } = z.object({ status: z.enum(['ACTIVE', 'SUSPENDED', 'TRIAL']) }).parse(req.body);
    const existing = await prisma.gym.findUnique({ where: { id: gymId } });
    if (!existing) throw new AppError(404, 'GYM_NOT_FOUND', 'Gym not found');

    const updated = await prisma.gym.update({ where: { id: gymId }, data: { status } });
    recordSuperAdminAudit({
      actorId: req.superAdmin!.sub,
      actorEmail: req.superAdmin!.email,
      action: 'GYM_STATUS_UPDATED',
      targetGymId: gymId,
      before: { status: existing.status },
      after: { status },
      ip: req.ip ?? '127.0.0.1',
    });

    res.json({ success: true, data: { gym: updated } });
  })
);

router.post(
  '/gyms/:id/impersonate',
  requireRecentReauth(10),
  asyncHandler(async (req, res) => {
    const gymId = String(req.params.id);
    const owner = await prisma.user.findFirst({ where: { gymId, role: 'GYM_OWNER' } });
    if (!owner) throw new AppError(404, 'OWNER_NOT_FOUND', 'Gym owner not found');
    if (!owner.isActive) {
      throw new AppError(403, 'ACCOUNT_DISABLED', 'Gym owner account is deactivated');
    }

    const impersonationToken = signAccessToken({
      sub: owner.id,
      gymId: owner.gymId,
      branchId: owner.branchId,
      role: owner.role,
      email: owner.email,
    });

    recordSuperAdminAudit({
      actorId: req.superAdmin!.sub,
      actorEmail: req.superAdmin!.email,
      action: 'GYM_OWNER_IMPERSONATED',
      targetGymId: gymId,
      before: null,
      after: { ownerEmail: owner.email, readOnlyRecommended: true },
      ip: req.ip ?? '127.0.0.1',
    });

    res.json({
      success: true,
      data: {
        accessToken: impersonationToken,
        owner: { id: owner.id, email: owner.email, fullName: owner.fullName, gymId: owner.gymId },
      },
    });
  })
);

// DELETE /api/superadmin/gyms/:id/permanent (requires recent re-auth + confirm: "DELETE")
router.delete(
  '/gyms/:id/permanent',
  requireRecentReauth(10),
  asyncHandler(async (req, res) => {
    const gymId = String(req.params.id);
    const { confirm } = z
      .object({
        confirm: z.string().min(1),
      })
      .parse(req.body ?? {});

    if (confirm !== 'DELETE') {
      throw new AppError(400, 'CONFIRMATION_REQUIRED', 'Please type "DELETE" to permanently delete this gym');
    }

    const existing = await prisma.gym.findUnique({ where: { id: gymId } });
    if (!existing) throw new AppError(404, 'GYM_NOT_FOUND', 'Gym not found');

    await prisma.$transaction(async (tx) => {
      await tx.payment.deleteMany({ where: { gymId } });
      await tx.invoice.deleteMany({ where: { gymId } });
      await tx.memberMembership.deleteMany({ where: { gymId } });
      await tx.member.deleteMany({ where: { gymId } });
      await tx.membershipPlan.deleteMany({ where: { gymId } });
      await tx.refreshToken.deleteMany({ where: { gymId } });
      await tx.emailOtp.deleteMany({ where: { gymId } });
      await tx.auditLog.deleteMany({ where: { gymId } });
      await tx.gymAccessControl.deleteMany({ where: { gymId } });
      await tx.gymCodeRecord.deleteMany({ where: { gymId } });
      await tx.gymFeatureFlag.deleteMany({ where: { gymId } });
      await tx.mailLog.deleteMany({ where: { gymId } });
      await tx.websiteArchive.deleteMany({ where: { gymId } });
      await tx.userPasswordVault.deleteMany({ where: { gymId } });
      await tx.user.deleteMany({ where: { gymId } });
      await tx.branch.deleteMany({ where: { gymId } });
      await tx.gym.delete({ where: { id: gymId } });
    });

    purgeGymFromLuxuryStore(gymId);
    purgeGymFromDashboardStore(gymId);
    purgeGymFromSuperadminStore(gymId);
    purgeWebsiteDataForGym(gymId);
    purgeGymAccessData(gymId);

    recordSuperAdminAudit({
      actorId: req.superAdmin!.sub,
      actorEmail: req.superAdmin!.email,
      action: 'GYM_PERMANENTLY_DELETED',
      targetGymId: gymId,
      before: { name: existing.name, slug: existing.slug, email: existing.email },
      after: { deleted: true },
      ip: req.ip ?? '127.0.0.1',
    });

    res.json({ success: true, data: { deleted: true, gymId, gymName: existing.name } });
  })
);

router.get(
  '/owners',
  asyncHandler(async (_req, res) => {
    const owners = await prisma.user.findMany({
      where: { role: 'GYM_OWNER' },
      include: { gym: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json({
      success: true,
      data: {
        owners: owners.map((o) => ({
          id: o.id,
          fullName: o.fullName,
          email: o.email,
          phone: o.phone,
          isActive: o.isActive,
          createdAt: o.createdAt,
          lastLoginAt: o.lastLoginAt,
          gym: o.gym ? { id: o.gym.id, name: o.gym.name, status: o.gym.status } : null,
          gymCodeMasked: '••••••',
        })),
      },
    });
  })
);

// =============================================================================
// Universal Cross-Tenant Search (supports 6-digit blind-index Gym Code)
// =============================================================================
router.get(
  '/search',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q ?? '').trim();
    if (!q) return res.json({ success: true, data: { gyms: [], owners: [], members: [], staff: [] } });

    const matchedGymIdByCode = /^\d{6}$/.test(q) ? findGymIdByPlainCode(q) : null;
    const ql = q.toLowerCase();
    const digits = q.replace(/\D/g, '');

    const [allGyms, allUsers, allMembers] = await Promise.all([
      prisma.gym.findMany(),
      prisma.user.findMany({ include: { gym: { select: { id: true, name: true } } } }),
      prisma.member.findMany({ include: { gym: { select: { id: true, name: true } } } }),
    ]);

    const gyms = allGyms.filter(
      (g) => g.id === matchedGymIdByCode || g.name.toLowerCase().includes(ql) || g.slug.toLowerCase().includes(ql)
    );
    const owners = allUsers.filter(
      (u) =>
        u.role === 'GYM_OWNER' &&
        (u.fullName.toLowerCase().includes(ql) ||
          u.email.toLowerCase().includes(ql) ||
          (u.phone && digits && u.phone.replace(/\D/g, '').includes(digits)))
    );
    const staff = allUsers.filter(
      (u) =>
        ['BRANCH_MANAGER', 'RECEPTIONIST', 'TRAINER', 'ACCOUNTANT'].includes(u.role) &&
        (u.fullName.toLowerCase().includes(ql) ||
          u.email.toLowerCase().includes(ql) ||
          (u.phone && digits && u.phone.replace(/\D/g, '').includes(digits)))
    );
    const members = allMembers
      .filter(
        (m) =>
          m.fullName.toLowerCase().includes(ql) ||
          m.memberCode.toLowerCase().includes(ql) ||
          (m.email && m.email.toLowerCase().includes(ql)) ||
          (digits && m.phone.replace(/\D/g, '').includes(digits))
      )
      .slice(0, 30);

    recordSuperAdminAudit({
      actorId: req.superAdmin!.sub,
      actorEmail: req.superAdmin!.email,
      action: 'UNIVERSAL_SEARCH',
      targetGymId: matchedGymIdByCode,
      before: null,
      after: { query: q, hits: gyms.length + owners.length + members.length + staff.length },
      ip: req.ip ?? '127.0.0.1',
    });

    res.json({ success: true, data: { gyms, owners, members, staff } });
  })
);

// =============================================================================
// Feature Control & Gym Websites Overview
// =============================================================================
router.get(
  '/websites',
  asyncHandler(async (_req, res) => {
    const [gyms, configs] = await Promise.all([
      prisma.gym.findMany({ select: { id: true, name: true, slug: true, status: true } }),
      Promise.resolve(listAllGymWebsites()),
    ]);
    const cfgMap = new Map(configs.map((c) => [c.gymId, c]));
    const sites = gyms.map((g) => {
      const c = cfgMap.get(g.id);
      const flags = getGymFeatureFlags(g.id);
      return {
        gymId: g.id,
        gymName: g.name,
        slug: g.slug,
        websiteEnabled: flags.modules.websiteBuilder !== false,
        templateId: c?.templateId ?? 'dark-athletic',
        isPublished: c?.isPublished ?? false,
        editUnlockedAfterPublish: c?.editUnlockedAfterPublish ?? false,
        isLocked: Boolean(c?.isPublished && !c?.editUnlockedAfterPublish),
        customDomain: c?.customDomain ?? null,
        publishedAt: c?.publishedAt ?? null,
        publicUrl: `/site/${g.slug}`,
      };
    });
    res.json({ success: true, data: { sites } });
  })
);

router.put(
  '/websites/:gymId/edit-access',
  asyncHandler(async (req, res) => {
    const gymId = String(req.params.gymId);
    const { allowEditAfterPublish } = z.object({ allowEditAfterPublish: z.boolean() }).parse(req.body);
    const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { id: true, name: true } });
    if (!gym) throw new AppError(404, 'GYM_NOT_FOUND', 'Gym not found');

    const updated = setWebsiteEditUnlocked(gymId, allowEditAfterPublish, gym.name);
    recordSuperAdminAudit({
      actorId: req.superAdmin!.sub,
      actorEmail: req.superAdmin!.email,
      action: allowEditAfterPublish ? 'WEBSITE_EDIT_UNLOCKED' : 'WEBSITE_EDIT_LOCKED',
      targetGymId: gymId,
      before: { editUnlockedAfterPublish: !allowEditAfterPublish },
      after: { editUnlockedAfterPublish: allowEditAfterPublish },
      ip: req.ip ?? '127.0.0.1',
    });

    res.json({
      success: true,
      data: {
        gymId,
        editUnlockedAfterPublish: Boolean(updated.editUnlockedAfterPublish),
        isLocked: Boolean(updated.isPublished && !updated.editUnlockedAfterPublish),
      },
    });
  })
);

router.get(
  '/features/:gymId',
  asyncHandler(async (req, res) => {
    const gymId = String(req.params.gymId);
    res.json({
      success: true,
      data: {
        features: getGymFeatureFlags(gymId),
        allModules: ALL_FEATURE_MODULES,
      },
    });
  })
);

router.put(
  '/features/:gymId',
  asyncHandler(async (req, res) => {
    const gymId = String(req.params.gymId);
    const body = z
      .object({
        planTemplate: z.enum(['Basic', 'Pro', 'Premium', 'Custom']).optional(),
        modules: z.record(z.boolean()).optional(),
        limits: z
          .object({
            maxMembers: z.coerce.number().int().min(1).optional(),
            maxStaff: z.coerce.number().int().min(1).optional(),
            maxStorageMb: z.coerce.number().int().min(10).optional(),
            maxEmailsPerDay: z.coerce.number().int().min(1).optional(),
          })
          .optional(),
        expiresAt: z.string().nullable().optional(),
      })
      .parse(req.body);

    const before = getGymFeatureFlags(gymId);
    const nextModules =
      body.planTemplate && body.planTemplate !== 'Custom' && !body.modules
        ? buildFeatureTemplate(body.planTemplate)
        : body.modules;

    const updated = updateGymFeatureFlags(gymId, {
      ...(body.planTemplate ? { planTemplate: body.planTemplate } : {}),
      ...(nextModules ? { modules: nextModules } : {}),
      ...(body.limits ? { limits: { ...before.limits, ...body.limits } } : {}),
      ...(body.expiresAt !== undefined ? { expiresAt: body.expiresAt } : {}),
    });

    recordSuperAdminAudit({
      actorId: req.superAdmin!.sub,
      actorEmail: req.superAdmin!.email,
      action: 'FEATURE_FLAGS_UPDATED',
      targetGymId: gymId,
      before: { planTemplate: before.planTemplate, modules: before.modules },
      after: { planTemplate: updated.planTemplate, modules: updated.modules },
      ip: req.ip ?? '127.0.0.1',
    });

    res.json({ success: true, data: { features: updated } });
  })
);

// =============================================================================
// Storage, Backups, Mail Center, Audit Log & Settings
// =============================================================================
router.get(
  '/storage',
  asyncHandler(async (req, res) => {
    const from = typeof req.query.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.from) ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.to) ? req.query.to : undefined;
    const gymFilterId = typeof req.query.gymId === 'string' && req.query.gymId ? req.query.gymId : undefined;

    const [gyms, members, payments] = await Promise.all([
      prisma.gym.findMany(),
      prisma.member.findMany(),
      prisma.payment.findMany(),
    ]);
    const gymMap = new Map(gyms.map((g) => [g.id, g]));
    const settings = getPlatformSettings();
    const perGym = gyms.map((g) => {
      const mCount = members.filter((m) => m.gymId === g.id).length;
      const pCount = payments.filter((p) => p.gymId === g.id).length;
      const photosCount = members.filter((m) => m.gymId === g.id && Boolean(m.photoUrl)).length;
      return {
        gymId: g.id,
        gymName: g.name,
        gymCode: g.gymCode ?? null,
        membersCount: mCount,
        paymentsCount: pCount,
        photosCount,
        estimatedDbMb: Number((mCount * 0.08 + pCount * 0.03 + 0.4).toFixed(2)),
        estimatedMediaMb: Number((photosCount * 0.25).toFixed(2)),
      };
    });
    const totalDbMb = perGym.reduce((s, g) => s + g.estimatedDbMb, 0);
    const totalMediaMb = perGym.reduce((s, g) => s + g.estimatedMediaMb, 0);

    const fromMs = from ? new Date(`${from}T00:00:00.000+05:30`).getTime() : null;
    const toMs = to ? new Date(`${to}T23:59:59.999+05:30`).getTime() : null;
    const membersAdded = members
      .filter((m) => {
        if (gymFilterId && m.gymId !== gymFilterId) return false;
        const ms = new Date(m.createdAt || m.joinedAt).getTime();
        if (fromMs !== null && ms < fromMs) return false;
        if (toMs !== null && ms > toMs) return false;
        return true;
      })
      .sort((a, b) => new Date(b.createdAt || b.joinedAt).getTime() - new Date(a.createdAt || a.joinedAt).getTime())
      .map((m) => {
        const g = gymMap.get(m.gymId);
        return {
          id: m.id,
          fullName: m.fullName,
          phone: m.phone,
          photoUrl: m.photoUrl ?? null,
          gymId: m.gymId,
          gymName: g?.name || 'Gym',
          gymCode: g?.gymCode ?? null,
          createdAt: new Date(m.createdAt || m.joinedAt).toISOString(),
        };
      });

    const imageEvents = listImageEvents({ gymId: gymFilterId, from, to });

    const dailyMap = new Map<string, { date: string; newMembers: number; imagesAdded: number; imagesDeleted: number }>();
    const toIstDateKey = (iso: string) => {
      const d = new Date(new Date(iso).getTime() + 330 * 60 * 1000);
      return d.toISOString().slice(0, 10);
    };
    for (const m of membersAdded) {
      const key = toIstDateKey(m.createdAt);
      const cur = dailyMap.get(key) || { date: key, newMembers: 0, imagesAdded: 0, imagesDeleted: 0 };
      cur.newMembers += 1;
      dailyMap.set(key, cur);
    }
    for (const ev of imageEvents) {
      const key = toIstDateKey(ev.createdAt);
      const cur = dailyMap.get(key) || { date: key, newMembers: 0, imagesAdded: 0, imagesDeleted: 0 };
      if (ev.action === 'added') cur.imagesAdded += 1;
      else cur.imagesDeleted += 1;
      dailyMap.set(key, cur);
    }
    const dailySummary = Array.from(dailyMap.values()).sort((a, b) => b.date.localeCompare(a.date));

    res.json({
      success: true,
      data: {
        neon: {
          limitGb: settings.neonPlanLimitGb,
          usedMb: Number(totalDbMb.toFixed(2)),
          usedPct: Math.min(100, Number(((totalDbMb / (settings.neonPlanLimitGb * 1024)) * 100).toFixed(1))),
        },
        cloudinary: {
          limitGb: settings.cloudinaryPlanLimitGb,
          usedMb: Number(totalMediaMb.toFixed(2)),
          usedPct: Math.min(100, Number(((totalMediaMb / (settings.cloudinaryPlanLimitGb * 1024)) * 100).toFixed(1))),
        },
        perGym,
        dailySummary,
        membersAdded: membersAdded.slice(0, 300),
        imageEvents: imageEvents.slice(0, 300),
        syncedAt: new Date().toISOString(),
      },
    });
  })
);

router.get(
  '/backups',
  asyncHandler(async (_req, res) => {
    const info = listBackups();
    res.json({ success: true, data: info });
  })
);

router.post(
  '/backups/run',
  asyncHandler(async (req, res) => {
    const created = await createBackupSnapshot('manual');
    recordSuperAdminAudit({
      actorId: req.superAdmin!.sub,
      actorEmail: req.superAdmin!.email,
      action: 'PLATFORM_BACKUP_CREATED',
      targetGymId: null,
      before: null,
      after: { filename: created.filename },
      ip: req.ip ?? '127.0.0.1',
    });
    res.status(201).json({ success: true, data: created });
  })
);

router.get(
  '/backups/combined/download',
  requireRecentReauth(10),
  asyncHandler(async (req, res) => {
    const created = await createBackupSnapshot('manual');
    const filePath = resolveSafeBackupPath(created.filename);
    if (!filePath) throw new AppError(404, 'BACKUP_NOT_FOUND', 'Combined backup file not found');
    recordSuperAdminAudit({
      actorId: req.superAdmin!.sub,
      actorEmail: req.superAdmin!.email,
      action: 'PLATFORM_COMBINED_BACKUP_DOWNLOADED',
      targetGymId: null,
      before: null,
      after: { filename: created.filename },
      ip: req.ip ?? '127.0.0.1',
    });
    res.download(filePath, created.filename);
  })
);

router.get(
  '/backups/:filename/download',
  requireRecentReauth(10),
  asyncHandler(async (req, res) => {
    const filePath = resolveSafeBackupPath(String(req.params.filename));
    if (!filePath) throw new AppError(404, 'BACKUP_NOT_FOUND', 'Backup file not found');
    recordSuperAdminAudit({
      actorId: req.superAdmin!.sub,
      actorEmail: req.superAdmin!.email,
      action: 'PLATFORM_BACKUP_DOWNLOADED',
      targetGymId: null,
      before: null,
      after: { filename: req.params.filename },
      ip: req.ip ?? '127.0.0.1',
    });
    res.download(filePath);
  })
);

router.post(
  '/backups/restore',
  requireRecentReauth(10),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        filename: z.string().min(1),
        confirmText: z.string().min(1),
        dryRun: z.boolean().default(true),
      })
      .parse(req.body);
    const filePath = resolveSafeBackupPath(body.filename);
    if (!filePath) throw new AppError(404, 'BACKUP_NOT_FOUND', 'Backup file not found');
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));

    if (body.dryRun) {
      return res.json({
        success: true,
        data: {
          dryRun: true,
          filename: body.filename,
          exportedAt: raw?.exportedAt ?? null,
          counts: {
            gyms: raw?.tables?.gyms?.length ?? 0,
            members: raw?.tables?.members?.length ?? 0,
            payments: raw?.tables?.payments?.length ?? 0,
          },
        },
      });
    }

    if (body.confirmText.trim().toUpperCase() !== 'RESTORE') {
      throw new AppError(400, 'CONFIRMATION_REQUIRED', 'Type RESTORE to confirm');
    }
    throw new AppError(
      501,
      'NOT_IMPLEMENTED',
      'Automated database restore from backup is not implemented; contact platform operations.'
    );
  })
);

router.get(
  '/mail-logs',
  asyncHandler(async (_req, res) => {
    const logs = listMailLogs();
    const settings = getPlatformSettings();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const usedToday = logs.filter((l) => new Date(l.sentAt) >= todayStart).length;

    res.json({
      success: true,
      data: {
        logs,
        quota: { usedToday, dailyQuota: settings.mailDailyQuota },
        retentionDays: settings.mailRetentionDays,
        purgeCycleDays: settings.mailPurgeCycleDays,
        lastMailPurgeAt: settings.lastMailPurgeAt,
      },
    });
  })
);

router.post(
  '/mail-logs/purge',
  asyncHandler(async (req, res) => {
    const result = purgeExpiredMailLogs();
    recordSuperAdminAudit({
      actorId: req.superAdmin!.sub,
      actorEmail: req.superAdmin!.email,
      action: 'MAIL_LOGS_PURGED',
      targetGymId: null,
      before: null,
      after: result,
      ip: req.ip ?? '127.0.0.1',
    });
    res.json({ success: true, data: result });
  })
);

router.get(
  '/audit-logs',
  asyncHandler(async (_req, res) => {
    res.json({ success: true, data: { logs: listSuperAdminAuditLogs() } });
  })
);

router.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    res.json({ success: true, data: { settings: getPlatformSettings() } });
  })
);

router.put(
  '/settings',
  asyncHandler(async (req, res) => {
    const patch = z
      .object({
        neonPlanLimitGb: z.coerce.number().positive().optional(),
        cloudinaryPlanLimitGb: z.coerce.number().positive().optional(),
        storageWarningPct: z.coerce.number().min(50).max(99).optional(),
        mailDailyQuota: z.coerce.number().int().min(1).optional(),
        mailRetentionDays: z.coerce.number().int().min(1).max(365).optional(),
        mailPurgeCycleDays: z.coerce.number().int().min(1).max(90).optional(),
        backupDailyRetention: z.coerce.number().int().min(1).max(365).optional(),
        backupMonthlyRetention: z.coerce.number().int().min(1).max(365).optional(),
        sessionTimeoutMinutes: z.coerce.number().int().min(5).max(1440).optional(),
        enforce2FA: z.boolean().optional(),
        maintenanceMode: z.boolean().optional(),
      })
      .parse(req.body);

    const before = getPlatformSettings();
    const updated = updatePlatformSettings(patch);
    recordSuperAdminAudit({
      actorId: req.superAdmin!.sub,
      actorEmail: req.superAdmin!.email,
      action: 'PLATFORM_SETTINGS_UPDATED',
      targetGymId: null,
      before: before as unknown as Record<string, unknown>,
      after: updated as unknown as Record<string, unknown>,
      ip: req.ip ?? '127.0.0.1',
    });
    res.json({ success: true, data: { settings: updated } });
  })
);

router.get(
  '/problems',
  asyncHandler(async (req, res) => {
    const status = req.query.status === 'open' || req.query.status === 'resolved' ? req.query.status : 'all';
    res.json({ success: true, data: { problems: listProblems(status) } });
  })
);

router.post(
  '/problems/:id/resolve',
  asyncHandler(async (req, res) => {
    const item = resolveProblem(String(req.params.id), req.superAdmin!.email);
    if (!item) throw new AppError(404, 'PROBLEM_NOT_FOUND', 'Problem record not found');
    recordSuperAdminAudit({
      actorId: req.superAdmin!.sub,
      actorEmail: req.superAdmin!.email,
      action: 'PLATFORM_PROBLEM_RESOLVED',
      targetGymId: item.gymId,
      before: { status: 'open' },
      after: { status: 'resolved', id: item.id },
      ip: req.ip ?? '127.0.0.1',
    });
    res.json({ success: true, data: { problem: item } });
  })
);

router.post(
  '/problems/:id/reopen',
  asyncHandler(async (req, res) => {
    const item = reopenProblem(String(req.params.id));
    if (!item) throw new AppError(404, 'PROBLEM_NOT_FOUND', 'Problem record not found');
    res.json({ success: true, data: { problem: item } });
  })
);

// GET /api/superadmin/passwords — list all Gym Owners, Staff, and Trainers with decrypted passwords
router.get(
  '/passwords',
  requireRecentReauth(10),
  asyncHandler(async (req, res) => {
    const gymId = typeof req.query.gymId === 'string' && req.query.gymId ? req.query.gymId : undefined;
    const role = z
      .enum(['GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST', 'TRAINER', 'ACCOUNTANT'])
      .optional()
      .parse(typeof req.query.role === 'string' && req.query.role ? req.query.role : undefined);

    const users = await prisma.user.findMany({
      where: {
        role: role
          ? role
          : { in: ['GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST', 'TRAINER', 'ACCOUNTANT'] },
        ...(gymId ? { gymId } : {}),
      },
      include: {
        gym: { select: { id: true, name: true, gymCode: true } },
      },
      orderBy: [{ createdAt: 'desc' }],
    });

    const vaultMap = await getDecryptedUserPasswords(users.map((u) => u.id));
    const records = users.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      phone: u.phone,
      role: u.role,
      isActive: u.isActive,
      gymId: u.gymId,
      gymName: u.gym?.name ?? 'Unknown Gym',
      gymCode: u.gym?.gymCode ?? null,
      password: vaultMap[u.id] ?? null,
      updatedAt: u.updatedAt.toISOString(),
    }));

    res.json({ success: true, data: { users: records } });
  })
);

// PATCH /api/superadmin/passwords/:userId — change password for any Gym Owner, Staff, or Trainer
router.patch(
  '/passwords/:userId',
  requireRecentReauth(10),
  asyncHandler(async (req, res) => {
    const userId = String(req.params.userId);
    const { password } = z.object({ password: z.string().min(6).max(128) }).parse(req.body);

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { gym: { select: { id: true, name: true } } },
    });
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    if (user.role === 'SUPER_ADMIN') {
      throw new AppError(403, 'FORBIDDEN', 'Cannot modify Super Admin password via this endpoint');
    }

    const passwordHash = await hashPassword(password);
    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
      prisma.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);

    await saveEncryptedUserPassword(user.id, user.gymId, password, user.role);

    recordSuperAdminAudit({
      actorId: req.superAdmin!.sub,
      actorEmail: req.superAdmin!.email,
      action: 'USER_PASSWORD_CHANGED_BY_SUPERADMIN',
      targetGymId: user.gymId,
      before: { email: user.email, role: user.role },
      after: { email: user.email, role: user.role, passwordUpdated: true },
      ip: req.ip ?? '127.0.0.1',
    });

    res.json({ success: true, data: { updated: true, password } });
  })
);

// GET /api/superadmin/locks — list all gyms with trial/plan/lock/maintenance status
router.get(
  '/locks',
  asyncHandler(async (_req, res) => {
    const gyms = await prisma.gym.findMany({
      select: { id: true, name: true, slug: true, gymCode: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    const items = gyms.map((g) => ({
      gymId: g.id,
      gymName: g.name,
      slug: g.slug,
      gymCode: g.gymCode,
      createdAt: g.createdAt.toISOString(),
      access: evaluateGymAccess(g.id, g.createdAt),
      maintenance: evaluateMaintenanceMode(g.id),
    }));
    res.json({ success: true, data: { gyms: items } });
  })
);

// PUT /api/superadmin/locks/:gymId — lock/unlock, custom dates, custom plan, or maintenance mode
router.put(
  '/locks/:gymId',
  asyncHandler(async (req, res) => {
    const gymId = String(req.params.gymId);
    const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { id: true, name: true, createdAt: true } });
    if (!gym) throw new AppError(404, 'GYM_NOT_FOUND', 'Gym not found');

    const optionalIsoDate = z
      .string()
      .refine((v) => !Number.isNaN(Date.parse(v)), { message: 'Invalid date format' })
      .nullable()
      .optional();

    const body = z
      .object({
        accessStatus: z.enum(['TRIAL', 'ACTIVE_PLAN', 'LOCKED']).optional(),
        isManuallyLocked: z.boolean().optional(),
        lockReason: z.string().max(300).nullable().optional(),
        planName: z.string().max(120).nullable().optional(),
        planStartsAt: optionalIsoDate,
        planEndsAt: optionalIsoDate,
        unlockFrom: optionalIsoDate,
        unlockUntil: optionalIsoDate,
        trialEndsAt: optionalIsoDate,
        maintenanceEnabled: z.boolean().optional(),
        maintenanceTarget: z.enum(['WEBSITE', 'ADMIN', 'BOTH']).optional(),
        maintenanceFrom: optionalIsoDate,
        maintenanceUntil: optionalIsoDate,
        maintenanceMessage: z.string().max(300).nullable().optional(),
      })
      .parse(req.body ?? {});

    const updated = updateGymAccess(
      gymId,
      {
        ...(body.accessStatus !== undefined ? { accessStatus: body.accessStatus } : {}),
        ...(body.isManuallyLocked !== undefined ? { isManuallyLocked: body.isManuallyLocked } : {}),
        ...(body.lockReason !== undefined ? { lockReason: body.lockReason } : {}),
        ...(body.planName !== undefined ? { planName: body.planName } : {}),
        ...(body.planStartsAt !== undefined ? { planStartsAt: body.planStartsAt } : {}),
        ...(body.planEndsAt !== undefined ? { planEndsAt: body.planEndsAt } : {}),
        ...(body.unlockFrom !== undefined ? { unlockFrom: body.unlockFrom } : {}),
        ...(body.unlockUntil !== undefined ? { unlockUntil: body.unlockUntil } : {}),
        ...(body.trialEndsAt ? { trialEndsAt: body.trialEndsAt } : {}),
        ...(body.maintenanceEnabled !== undefined ? { maintenanceEnabled: body.maintenanceEnabled } : {}),
        ...(body.maintenanceTarget !== undefined ? { maintenanceTarget: body.maintenanceTarget } : {}),
        ...(body.maintenanceFrom !== undefined ? { maintenanceFrom: body.maintenanceFrom } : {}),
        ...(body.maintenanceUntil !== undefined ? { maintenanceUntil: body.maintenanceUntil } : {}),
        ...(body.maintenanceMessage !== undefined ? { maintenanceMessage: body.maintenanceMessage } : {}),
      },
      gym.createdAt
    );

    recordSuperAdminAudit({
      actorId: req.superAdmin!.sub,
      actorEmail: req.superAdmin!.email,
      action: 'GYM_ACCESS_LOCK_UPDATED',
      targetGymId: gymId,
      before: null,
      after: updated as unknown as Record<string, unknown>,
      ip: req.ip ?? '127.0.0.1',
    });

    res.json({
      success: true,
      data: {
        access: evaluateGymAccess(gymId, gym.createdAt),
        maintenance: evaluateMaintenanceMode(gymId),
      },
    });
  })
);

// GET /api/superadmin/website-recycle-bin
router.get(
  '/website-recycle-bin',
  asyncHandler(async (_req, res) => {
    const archives = listWebsiteArchives();
    const gyms = await prisma.gym.findMany({ select: { id: true, name: true } });
    const gymMap = new Map(gyms.map((g) => [g.id, g.name]));
    res.json({
      success: true,
      data: {
        archives: archives.map((a) => ({
          ...a,
          gymName: gymMap.get(a.gymId) ?? 'Gym',
        })),
      },
    });
  })
);

// DELETE /api/superadmin/website-recycle-bin/:id — permanently delete archived website
router.delete(
  '/website-recycle-bin/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const ok = deleteWebsiteArchive(id);
    if (!ok) throw new AppError(404, 'ARCHIVE_NOT_FOUND', 'Archived website not found');
    recordSuperAdminAudit({
      actorId: req.superAdmin!.sub,
      actorEmail: req.superAdmin!.email,
      action: 'WEBSITE_ARCHIVE_PERMANENTLY_DELETED',
      targetGymId: null,
      before: { id },
      after: null,
      ip: req.ip ?? '127.0.0.1',
    });
    res.json({ success: true, data: { deleted: true } });
  })
);

export default router;
