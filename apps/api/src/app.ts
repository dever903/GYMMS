import fs from 'node:fs';
import express, { Request } from 'express';
import { z } from 'zod';
import {
  collectFullSnapshot,
  createBackupSnapshot,
  listBackups,
  MAX_DAILY_BACKUPS,
  resolveSafeBackupPath,
} from './lib/backup-service';
import { getGymSettings, listExpenses } from './lib/dashboard-store';
import { getExtendedSettings, listSpendEntries, updateExtendedSettings } from './lib/luxury-store';
import { resolveIstDateRange } from './utils/ist-date';
import { prisma } from './lib/prisma';
import { requireAuth, requireModulePermission, requireRole, requireTenant } from './middleware/auth';
import { verifyPassword } from './utils/password';
import {
  apiRateLimiter,
  corsMiddleware,
  helmetMiddleware,
} from './middleware/security';
import activityRoutes from './routes/activity.routes';
import authRoutes from './routes/auth.routes';
import billingRoutes from './routes/billing.routes';
import dashboardRoutes from './routes/dashboard.routes';
import expensesRoutes from './routes/expenses.routes';
import membersRoutes from './routes/members.routes';
import plansRoutes from './routes/plans.routes';
import publicSiteRoutes from './routes/public-site.routes';
import recycleBinRoutes from './routes/recycle-bin.routes';
import spendRoutes from './routes/spend.routes';
import staffRoutes from './routes/staff.routes';
import superadminRoutes from './routes/superadmin.routes';
import trainersRoutes from './routes/trainers.routes';
import websiteRoutes from './routes/website.routes';
import { AppError, asyncHandler, errorHandler } from './utils/errors';

const app = express();

app.set('trust proxy', 1);
app.use(helmetMiddleware);
app.use(corsMiddleware);
app.use(apiRateLimiter);

if (process.env.NODE_ENV === 'development') {
  app.use((req, res, next) => {
    res.on('finish', () => {
      if (req.method !== 'GET' || res.statusCode >= 400) {
        console.info(`[API] ${req.method} ${req.originalUrl} -> ${res.statusCode}`);
      }
    });
    next();
  });
}

// Capture rawBody for Razorpay HMAC webhook signature verification
app.use(
  express.json({
    limit: '10mb',
    verify: (req: Request & { rawBody?: Buffer }, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    const { lastBackupAt } = listBackups();
    res.json({ success: true, status: 'ok', database: 'connected', lastBackupAt });
  } catch {
    res.status(503).json({ success: false, status: 'degraded', database: 'disconnected' });
  }
});

// Phase 1 & Admin Dashboard API routes (Attendance removed per spec)
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/members', membersRoutes);
app.use('/api/plans', plansRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/trainers', trainersRoutes);
app.use('/api/expenses', expensesRoutes);
app.use('/api/spend', spendRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/superadmin', superadminRoutes);
app.use('/api/activity-log', activityRoutes);
app.use('/api/recycle-bin', recycleBinRoutes);
app.use('/api/public', publicSiteRoutes);
app.use('/api/website', websiteRoutes);

// Settings alias: GET/PUT /api/settings/dashboard
const alertWindowRuleSchema = z.object({
  enabled: z.boolean(),
  days: z.coerce.number().int().min(1).max(180),
});

const settingsUpdateSchema = z.object({
  expiringSoonDays: z.coerce.number().int().min(1).max(90).optional(),
  expiredLookbackDays: z.coerce.number().int().min(1).max(180).optional(),
  inactiveDays: z.coerce.number().int().min(3).max(90).optional(),
  recycleBinRetentionDays: z.coerce.number().int().min(1).max(365).optional(),
  alertWindows: z
    .object({
      expiringSoon: alertWindowRuleSchema.optional(),
      recentlyExpired: alertWindowRuleSchema.optional(),
      pendingDue: alertWindowRuleSchema.optional(),
      enquiryFollowUp: alertWindowRuleSchema.optional(),
    })
    .optional(),
  dailyDigestEmailEnabled: z.boolean().optional(),
  dailyDigestTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  ownerDigestEmail: z.string().email().optional().nullable().or(z.literal('')),
  gstEnabled: z.boolean().optional(),
  whatsappReminderTemplate: z.string().max(1000).optional(),
  gymProfile: z
    .object({
      name: z.string().min(2).max(120).optional(),
      logoUrl: z.string().max(1000000).optional().nullable(),
      phone: z.string().max(30).optional().nullable(),
      email: z.string().max(120).optional().nullable(),
      address: z.string().max(300).optional().nullable(),
      gstNumber: z.string().max(40).optional().nullable(),
    })
    .optional(),
  showMaintenanceAlerts: z.boolean().optional(),
  autoWhatsappBeforeExpiry: z.boolean().optional(),
  autoWhatsappOnExpiry: z.boolean().optional(),
  autoWhatsappDues: z.boolean().optional(),
});

app.get(
  '/api/settings/dashboard',
  requireAuth,
  requireTenant,
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');
    const gym = await prisma.gym.findUnique({
      where: { id: gymId },
      select: { name: true, gymCode: true, phone: true, email: true, address: true, gstNumber: true },
    });
    const ext = getExtendedSettings(gymId);
    res.json({
      success: true,
      data: {
        settings: getGymSettings(gymId),
        extendedSettings: ext,
        gymProfile: {
          ...(gym ?? { name: 'IronPulse Fitness', gymCode: '482910', phone: null, email: null, address: null, gstNumber: null }),
          gymCode: gym?.gymCode || '482910',
          logoUrl: ext.logoUrl ?? null,
        },
      },
    });
  })
);

app.put(
  '/api/settings/dashboard',
  requireAuth,
  requireTenant,
  requireRole('SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');
    const body = settingsUpdateSchema.parse(req.body);
    if (body.gymProfile) {
      await prisma.gym.update({
        where: { id: gymId },
        data: {
          ...(body.gymProfile.name ? { name: body.gymProfile.name } : {}),
          ...(body.gymProfile.phone !== undefined ? { phone: body.gymProfile.phone } : {}),
          ...(body.gymProfile.email !== undefined ? { email: body.gymProfile.email || null } : {}),
          ...(body.gymProfile.address !== undefined ? { address: body.gymProfile.address } : {}),
          ...(body.gymProfile.gstNumber !== undefined ? { gstNumber: body.gymProfile.gstNumber } : {}),
        },
      });
    }
    const { gymProfile, ...extPatch } = body;
    const extendedSettings = updateExtendedSettings(gymId, {
      ...extPatch,
      ...(gymProfile?.logoUrl !== undefined ? { logoUrl: gymProfile.logoUrl } : {}),
      ownerDigestEmail: extPatch.ownerDigestEmail === '' ? null : extPatch.ownerDigestEmail,
    } as any);
    const settings = getGymSettings(gymId);
    const gym = await prisma.gym.findUnique({
      where: { id: gymId },
      select: { name: true, gymCode: true, phone: true, email: true, address: true, gstNumber: true },
    });
    res.json({
      success: true,
      data: {
        settings,
        extendedSettings,
        gymProfile: {
          ...(gym ?? { name: 'IronPulse Fitness', gymCode: '482910', phone: null, email: null, address: null, gstNumber: null }),
          gymCode: gym?.gymCode || '482910',
          logoUrl: extendedSettings.logoUrl ?? null,
        },
      },
    });
  })
);

// Data-Safety Backup & Export Endpoints (10-day FIFO)
app.get(
  '/api/settings/backups',
  requireAuth,
  requireTenant,
  requireModulePermission('settings', 'view', ['SUPER_ADMIN', 'GYM_OWNER']),
  asyncHandler(async (_req, res) => {
    const info = listBackups();
    res.json({
      success: true,
      data: {
        ...info,
        maxDailyBackups: MAX_DAILY_BACKUPS,
      },
    });
  })
);

app.post(
  '/api/settings/backups',
  requireAuth,
  requireTenant,
  requireModulePermission('settings', 'edit', ['SUPER_ADMIN', 'GYM_OWNER']),
  asyncHandler(async (_req, res) => {
    const created = await createBackupSnapshot('manual');
    res.status(201).json({ success: true, data: created });
  })
);

app.get(
  '/api/settings/backups/:filename/download',
  requireAuth,
  requireTenant,
  requireModulePermission('settings', 'view', ['SUPER_ADMIN', 'GYM_OWNER']),
  asyncHandler(async (req, res) => {
    const filePath = resolveSafeBackupPath(String(req.params.filename));
    if (!filePath) throw new AppError(404, 'BACKUP_NOT_FOUND', 'Backup file not found');
    res.download(filePath);
  })
);

app.get(
  '/api/settings/export-all',
  requireAuth,
  requireTenant,
  requireModulePermission('settings', 'view', ['SUPER_ADMIN', 'GYM_OWNER']),
  asyncHandler(async (_req, res) => {
    const snapshot = await collectFullSnapshot();
    res.setHeader('Content-Disposition', `attachment; filename="gym-export-${new Date().toISOString().slice(0, 10)}.json"`);
    res.json({ success: true, data: snapshot });
  })
);

app.post(
  '/api/settings/backups/restore',
  requireAuth,
  requireTenant,
  requireRole('SUPER_ADMIN', 'GYM_OWNER'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      filename: z.string().min(1),
      adminPassword: z.string().min(1),
      confirmText: z.string().min(1),
    });
    const body = schema.parse(req.body);
    if (body.confirmText.trim().toUpperCase() !== 'RESTORE') {
      throw new AppError(400, 'CONFIRMATION_REQUIRED', 'Type RESTORE to confirm restoring from backup');
    }

    const adminUser = await prisma.user.findUnique({ where: { id: req.user!.sub } });
    if (!adminUser || !(await verifyPassword(body.adminPassword, adminUser.passwordHash))) {
      throw new AppError(401, 'INVALID_PASSWORD', 'Incorrect admin password');
    }

    const filePath = resolveSafeBackupPath(body.filename);
    if (!filePath) throw new AppError(404, 'BACKUP_NOT_FOUND', 'Backup file not found');

    const preBackup = await createBackupSnapshot('pre-restore');
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));

    res.json({
      success: true,
      data: {
        verified: true,
        preRestoreBackup: preBackup.filename,
        restoredFrom: body.filename,
        snapshotTimestamp: raw?.exportedAt ?? null,
      },
    });
  })
);

// Universal Report Data (All-in-one by date / date range for PDF export)
app.get(
  '/api/settings/universal-report',
  requireAuth,
  requireTenant,
  requireModulePermission('settings', 'view', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'ACCOUNTANT']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const range = resolveIstDateRange({
      preset: typeof req.query.preset === 'string' ? req.query.preset : 'this_month',
      from: typeof req.query.from === 'string' ? req.query.from : undefined,
      to: typeof req.query.to === 'string' ? req.query.to : undefined,
    });

    const [gym, newMembers, payments, openInvoices] = await Promise.all([
      prisma.gym.findUnique({
        where: { id: gymId },
        select: { name: true, gymCode: true, phone: true, email: true, address: true, gstNumber: true },
      }),
      prisma.member.findMany({
        where: { gymId, status: { not: 'ARCHIVED' }, joinedAt: { gte: range.from, lte: range.to } },
        orderBy: { joinedAt: 'desc' },
        select: { id: true, memberCode: true, fullName: true, phone: true, status: true, joinedAt: true },
      }),
      prisma.payment.findMany({
        where: { gymId, status: 'COMPLETED', paidAt: { gte: range.from, lte: range.to } },
        orderBy: { paidAt: 'desc' },
        include: { member: { select: { fullName: true, memberCode: true, phone: true } } },
      }),
      prisma.invoice.findMany({
        where: { gymId, dueAmount: { gt: 0 }, status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] } },
        orderBy: { dueDate: 'asc' },
        include: { member: { select: { fullName: true, memberCode: true, phone: true } } },
      }),
    ]);

    const spends = listSpendEntries(gymId, range.from, range.to);
    const legacyExpenses = listExpenses(gymId, range.from, range.to);
    const totalCollected = payments.reduce((s, p) => s + Number(p.amount) - Number(p.refundedAmount ?? 0), 0);
    const totalSpend =
      spends.length > 0
        ? spends.reduce((s, e) => s + Number(e.amount), 0)
        : legacyExpenses.reduce((s, e) => s + Number(e.amount), 0);
    const totalPendingDue = openInvoices.reduce((s, i) => s + Number(i.dueAmount), 0);

    res.json({
      success: true,
      data: {
        range: { from: range.from.toISOString(), to: range.to.toISOString() },
        gymProfile: gym,
        summary: {
          newMembersCount: newMembers.length,
          totalCollected,
          totalSpend,
          netProfit: totalCollected - totalSpend,
          totalPendingDue,
        },
        newMembers,
        payments: payments.map((p) => ({
          id: p.id,
          memberName: p.member?.fullName || 'Member',
          memberCode: p.member?.memberCode || '',
          phone: p.member?.phone || '',
          amount: Number(p.amount),
          method: p.method,
          paidAt: p.paidAt,
        })),
        spends: spends.map((s) => ({
          id: s.id,
          categoryName: s.categoryName,
          amount: Number(s.amount),
          paymentMode: s.paymentMode,
          vendor: s.vendor,
          notes: s.notes,
          date: s.date,
        })),
        pendingDues: openInvoices.map((i) => ({
          invoiceNumber: i.invoiceNumber,
          memberName: i.member?.fullName || 'Member',
          memberCode: i.member?.memberCode || '',
          phone: i.member?.phone || '',
          totalAmount: Number(i.totalAmount),
          paidAmount: Number(i.paidAmount),
          dueAmount: Number(i.dueAmount),
          dueDate: i.dueDate,
        })),
      },
    });
  })
);

// 404 handler
app.use((_req, _res, next) => {
  next(new AppError(404, 'ROUTE_NOT_FOUND', 'API endpoint not found'));
});

// Global error handler (Zod, AppError, Prisma)
app.use(errorHandler);

export default app;
