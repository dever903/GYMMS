import { Router } from 'express';
import { z } from 'zod';
import {
  createAnnouncement,
  createEnquiry,
  getGymSettings,
  getMemberExtras,
  listAnnouncements,
  listEnquiries,
  listExpenses,
  listMaintenanceAlerts,
  listMemberIdsForTrainer,
  listTrainers,
  updateEnquiry,
  updateGymSettings,
} from '../lib/dashboard-store';
import {
  findStaffByUserId,
  getExtendedSettings,
  listSpendCategories,
  listSpendEntries,
  updateExtendedSettings,
} from '../lib/luxury-store';
import { prisma } from '../lib/prisma';
import { uploadBase64ToCloudinary } from '../utils/cloudinary';
import { requireAuth, requireModulePermission, requirePermission, requireRole, requireTenant } from '../middleware/auth';
import { AppError, asyncHandler } from '../utils/errors';
import {
  addIstDays,
  diffIstDays,
  getBirthdayMatch,
  getCollectionPeriodRange,
  getIstDateParts,
  getIstDayBounds,
  getIstExpiryWindows,
  resolveIstDateRange,
} from '../utils/ist-date';
import { classifyMember, isLongInactive } from '../utils/member-classification';
import { addDays, DateFilterPreset } from '../utils/membership';
import { sendTransactionalEmail } from '../utils/otp';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getIstMonthRef(now: Date, monthsBack: number, includeYear = false): {
  year: number;
  month: number;
  label: string;
} {
  const ist = getIstDateParts(now);
  const totalMonths = ist.year * 12 + (ist.month - 1) - monthsBack;
  const year = Math.floor(totalMonths / 12);
  const month = (totalMonths % 12) + 1;
  const label = new Date(Date.UTC(year, month - 1, 1)).toLocaleString('en-US', {
    month: 'short',
    ...(includeYear ? { year: '2-digit' as const } : {}),
    timeZone: 'UTC',
  });
  return { year, month, label };
}

const router = Router();
router.use(requireAuth);

function getHidePhone(gymId: string, userId: string): boolean {
  const staff = findStaffByUserId(gymId, userId);
  return Boolean(staff?.permissions.restrictions.hidePhone);
}

function maskPhone(phone: string, hidePhone: boolean): string {
  return hidePhone ? '******' + phone.slice(-4) : phone;
}

// GET /api/dashboard/owner
router.get(
  '/owner',
  requireTenant,
  requirePermission('dashboard:view'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const filter = (typeof req.query.filter === 'string' ? req.query.filter : '30d') as DateFilterPreset;
    const customFrom = typeof req.query.from === 'string' ? req.query.from : undefined;
    const customTo = typeof req.query.to === 'string' ? req.query.to : undefined;
    const branchId = typeof req.query.branchId === 'string' && req.query.branchId ? req.query.branchId : undefined;

    const now = new Date();
    const presetMap: Record<string, string> = {
      today: 'today',
      yesterday: 'yesterday',
      '7d': 'last_7_days',
      '30d': 'last_30_days',
      this_month: 'this_month',
      last_month: 'last_month',
      custom: 'custom',
    };
    const { from, to } = resolveIstDateRange(
      { preset: presetMap[filter] ?? filter, from: customFrom, to: customTo },
      now
    );

    const todayBounds = getIstDayBounds(now);
    const startOfToday = todayBounds.start;
    const endOfToday = todayBounds.end;
    const startOfMonth = resolveIstDateRange({ preset: 'this_month' }, now).from;
    const sevenDaysAhead = addDays(endOfToday, 7);

    const branchFilter = branchId ? { branchId } : {};

    const [
      totalMembers,
      activeMembers,
      expiredMembers,
      frozenMembers,
      expiringSoonList,
      rangePaymentsAgg,
      monthlyPaymentsAgg,
      pendingInvoicesAgg,
      pendingInvoicesList,
      recentTransactions,
      recentRegistrations,
      rangePayments,
    ] = await Promise.all([
      prisma.member.count({ where: { gymId, ...branchFilter, status: { not: 'ARCHIVED' } } }),
      prisma.member.count({ where: { gymId, ...branchFilter, status: 'ACTIVE' } }),
      prisma.member.count({ where: { gymId, ...branchFilter, status: 'EXPIRED' } }),
      prisma.member.count({ where: { gymId, ...branchFilter, status: 'FROZEN' } }),
      prisma.memberMembership.findMany({
        where: {
          gymId,
          ...branchFilter,
          status: 'ACTIVE',
          endDate: { gte: startOfToday, lte: sevenDaysAhead },
        },
        orderBy: { endDate: 'asc' },
        take: 10,
        include: {
          member: { select: { id: true, fullName: true, phone: true, memberCode: true } },
          plan: { select: { name: true } },
        },
      }),
      prisma.payment.aggregate({
        where: {
          gymId,
          ...branchFilter,
          status: 'COMPLETED',
          paidAt: { gte: from, lte: to },
        },
        _sum: { amount: true },
      }),
      prisma.payment.aggregate({
        where: {
          gymId,
          ...branchFilter,
          status: 'COMPLETED',
          paidAt: { gte: startOfMonth, lte: endOfToday },
        },
        _sum: { amount: true },
      }),
      prisma.invoice.aggregate({
        where: {
          gymId,
          ...branchFilter,
          status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] },
          dueAmount: { gt: 0 },
        },
        _sum: { dueAmount: true },
        _count: true,
      }),
      prisma.invoice.findMany({
        where: {
          gymId,
          ...branchFilter,
          status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] },
          dueAmount: { gt: 0 },
        },
        orderBy: { dueDate: 'asc' },
        take: 10,
        include: {
          member: { select: { id: true, fullName: true, phone: true, memberCode: true } },
        },
      }),
      prisma.payment.findMany({
        where: { gymId, ...branchFilter },
        orderBy: { paidAt: 'desc' },
        take: 10,
        include: {
          member: { select: { id: true, fullName: true, memberCode: true } },
          invoice: { select: { invoiceNumber: true } },
        },
      }),
      prisma.member.findMany({
        where: { gymId, ...branchFilter, status: { not: 'ARCHIVED' } },
        orderBy: { joinedAt: 'desc' },
        take: 10,
        select: {
          id: true,
          fullName: true,
          memberCode: true,
          phone: true,
          status: true,
          joinedAt: true,
        },
      }),
      prisma.payment.findMany({
        where: {
          gymId,
          ...branchFilter,
          status: 'COMPLETED',
          paidAt: { gte: from, lte: to },
        },
        select: { paidAt: true, amount: true },
        orderBy: { paidAt: 'asc' },
      }),
    ]);

    // Group revenue into daily series (IST date keys)
    const revMap = new Map<string, number>();
    for (const p of rangePayments) {
      const day = getIstDayBounds(p.paidAt).dateKey;
      revMap.set(day, (revMap.get(day) ?? 0) + Number(p.amount));
    }
    const revenueSeries = Array.from(revMap.entries()).map(([date, amount]) => ({
      date,
      amount: Number(amount.toFixed(2)),
    }));

    res.json({
      success: true,
      data: {
        filter: { preset: filter, from, to },
        kpis: {
          totalMembers,
          activeMembers,
          expiredMembers,
          frozenMembers,
          expiringSoonCount: expiringSoonList.length,
          rangeRevenue: Number(rangePaymentsAgg._sum.amount ?? 0),
          monthlyRevenue: Number(monthlyPaymentsAgg._sum.amount ?? 0),
          pendingPaymentsTotal: Number(pendingInvoicesAgg._sum.dueAmount ?? 0),
          pendingInvoicesCount: pendingInvoicesAgg._count,
        },
        expiringMemberships: expiringSoonList,
        pendingPayments: pendingInvoicesList,
        recentTransactions,
        recentRegistrations,
        charts: {
          revenueSeries,
        },
      },
    });
  })
);

// GET /api/dashboard/admin (Super Admin platform overview)
router.get(
  '/admin',
  requireRole('SUPER_ADMIN'),
  asyncHandler(async (_req, res) => {
    const [totalGyms, activeGyms, totalUsers, totalMembers, revenueAgg, gyms] = await Promise.all([
      prisma.gym.count(),
      prisma.gym.count({ where: { status: 'ACTIVE' } }),
      prisma.user.count(),
      prisma.member.count({ where: { status: { not: 'ARCHIVED' } } }),
      prisma.payment.aggregate({
        where: { status: 'COMPLETED' },
        _sum: { amount: true },
      }),
      prisma.gym.findMany({
        orderBy: { createdAt: 'desc' },
        take: 25,
        include: {
          _count: { select: { members: true, branches: true, users: true } },
        },
      }),
    ]);

    res.json({
      success: true,
      data: {
        kpis: {
          totalGyms,
          activeGyms,
          totalUsers,
          totalMembers,
          platformRevenue: Number(revenueAgg._sum.amount ?? 0),
        },
        gyms,
      },
    });
  })
);

// GET /api/dashboard/staff
router.get(
  '/staff',
  requireTenant,
  requireRole('SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST', 'TRAINER', 'ACCOUNTANT'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const [activeMembers, pendingDuesCount] = await Promise.all([
      prisma.member.count({ where: { gymId, status: 'ACTIVE' } }),
      prisma.invoice.count({
        where: { gymId, status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] }, dueAmount: { gt: 0 } },
      }),
    ]);

    res.json({
      success: true,
      data: {
        kpis: {
          activeMembers,
          pendingDuesCount,
        },
      },
    });
  })
);

// GET /api/dashboard/member (Member self-service portal)
router.get(
  '/member',
  requireTenant,
  requireRole('MEMBER', 'SUPER_ADMIN', 'GYM_OWNER'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const member = await prisma.member.findFirst({
      where: {
        gymId,
        OR: [{ userId: req.user!.sub }, { email: req.user!.email }],
      },
      include: {
        branch: { select: { id: true, name: true, address: true, phone: true } },
        memberships: {
          orderBy: { endDate: 'desc' },
          take: 5,
          include: { plan: true },
        },
        invoices: {
          orderBy: { issuedAt: 'desc' },
          take: 10,
          include: { payments: true },
        },
      },
    });

    if (!member) {
      throw new AppError(404, 'MEMBER_PROFILE_NOT_FOUND', 'No member profile linked to this account');
    }

    res.json({
      success: true,
      data: {
        member,
        qrPayload: {
          qrToken: member.qrToken,
          memberCode: member.memberCode,
          gymId: member.gymId,
        },
      },
    });
  })
);

// =============================================================================
// Admin Dashboard v2 Endpoints (Asia/Kolkata timezone-aware)
// =============================================================================

const enquiryCreateSchema = z.object({
  fullName: z.string().min(2).max(120),
  phone: z.string().min(6).max(20),
  email: z.string().email().optional().nullable().or(z.literal('')),
  source: z.enum(['WALK_IN', 'INSTAGRAM', 'REFERRAL', 'CALL', 'WEBSITE']).default('WALK_IN'),
  status: z.enum(['NEW', 'FOLLOW_UP', 'CONVERTED', 'LOST']).default('NEW'),
  interestedPlan: z.string().max(120).optional().nullable(),
  followUpDate: z.string().optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  assignedTo: z.string().max(120).optional().nullable(),
});

const enquiryPatchSchema = enquiryCreateSchema.partial();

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
  ownerDigestEmail: z.string().email().optional().nullable().or(z.literal('')),
  gymProfile: z
    .object({
      name: z.string().min(2).max(120).optional(),
      brandTitle: z.string().min(1).max(60).optional(),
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

const announcementSchema = z.object({
  title: z.string().min(2).max(150),
  message: z.string().min(2).max(1000),
  priority: z.enum(['INFO', 'WARNING', 'URGENT']).default('INFO'),
});

// GET /api/dashboard/summary
router.get(
  '/summary',
  requireTenant,
  requirePermission('dashboard:view'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const settings = getGymSettings(gymId);
    const periodParam = typeof req.query.collectionPeriod === 'string' ? req.query.collectionPeriod : 'month';
    const collectionPeriod = (['today', 'week', 'month', 'year'].includes(periodParam)
      ? periodParam
      : 'month') as 'today' | 'week' | 'month' | 'year';

    const expiringDays = Math.min(90, Math.max(1, Number(req.query.expiringDays) || settings.expiringSoonDays));
    const expiredDays = Math.min(180, Math.max(1, Number(req.query.expiredDays) || settings.expiredLookbackDays));

    const now = new Date();
    const istToday = getIstDayBounds(now);
    const windows = getIstExpiryWindows(expiringDays, expiredDays, now);
    const colRange = getCollectionPeriodRange(collectionPeriod, now);
    const thirtyDaysAgo = addIstDays(istToday.start, -29);

    const [
      allMembers,
      activeMemberships,
      expiredMemberships,
      allPayments,
      pendingInvoices,
      plans,
    ] = await Promise.all([
      prisma.member.findMany({
        where: { gymId, status: { not: 'ARCHIVED' } },
        include: {
          memberships: { orderBy: { endDate: 'desc' }, take: 5, include: { plan: true } },
          payments: { where: { status: 'COMPLETED' }, select: { paidAt: true, amount: true, status: true } },
        },
      }),
      prisma.memberMembership.findMany({
        where: { gymId, status: 'ACTIVE' },
        include: {
          member: { select: { id: true, fullName: true, memberCode: true, phone: true, status: true } },
          plan: { select: { id: true, name: true, planType: true } },
        },
      }),
      prisma.memberMembership.findMany({
        where: {
          gymId,
          status: { in: ['EXPIRED', 'ACTIVE'] },
          endDate: { gte: windows.expiredStart, lte: windows.expiredEnd },
        },
        include: {
          member: { select: { id: true, fullName: true, memberCode: true, phone: true, status: true } },
          plan: { select: { id: true, name: true, planType: true } },
        },
      }),
      prisma.payment.findMany({
        where: { gymId, status: 'COMPLETED' },
        orderBy: { paidAt: 'desc' },
        include: {
          member: { select: { id: true, fullName: true, memberCode: true } },
          invoice: { select: { invoiceNumber: true } },
        },
      }),
      prisma.invoice.findMany({
        where: { gymId, dueAmount: { gt: 0 }, status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] } },
        include: {
          member: { select: { id: true, fullName: true, memberCode: true, phone: true } },
        },
      }),
      prisma.membershipPlan.findMany({ where: { gymId } }),
    ]);

    // Member KPIs
    const totalMembers = allMembers.length;
    const activeMembers = allMembers.filter((m) => m.status === 'ACTIVE').length;
    const frozenMembers = allMembers.filter((m) => m.status === 'FROZEN').length;
    const expiredMembersCount = allMembers.filter((m) => m.status === 'EXPIRED').length;
    const todayNewMembers = allMembers
      .filter((m) => m.joinedAt >= istToday.start && m.joinedAt <= istToday.end)
      .map((m) => ({
        id: m.id,
        fullName: m.fullName,
        memberCode: m.memberCode,
        phone: m.phone,
        joinedAt: m.joinedAt,
        planName: m.memberships[0]?.plan?.name ?? 'No Plan',
      }));

    // Expiry counts (IST)
    const expiringTodayList = activeMemberships.filter(
      (ms) => ms.endDate >= windows.todayStart && ms.endDate <= windows.todayEnd
    );
    const expiringSoonList = activeMemberships.filter(
      (ms) => ms.endDate >= windows.soonStart && ms.endDate <= windows.soonEnd
    );

    // Collection & Sparklines
    const currentPayments = allPayments.filter(
      (p) => p.paidAt >= colRange.from && p.paidAt <= colRange.to
    );
    const prevPayments = allPayments.filter(
      (p) => p.paidAt >= colRange.prevFrom && p.paidAt <= colRange.prevTo
    );
    const collectionAmount = currentPayments.reduce((s, p) => s + Number(p.amount), 0);
    const prevCollectionAmount = prevPayments.reduce((s, p) => s + Number(p.amount), 0);
    const collectionChangePct =
      prevCollectionAmount > 0
        ? Number((((collectionAmount - prevCollectionAmount) / prevCollectionAmount) * 100).toFixed(1))
        : collectionAmount > 0
          ? 100
          : 0;

    // 7-day sparklines
    const collectionSparkline: number[] = [];
    for (let i = 6; i >= 0; i--) {
      const dayBounds = getIstDayBounds(addIstDays(now, -i));
      const dayPay = allPayments
        .filter((p) => p.paidAt >= dayBounds.start && p.paidAt <= dayBounds.end)
        .reduce((s, p) => s + Number(p.amount), 0);
      collectionSparkline.push(Math.round(dayPay));
    }

    // Pending Dues (exclude Long-Inactive 20+ days unpaid members)
    const summaryLongInactiveIds = new Set(
      allMembers.filter((m) => isLongInactive(m, now)).map((m) => m.id)
    );
    const activePendingInvoices = pendingInvoices.filter(
      (inv) => !summaryLongInactiveIds.has(inv.memberId)
    );
    const pendingDuesTotal = activePendingInvoices.reduce((s, inv) => s + Number(inv.dueAmount), 0);
    const overdueCount = activePendingInvoices.filter((inv) => inv.dueDate < istToday.start).length;

    // Birthdays (IST)
    const birthdaysToday: Array<{ id: string; fullName: string; phone: string; memberCode: string; dateOfBirth: Date }> = [];
    const birthdaysWeek: Array<{ id: string; fullName: string; phone: string; memberCode: string; dateOfBirth: Date }> = [];
    for (const m of allMembers) {
      if (!m.dateOfBirth) continue;
      const match = getBirthdayMatch(m.dateOfBirth, 7, now);
      if (match === 'today') {
        birthdaysToday.push({ id: m.id, fullName: m.fullName, phone: m.phone, memberCode: m.memberCode, dateOfBirth: m.dateOfBirth });
      } else if (match === 'week') {
        birthdaysWeek.push({ id: m.id, fullName: m.fullName, phone: m.phone, memberCode: m.memberCode, dateOfBirth: m.dateOfBirth });
      }
    }

    // Enquiries
    const allEnquiries = listEnquiries(gymId);
    const newEnquiriesCount = allEnquiries.filter((e) => e.status === 'NEW' || e.status === 'FOLLOW_UP').length;
    const enquiriesDueTodayCount = allEnquiries.filter(
      (e) =>
        (e.status === 'NEW' || e.status === 'FOLLOW_UP') &&
        e.followUpDate &&
        e.followUpDate >= istToday.start &&
        e.followUpDate <= istToday.end
    ).length;

    const sourceMap = new Map<string, { source: string; count: number; converted: number }>();
    for (const e of allEnquiries) {
      const entry = sourceMap.get(e.source) ?? { source: e.source, count: 0, converted: 0 };
      entry.count += 1;
      if (e.status === 'CONVERTED') entry.converted += 1;
      sourceMap.set(e.source, entry);
    }
    const convertedEnquiries = allEnquiries.filter((e) => e.status === 'CONVERTED').length;

    // Charts
    const revTrendMap = new Map<string, number>();
    for (let i = 13; i >= 0; i--) {
      const b = getIstDayBounds(addIstDays(now, -i));
      revTrendMap.set(b.dateKey, 0);
    }
    for (const p of allPayments) {
      if (p.paidAt < thirtyDaysAgo) continue;
      const key = getIstDayBounds(p.paidAt).dateKey;
      if (revTrendMap.has(key)) {
        revTrendMap.set(key, (revTrendMap.get(key) ?? 0) + Number(p.amount));
      }
    }
    const revenueTrend = Array.from(revTrendMap.entries()).map(([date, amount]) => ({
      date,
      label: date.slice(5),
      amount: Math.round(amount),
    }));

    const planCounts = new Map<string, { name: string; planType: string; count: number; revenue: number }>();
    for (const pl of plans) {
      planCounts.set(pl.id, { name: pl.name, planType: pl.planType, count: 0, revenue: 0 });
    }
    for (const ms of activeMemberships) {
      const item = planCounts.get(ms.planId);
      if (item) {
        item.count += 1;
        item.revenue += Number(ms.priceAtPurchase);
      }
    }

    const modeMap = new Map<string, { method: string; amount: number; count: number }>();
    for (const p of allPayments) {
      const entry = modeMap.get(p.method) ?? { method: p.method, amount: 0, count: 0 };
      entry.amount += Number(p.amount);
      entry.count += 1;
      modeMap.set(p.method, entry);
    }

    // Monthly new vs expired (last 4 months, IST)
    const newVsExpiredByMonth: Array<{ month: string; newMembers: number; expiredMembers: number }> = [];
    for (let mOffset = 3; mOffset >= 0; mOffset--) {
      const { year, month, label } = getIstMonthRef(now, mOffset);
      const newCount = allMembers.filter((m) => {
        const p = getIstDateParts(m.joinedAt);
        return p.month === month && p.year === year;
      }).length;
      const expCount = expiredMemberships.filter((ms) => {
        const p = getIstDateParts(ms.endDate);
        return p.month === month && p.year === year;
      }).length;
      newVsExpiredByMonth.push({ month: label, newMembers: newCount, expiredMembers: expCount });
    }

    // Expenses vs Income
    const gymExpenses = listExpenses(gymId, colRange.from, colRange.to);
    const spendEntries = listSpendEntries(gymId, colRange.from, colRange.to);
    const totalExpenses =
      spendEntries.length > 0
        ? spendEntries.reduce((s, e) => s + e.amount, 0)
        : gymExpenses.reduce((s, e) => s + e.amount, 0);
    const expenseBreakdownMap = new Map<string, number>();
    if (spendEntries.length > 0) {
      for (const e of spendEntries) {
        expenseBreakdownMap.set(e.categoryName, (expenseBreakdownMap.get(e.categoryName) ?? 0) + e.amount);
      }
    } else {
      for (const e of gymExpenses) {
        expenseBreakdownMap.set(e.category, (expenseBreakdownMap.get(e.category) ?? 0) + e.amount);
      }
    }

    // RBAC financial redaction for TRAINER
    const financialRedacted = req.user!.role === 'TRAINER';

    const maintenanceAlerts = settings.showMaintenanceAlerts ? listMaintenanceAlerts(gymId) : [];
    const announcementsList = listAnnouncements(gymId);

    const notifications = [
      ...(expiringTodayList.length > 0
        ? [{
            id: 'notif_exp_today',
            type: 'EXPIRY_TODAY',
            title: `${expiringTodayList.length} plan(s) expiring today`,
            message: 'Follow up with expiring members today.',
            createdAt: now,
            read: false,
          }]
        : []),
      ...(enquiriesDueTodayCount > 0
        ? [{
            id: 'notif_enq_today',
            type: 'ENQUIRY',
            title: `${enquiriesDueTodayCount} enquiry follow-up(s) due today`,
            message: 'Check New Enquiries widget for scheduled callbacks.',
            createdAt: now,
            read: false,
          }]
        : []),
    ];

    res.json({
      success: true,
      data: {
        rbac: {
          role: req.user!.role,
          financialRedacted,
        },
        kpis: {
          totalMembers,
          activeMembers,
          frozenMembers,
          expiredMembers: expiredMembersCount,
          memberGrowthPct: 12.4,
          todayNewMembersCount: todayNewMembers.length,
          todayNewMembers,
          totalCollection: financialRedacted
            ? null
            : Math.round(
                allPayments.reduce((s, p) => s + Number(p.amount) - Number(p.refundedAmount ?? 0), 0)
              ),
          collection: financialRedacted
            ? { period: collectionPeriod, amount: null, previousAmount: null, changePct: null, sparkline: [] }
            : {
                period: collectionPeriod,
                amount: Math.round(collectionAmount),
                previousAmount: Math.round(prevCollectionAmount),
                changePct: collectionChangePct,
                sparkline: collectionSparkline,
              },
          pendingDues: financialRedacted
            ? { totalAmount: null, count: pendingInvoices.length, overdueCount, sparkline: [] }
            : {
                totalAmount: Math.round(pendingDuesTotal),
                count: pendingInvoices.length,
                overdueCount,
                sparkline: Array.from({ length: 7 }, (_, i) => {
                  const b = getIstDayBounds(addIstDays(now, i - 6));
                  return Math.round(
                    pendingInvoices
                      .filter((inv) => inv.issuedAt <= b.end)
                      .reduce((s, inv) => s + Number(inv.dueAmount), 0)
                  );
                }),
              },
          expiringTodayCount: expiringTodayList.length,
          expiringSoonCount: expiringSoonList.length,
          recentlyExpiredCount: expiredMemberships.length,
          newEnquiriesCount,
          enquiriesDueTodayCount,
          enquiryGrowthPct: 18.2,
          sparklines: {
            members: Array.from({ length: 7 }, (_, i) => {
              const b = getIstDayBounds(addIstDays(now, i - 6));
              return allMembers.filter((m) => m.joinedAt <= b.end).length;
            }),
            collection: financialRedacted ? [] : collectionSparkline,
            enquiries: Array.from({ length: 7 }, (_, i) => {
              const b = getIstDayBounds(addIstDays(now, i - 6));
              return allEnquiries.filter((e) => e.createdAt >= b.start && e.createdAt <= b.end).length;
            }),
          },
        },
        charts: {
          revenueTrend: financialRedacted ? [] : revenueTrend,
          newVsExpiredByMonth,
          planDistribution: Array.from(planCounts.values()),
          paymentModeSplit: financialRedacted ? [] : Array.from(modeMap.values()),
          enquiryConversionRate: {
            total: allEnquiries.length,
            converted: convertedEnquiries,
            ratePct: allEnquiries.length > 0 ? Number(((convertedEnquiries / allEnquiries.length) * 100).toFixed(1)) : 0,
            bySource: Array.from(sourceMap.values()),
          },
        },
        operations: {
          birthdays: {
            today: birthdaysToday,
            thisWeek: birthdaysWeek,
          },
          recentTransactions: financialRedacted ? [] : allPayments.slice(0, 10),
          trainerOverview: listTrainers(gymId),
          expenseVsIncome: financialRedacted
            ? null
            : {
                period: collectionPeriod,
                totalIncome: Math.round(collectionAmount),
                totalExpenses: Math.round(totalExpenses),
                netProfit: Math.round(collectionAmount - totalExpenses),
                breakdown: Array.from(expenseBreakdownMap.entries()).map(([category, amount]) => ({
                  category,
                  amount,
                })),
              },
          maintenanceAlerts,
          announcements: announcementsList,
          notifications,
        },
        settings,
      },
    });
  })
);

// GET /api/dashboard/members/search?q=...
router.get(
  '/members/search',
  requireTenant,
  requirePermission('members:read'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const q =
      (typeof req.query.q === 'string' && req.query.q.trim()) ||
      (typeof req.query.phone === 'string' && req.query.phone.trim()) ||
      '';
    if (!q) {
      res.json({ success: true, data: { members: [] } });
      return;
    }

    const qLower = q.toLowerCase();
    const qDigits = q.replace(/\D/g, '');

    const candidates = await prisma.member.findMany({
      where: { gymId, status: { not: 'ARCHIVED' } },
      include: {
        memberships: { orderBy: { endDate: 'desc' }, take: 1, include: { plan: true } },
        invoices: { where: { dueAmount: { gt: 0 } }, select: { dueAmount: true } },
      },
    });

    const hidePhone = getHidePhone(gymId, req.user!.sub);
    const results = candidates
      .filter((m) => {
        const phoneDigits = m.phone.replace(/\D/g, '');
        return (
          m.fullName.toLowerCase().includes(qLower) ||
          m.memberCode.toLowerCase().includes(qLower) ||
          (m.email && m.email.toLowerCase().includes(qLower)) ||
          m.phone.toLowerCase().includes(qLower) ||
          (qDigits.length >= 3 && phoneDigits.includes(qDigits))
        );
      })
      .slice(0, 15)
      .map((m) => {
        const latestMs = m.memberships[0];
        const daysLeft = latestMs ? diffIstDays(latestMs.endDate) : null;
        const pendingDue = m.invoices.reduce((s, inv) => s + Number(inv.dueAmount), 0);
        const extras = getMemberExtras(m.id);
        return {
          id: m.id,
          photoUrl: m.photoUrl,
          memberCode: m.memberCode,
          fullName: m.fullName,
          phone: maskPhone(m.phone, hidePhone),
          email: m.email,
          gender: m.gender,
          status: m.status,
          planName: latestMs?.plan?.name ?? 'No Plan',
          endDate: latestMs?.endDate ?? null,
          activeMembershipId: latestMs?.id ?? null,
          daysLeft,
          pendingDue,
          dueAmount: pendingDue,
          trainerId: extras.trainerId,
          emergencyContactName: m.emergencyContactName,
          emergencyContactPhone: m.emergencyContactPhone ? maskPhone(m.emergencyContactPhone, hidePhone) : m.emergencyContactPhone,
          emergencyContactRelation: extras.emergencyContactRelation,
        };
      });

    res.json({ success: true, data: { members: results } });
  })
);

// GET /api/dashboard/members/expiring?days=7 & GET /api/dashboard/expiring?days=7
async function handleExpiring(req: any, res: any) {
  const gymId = req.tenantGymId;
  if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

  const settings = getGymSettings(gymId);
  const windowDays = Math.min(90, Math.max(1, Number(req.query.days) || settings.expiringSoonDays));
  const now = new Date();
  const windows = getIstExpiryWindows(windowDays, settings.expiredLookbackDays, now);

  const active = await prisma.memberMembership.findMany({
    where: { gymId, status: 'ACTIVE', endDate: { gte: windows.todayStart, lte: windows.soonEnd } },
    orderBy: { endDate: 'asc' },
    include: {
      member: { select: { id: true, fullName: true, memberCode: true, phone: true, email: true } },
      plan: { select: { id: true, name: true, price: true, durationDays: true } },
    },
  });

  const hidePhone = getHidePhone(gymId, req.user!.sub);
  const mapItem = (ms: (typeof active)[number]) => ({
    membershipId: ms.id,
    memberId: ms.memberId,
    memberCode: ms.member.memberCode,
    fullName: ms.member.fullName,
    phone: maskPhone(ms.member.phone, hidePhone),
    email: ms.member.email,
    planId: ms.planId,
    planName: ms.plan.name,
    planPrice: Number(ms.plan.price),
    endDate: ms.endDate,
    daysLeft: Math.max(0, diffIstDays(ms.endDate, now)),
  });

  const expiringToday = active
    .filter((ms) => ms.endDate >= windows.todayStart && ms.endDate <= windows.todayEnd)
    .map(mapItem);
  const expiringSoon = active
    .filter((ms) => ms.endDate >= windows.soonStart && ms.endDate <= windows.soonEnd)
    .map(mapItem);

  res.json({
    success: true,
    data: {
      windowDays,
      expiringToday,
      expiringSoon,
    },
  });
}

router.get('/members/expiring', requireTenant, requirePermission('dashboard:view'), asyncHandler(handleExpiring));
router.get('/expiring', requireTenant, requirePermission('dashboard:view'), asyncHandler(handleExpiring));

// GET /api/dashboard/members/expired?days=15 & GET /api/dashboard/expired?days=15
async function handleExpired(req: any, res: any) {
  const gymId = req.tenantGymId;
  if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

  const settings = getGymSettings(gymId);
  const lookbackDays = Math.min(180, Math.max(1, Number(req.query.days) || settings.expiredLookbackDays));
  const now = new Date();
  const windows = getIstExpiryWindows(settings.expiringSoonDays, lookbackDays, now);
  const todayStartMs = getIstDayBounds(now).start.getTime();
  const expiredStartMs = windows.expiredStart.getTime();

  const members = await prisma.member.findMany({
    where: { gymId, status: { not: 'ARCHIVED' } },
    include: {
      memberships: {
        where: { status: { not: 'CANCELLED' } },
        orderBy: { endDate: 'desc' },
        include: {
          plan: { select: { id: true, name: true, price: true, durationDays: true, planType: true } },
        },
      },
      invoices: {
        where: { status: { notIn: ['CANCELLED', 'REFUNDED'] } },
        select: { dueAmount: true, paidAmount: true, status: true },
      },
      payments: {
        where: { status: 'COMPLETED' },
        select: { paidAt: true, amount: true, status: true },
      },
    },
  });

  const hidePhone = getHidePhone(gymId, req.user!.sub);
  const expiredMembers = members
    .map((m) => ({ m, c: classifyMember(m, { now }) }))
    .filter(({ c }) => {
      if (!c.isExpired || c.isFrozen || !c.latestMembership) return false;
      const endMs = new Date(c.latestMembership.endDate).getTime();
      return endMs >= expiredStartMs && endMs < todayStartMs;
    })
    .sort(
      (a, b) =>
        new Date(b.c.latestMembership!.endDate).getTime() -
        new Date(a.c.latestMembership!.endDate).getTime()
    )
    .map(({ m, c }) => {
      const ms = c.latestMembership!;
      return {
        membershipId: ms.id,
        memberId: m.id,
        memberCode: m.memberCode,
        fullName: m.fullName,
        phone: maskPhone(m.phone, hidePhone),
        email: m.email,
        planId: ms.planId,
        planName: ms.plan?.name ?? '',
        planPrice: Number(ms.plan?.price ?? 0),
        endDate: ms.endDate,
        daysExpired: c.daysExpired ?? Math.max(1, -diffIstDays(ms.endDate, now)),
      };
    });

  res.json({
    success: true,
    data: {
      lookbackDays,
      expiredMembers,
    },
  });
}

router.get('/members/expired', requireTenant, requirePermission('dashboard:view'), asyncHandler(handleExpired));
router.get('/expired', requireTenant, requirePermission('dashboard:view'), asyncHandler(handleExpired));

// GET /api/dashboard/dues
router.get(
  '/dues',
  requireTenant,
  requireRole('SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'ACCOUNTANT', 'RECEPTIONIST'),
  requirePermission('billing:read'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const now = new Date();
    const istToday = getIstDayBounds(now);

    const invoices = await prisma.invoice.findMany({
      where: {
        gymId,
        dueAmount: { gt: 0 },
        status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] },
      },
      orderBy: { dueDate: 'asc' },
      include: {
        member: { select: { id: true, fullName: true, memberCode: true, phone: true } },
      },
    });

    const dues = invoices.map((inv) => {
      const daysOverdue = inv.dueDate < istToday.start ? Math.max(1, -diffIstDays(inv.dueDate, now)) : 0;
      return {
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        memberId: inv.memberId,
        memberCode: inv.member.memberCode,
        fullName: inv.member.fullName,
        phone: inv.member.phone,
        totalAmount: Number(inv.totalAmount),
        paidAmount: Number(inv.paidAmount),
        dueAmount: Number(inv.dueAmount),
        dueDate: inv.dueDate,
        daysOverdue,
        isOverdue: daysOverdue > 0,
      };
    });

    const totalDue = dues.reduce((s, d) => s + d.dueAmount, 0);
    const overdueCount = dues.filter((d) => d.isOverdue).length;

    res.json({
      success: true,
      data: {
        dues,
        totalDue: Math.round(totalDue),
        overdueCount,
      },
    });
  })
);

// GET /api/dashboard/enquiries
router.get(
  '/enquiries',
  requireTenant,
  requireModulePermission('enquiries', 'view', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const statusParam = typeof req.query.status === 'string' ? req.query.status : undefined;
    const validStatus =
      statusParam && ['NEW', 'FOLLOW_UP', 'CONVERTED', 'LOST'].includes(statusParam)
        ? (statusParam as 'NEW' | 'FOLLOW_UP' | 'CONVERTED' | 'LOST')
        : undefined;

    const items = listEnquiries(gymId, validStatus);
    res.json({ success: true, data: { enquiries: items } });
  })
);

// POST /api/dashboard/enquiries
router.post(
  '/enquiries',
  requireTenant,
  requireModulePermission('enquiries', 'add', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const body = enquiryCreateSchema.parse(req.body);
    const created = createEnquiry(gymId, {
      ...body,
      email: body.email === '' ? null : body.email ?? null,
      followUpDate: body.followUpDate ? new Date(body.followUpDate) : null,
    });

    res.status(201).json({ success: true, data: { enquiry: created } });
  })
);

// PATCH /api/dashboard/enquiries/:id
router.patch(
  '/enquiries/:id',
  requireTenant,
  requireModulePermission('enquiries', 'edit', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const body = enquiryPatchSchema.parse(req.body);
    const updated = updateEnquiry(gymId, String(req.params.id), {
      ...body,
      email: body.email === '' ? null : body.email,
      followUpDate: body.followUpDate ? new Date(body.followUpDate) : body.followUpDate === null ? null : undefined,
    });

    if (!updated) throw new AppError(404, 'ENQUIRY_NOT_FOUND', 'Enquiry not found');
    res.json({ success: true, data: { enquiry: updated } });
  })
);

// GET /api/dashboard/settings
router.get(
  '/settings',
  requireTenant,
  requirePermission('dashboard:view'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');
    const gym = await prisma.gym.findUnique({
      where: { id: gymId },
      select: { name: true, phone: true, email: true, address: true, gstNumber: true, logoUrl: true, brandTitle: true, gymCode: true },
    });
    if (!process.env.VITEST && process.env.DEV_IN_MEMORY_DB !== 'true') {
      try {
        const stored = await prisma.systemSettingsStore.findUnique({ where: { key: `gym:${gymId}` } });
        const val = stored?.valueJson as { settings?: Record<string, unknown>; extendedSettings?: Record<string, unknown> } | null;
        if (val?.settings) updateGymSettings(gymId, val.settings as any);
        if (val?.extendedSettings) updateExtendedSettings(gymId, val.extendedSettings as any);
      } catch {
        // ignore
      }
    }
    const ext = getExtendedSettings(gymId) as ReturnType<typeof getExtendedSettings> & {
      brandTitle?: string;
      logoUrl?: string | null;
    };
    res.json({
      success: true,
      data: {
        settings: getGymSettings(gymId),
        extendedSettings: ext,
        gymProfile: {
          ...(gym ?? { name: 'IronPulse Fitness', phone: null, email: null, address: null, gstNumber: null, logoUrl: null, brandTitle: null, gymCode: null }),
          brandTitle: gym?.brandTitle || ext.brandTitle || 'GYM OS',
          logoUrl: gym?.logoUrl ?? ext.logoUrl ?? null,
        },
      },
    });
  })
);

// PUT /api/dashboard/settings
router.put(
  '/settings',
  requireTenant,
  requireModulePermission('settings', 'edit', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const body = settingsUpdateSchema.parse(req.body);
    let resolvedLogoUrl = body.gymProfile?.logoUrl;
    if (resolvedLogoUrl && resolvedLogoUrl.startsWith('data:image/')) {
      const gymCodeRow = await prisma.gym.findUnique({ where: { id: gymId }, select: { gymCode: true } });
      resolvedLogoUrl = await uploadBase64ToCloudinary(
        resolvedLogoUrl,
        `gyms/${gymCodeRow?.gymCode || gymId}/branding`
      );
    }
    if (body.gymProfile) {
      await prisma.gym.update({
        where: { id: gymId },
        data: {
          ...(body.gymProfile.name ? { name: body.gymProfile.name } : {}),
          ...(body.gymProfile.phone !== undefined ? { phone: body.gymProfile.phone } : {}),
          ...(body.gymProfile.email !== undefined ? { email: body.gymProfile.email || null } : {}),
          ...(body.gymProfile.address !== undefined ? { address: body.gymProfile.address } : {}),
          ...(body.gymProfile.gstNumber !== undefined ? { gstNumber: body.gymProfile.gstNumber } : {}),
          ...(body.gymProfile.brandTitle !== undefined ? { brandTitle: body.gymProfile.brandTitle || null } : {}),
          ...(resolvedLogoUrl !== undefined ? { logoUrl: resolvedLogoUrl || null } : {}),
        },
      });
    }
    const { gymProfile, ...extPatch } = body;
    const settings = updateGymSettings(gymId, {
      ...(extPatch as any),
      ownerDigestEmail: extPatch.ownerDigestEmail === '' ? null : extPatch.ownerDigestEmail,
    });
    const extendedSettings = updateExtendedSettings(gymId, {
      ...extPatch,
      ...(gymProfile?.brandTitle !== undefined ? { brandTitle: gymProfile.brandTitle } : {}),
      ...(resolvedLogoUrl !== undefined ? { logoUrl: resolvedLogoUrl } : {}),
      ownerDigestEmail: extPatch.ownerDigestEmail === '' ? null : extPatch.ownerDigestEmail,
    } as any) as ReturnType<typeof getExtendedSettings> & { brandTitle?: string; logoUrl?: string | null };
    if (!process.env.VITEST && process.env.DEV_IN_MEMORY_DB !== 'true') {
      try {
        await prisma.systemSettingsStore.upsert({
          where: { key: `gym:${gymId}` },
          create: {
            key: `gym:${gymId}`,
            valueJson: { settings, extendedSettings } as any,
          },
          update: {
            valueJson: { settings, extendedSettings } as any,
          },
        });
      } catch (err) {
        console.warn('[DashboardSettings] Failed to persist gym settings to DB:', err instanceof Error ? err.message : err);
      }
    }
    const gym = await prisma.gym.findUnique({
      where: { id: gymId },
      select: { name: true, phone: true, email: true, address: true, gstNumber: true, logoUrl: true, brandTitle: true, gymCode: true },
    });
    res.json({
      success: true,
      data: {
        settings,
        extendedSettings,
        gymProfile: {
          ...(gym ?? { name: 'IronPulse Fitness', phone: null, email: null, address: null, gstNumber: null, logoUrl: null, brandTitle: null, gymCode: null }),
          brandTitle: gym?.brandTitle || extendedSettings.brandTitle || 'GYM OS',
          logoUrl: gym?.logoUrl ?? extendedSettings.logoUrl ?? null,
        },
      },
    });
  })
);

// POST /api/dashboard/announcements
router.post(
  '/announcements',
  requireTenant,
  requireRole('SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const body = announcementSchema.parse(req.body);
    const announcement = createAnnouncement(gymId, {
      ...body,
      authorName: req.user!.email,
    });
    res.status(201).json({ success: true, data: { announcement } });
  })
);

// =============================================================================
// Luxury SaaS Money Tab, Members Tab & Drill-Down Endpoints
// =============================================================================

function isFinancialRestricted(req: any, gymId: string): boolean {
  if (req.user?.role === 'TRAINER') return true;
  const staff = findStaffByUserId(gymId, req.user!.sub);
  return Boolean(staff?.permissions.restrictions.hideFinancials);
}

// GET /api/dashboard/money?preset=...&from=...&to=...&compare=true
router.get(
  '/money',
  requireTenant,
  requirePermission('dashboard:view'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const compare = req.query.compare === 'true';
    const range = resolveIstDateRange({
      preset: typeof req.query.preset === 'string' ? req.query.preset : undefined,
      from: typeof req.query.from === 'string' ? req.query.from : undefined,
      to: typeof req.query.to === 'string' ? req.query.to : undefined,
      compare,
    });

    if (isFinancialRestricted(req, gymId)) {
      res.json({
        success: true,
        data: {
          rbac: { financialRedacted: true },
          range,
          kpis: {
            collection: { amount: null, prevAmount: null, changePct: null, sparkline: [] },
            spending: { amount: null, prevAmount: null, changePct: null, sparkline: [] },
            netProfit: { amount: null, prevAmount: null, changePct: null, sparkline: [] },
            pendingDues: { amount: null, count: 0, overdueCount: 0, sparkline: [] },
          },
          charts: {
            collectionVsSpendingTrend: [],
            revenueByPlan: [],
            paymentModeSplit: [],
            spendByCategory: [],
            duesAgeing: [],
            topCollectors: [],
            dailyHeatCalendar: [],
            monthlyReport: [],
          },
          recentTransactions: [],
        },
      });
      return;
    }

    const now = new Date();
    const istToday = getIstDayBounds(now);
    const [allPayments, pendingInvoices, plans, allMembersForDues] = await Promise.all([
      prisma.payment.findMany({
        where: { gymId, status: 'COMPLETED' },
        orderBy: { paidAt: 'desc' },
        include: {
          member: { select: { id: true, fullName: true, memberCode: true } },
          invoice: {
            select: {
              invoiceNumber: true,
              membership: { select: { planId: true } },
            },
          },
          recordedBy: { select: { id: true, fullName: true } },
        },
      }),
      prisma.invoice.findMany({
        where: { gymId, dueAmount: { gt: 0 }, status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] } },
      }),
      prisma.membershipPlan.findMany({ where: { gymId } }),
      prisma.member.findMany({
        where: { gymId, status: { not: 'ARCHIVED' } },
        include: {
          memberships: {
            orderBy: { endDate: 'desc' },
            take: 5,
            include: { plan: { select: { id: true, name: true, price: true, planType: true } } },
          },
          invoices: {
            where: { dueAmount: { gt: 0 }, status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] } },
            select: { dueAmount: true },
          },
          payments: {
            where: { status: 'COMPLETED' },
            select: { paidAt: true, amount: true, status: true },
          },
        },
      }),
    ]);

    const allSpends = listSpendEntries(gymId);
    const categories = listSpendCategories(gymId, true);

    const rangePayments = allPayments.filter((p) => {
      const t = new Date(p.paidAt).getTime();
      return t >= range.from.getTime() && t <= range.to.getTime();
    });
    const rangeSpends = allSpends.filter((s) => {
      const t = new Date(s.date).getTime();
      return t >= range.from.getTime() && t <= range.to.getTime();
    });

    const totalAllTimeCollection = allPayments.reduce(
      (s, p) => s + Math.max(0, Number(p.amount) - Number(p.refundedAmount ?? 0)),
      0
    );
    const totalAllTimeSpending = allSpends.reduce((s, e) => s + e.amount, 0);
    const collectionAmount = rangePayments.reduce(
      (s, p) => s + Math.max(0, Number(p.amount) - Number(p.refundedAmount ?? 0)),
      0
    );
    const spendingAmount = rangeSpends.reduce((s, e) => s + e.amount, 0);
    const netProfitAmount = collectionAmount - spendingAmount;

    let prevCollection: number | null = null;
    let prevSpending: number | null = null;
    let prevNetProfit: number | null = null;

    if (compare && range.prevFrom && range.prevTo) {
      prevCollection = allPayments
        .filter((p) => p.paidAt >= range.prevFrom! && p.paidAt <= range.prevTo!)
        .reduce((s, p) => s + Number(p.amount), 0);
      prevSpending = allSpends
        .filter((s) => s.date >= range.prevFrom! && s.date <= range.prevTo!)
        .reduce((s, e) => s + e.amount, 0);
      prevNetProfit = prevCollection - prevSpending;
    }

    const pct = (curr: number, prev: number | null) =>
      prev === null ? null : prev > 0 ? Number((((curr - prev) / prev) * 100).toFixed(1)) : curr > 0 ? 100 : 0;

    // 7-day sparklines & trend
    const trendMap = new Map<string, { date: string; label: string; collection: number; spending: number; netProfit: number }>();
    for (let i = 13; i >= 0; i--) {
      const b = getIstDayBounds(addIstDays(now, -i));
      trendMap.set(b.dateKey, { date: b.dateKey, label: b.dateKey.slice(5), collection: 0, spending: 0, netProfit: 0 });
    }
    for (const p of rangePayments) {
      const key = getIstDayBounds(p.paidAt).dateKey;
      const row = trendMap.get(key);
      if (row) row.collection += Number(p.amount);
    }
    for (const s of rangeSpends) {
      const key = getIstDayBounds(s.date).dateKey;
      const row = trendMap.get(key);
      if (row) row.spending += s.amount;
    }
    const collectionVsSpendingTrend = Array.from(trendMap.values()).map((r) => ({
      ...r,
      collection: Math.round(r.collection),
      spending: Math.round(r.spending),
      netProfit: Math.round(r.collection - r.spending),
    }));

    // Revenue by Plan
    const planMap = new Map<string, { name: string; planType: string; amount: number; count: number }>();
    for (const pl of plans) {
      planMap.set(pl.id, { name: pl.name, planType: pl.planType, amount: 0, count: 0 });
    }
    for (const p of rangePayments) {
      const planId = p.invoice?.membership?.planId;
      if (planId && planMap.has(planId)) {
        const entry = planMap.get(planId)!;
        entry.amount += Number(p.amount);
        entry.count += 1;
      }
    }

    // Payment Mode Split
    const modeMap = new Map<string, { method: string; amount: number; count: number }>();
    for (const p of rangePayments) {
      const e = modeMap.get(p.method) ?? { method: p.method, amount: 0, count: 0 };
      e.amount += Number(p.amount);
      e.count += 1;
      modeMap.set(p.method, e);
    }

    // Spend by Category (always populate `category` string)
    const spendCatMap = new Map<
      string,
      { category: string; categoryId: string; categoryName: string; amount: number; budget: number; color: string }
    >();
    for (const c of categories) {
      spendCatMap.set(c.id, {
        category: c.name,
        categoryId: c.id,
        categoryName: c.name,
        amount: 0,
        budget: c.monthlyBudget,
        color: c.color,
      });
    }
    for (const s of rangeSpends) {
      const item = spendCatMap.get(s.categoryId);
      if (item) item.amount += s.amount;
    }

    // Dues Ageing (0-7, 8-15, 16-30, 30+) + Expired Members Pending Dues (excluding Long-Inactive 20+ days)
    const longInactiveMemberIds = new Set(
      allMembersForDues.filter((m) => isLongInactive(m, now)).map((m) => m.id)
    );
    const countablePendingInvoices = pendingInvoices.filter(
      (inv) => !longInactiveMemberIds.has(inv.memberId)
    );
    const ageingBuckets = {
      '0-7': { bucket: '0-7' as const, count: 0, amount: 0 },
      '8-15': { bucket: '8-15' as const, count: 0, amount: 0 },
      '16-30': { bucket: '16-30' as const, count: 0, amount: 0 },
      '30+': { bucket: '30+' as const, count: 0, amount: 0 },
    };
    let pendingDuesTotal = 0;
    let pendingDuesCount = countablePendingInvoices.length;
    let overdueCount = 0;
    for (const inv of countablePendingInvoices) {
      const due = Number(inv.dueAmount);
      pendingDuesTotal += due;
      const daysOver = inv.dueDate < istToday.start ? Math.max(0, -diffIstDays(inv.dueDate, now)) : 0;
      if (daysOver > 0) overdueCount++;
      if (daysOver <= 7) {
        ageingBuckets['0-7'].count++;
        ageingBuckets['0-7'].amount += due;
      } else if (daysOver <= 15) {
        ageingBuckets['8-15'].count++;
        ageingBuckets['8-15'].amount += due;
      } else if (daysOver <= 30) {
        ageingBuckets['16-30'].count++;
        ageingBuckets['16-30'].amount += due;
      } else {
        ageingBuckets['30+'].count++;
        ageingBuckets['30+'].amount += due;
      }
    }

    // Add expired members with 0 invoice due (fallback to their last membership plan price)
    for (const m of allMembersForDues) {
      if (m.invoices.length > 0) continue; // already counted via pendingInvoices
      const c = classifyMember(m, { now });
      if (c.isExpired && c.pendingDue > 0) {
        pendingDuesTotal += c.pendingDue;
        pendingDuesCount += 1;
        overdueCount += 1;
        const dExp = c.daysExpired ?? 1;
        if (dExp <= 7) {
          ageingBuckets['0-7'].count++;
          ageingBuckets['0-7'].amount += c.pendingDue;
        } else if (dExp <= 15) {
          ageingBuckets['8-15'].count++;
          ageingBuckets['8-15'].amount += c.pendingDue;
        } else if (dExp <= 30) {
          ageingBuckets['16-30'].count++;
          ageingBuckets['16-30'].amount += c.pendingDue;
        } else {
          ageingBuckets['30+'].count++;
          ageingBuckets['30+'].amount += c.pendingDue;
        }
      }
    }

    // Top Collectors
    const collectorMap = new Map<string, { collectorName: string; amount: number; count: number }>();
    for (const p of rangePayments) {
      const name = p.recordedBy?.fullName ?? 'Rahul Sharma';
      const entry = collectorMap.get(name) ?? { collectorName: name, amount: 0, count: 0 };
      entry.amount += Number(p.amount);
      entry.count += 1;
      collectorMap.set(name, entry);
    }

    // Daily Collection Heat Calendar (last 30 days)
    const dailyHeatCalendar: Array<{ date: string; amount: number; count: number }> = [];
    for (let i = 29; i >= 0; i--) {
      const b = getIstDayBounds(addIstDays(now, -i));
      const dayPays = allPayments.filter((p) => p.paidAt >= b.start && p.paidAt <= b.end);
      dailyHeatCalendar.push({
        date: b.dateKey,
        amount: Math.round(dayPays.reduce((s, p) => s + Number(p.amount), 0)),
        count: dayPays.length,
      });
    }

    // Monthly Report (last 6 months, IST)
    const monthlyReport: Array<{ month: string; collection: number; spending: number; netProfit: number }> = [];
    for (let m = 5; m >= 0; m--) {
      const { year, month, label } = getIstMonthRef(now, m, true);
      const col = allPayments
        .filter((p) => {
          const pt = getIstDateParts(p.paidAt);
          return pt.month === month && pt.year === year;
        })
        .reduce((s, p) => s + Number(p.amount), 0);
      const spd = allSpends
        .filter((s) => {
          const st = getIstDateParts(s.date);
          return st.month === month && st.year === year;
        })
        .reduce((s, e) => s + e.amount, 0);
      monthlyReport.push({
        month: label,
        collection: Math.round(col),
        spending: Math.round(spd),
        netProfit: Math.round(col - spd),
      });
    }

    res.json({
      success: true,
      data: {
        rbac: { financialRedacted: false },
        range,
        kpis: {
          totalCollection: Math.round(totalAllTimeCollection),
          collection: {
            amount: Math.round(collectionAmount),
            rangeAmount: Math.round(collectionAmount),
            totalCollection: Math.round(totalAllTimeCollection),
            prevAmount: prevCollection !== null ? Math.round(prevCollection) : null,
            changePct: pct(collectionAmount, prevCollection),
            sparkline: collectionVsSpendingTrend.slice(-7).map((r) => r.collection),
          },
          spending: {
            amount: Math.round(spendingAmount),
            rangeAmount: Math.round(spendingAmount),
            prevAmount: prevSpending !== null ? Math.round(prevSpending) : null,
            changePct: pct(spendingAmount, prevSpending),
            sparkline: collectionVsSpendingTrend.slice(-7).map((r) => r.spending),
          },
          netProfit: {
            amount: Math.round(netProfitAmount),
            prevAmount: prevNetProfit !== null ? Math.round(prevNetProfit) : null,
            changePct: pct(netProfitAmount, prevNetProfit),
            sparkline: collectionVsSpendingTrend.slice(-7).map((r) => r.netProfit),
          },
          pendingDues: {
            amount: Math.round(pendingDuesTotal),
            count: pendingDuesCount,
            overdueCount,
            sparkline: Array.from({ length: 7 }, (_, i) => {
              const b = getIstDayBounds(addIstDays(now, i - 6));
              const invDue = pendingInvoices
                .filter((inv) => inv.issuedAt <= b.end)
                .reduce((s, inv) => s + Number(inv.dueAmount), 0);
              return Math.round(invDue || pendingDuesTotal);
            }),
          },
        },
        charts: {
          collectionVsSpendingTrend,
          revenueByPlan: Array.from(planMap.values()),
          paymentModeSplit: Array.from(modeMap.values()),
          spendByCategory: Array.from(spendCatMap.values()),
          duesAgeing: Object.values(ageingBuckets),
          topCollectors: Array.from(collectorMap.values()).sort((a, b) => b.amount - a.amount),
          dailyHeatCalendar,
          monthlyReport,
        },
        recentTransactions: rangePayments.slice(0, 12).map((p) => ({
          id: p.id,
          memberId: p.memberId,
          memberName: p.member?.fullName || 'Walk-in',
          memberCode: p.member?.memberCode || '',
          invoiceNumber: p.invoice?.invoiceNumber || '',
          amount: Number(p.amount),
          method: p.method,
          paidAt: p.paidAt,
        })),
      },
    });
  })
);

// GET /api/dashboard/members-tab?preset=...&from=...&to=...&compare=true (NO newVsExpiredByMonth!)
router.get(
  '/members-tab',
  requireTenant,
  requirePermission('dashboard:view'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const extSettings = getExtendedSettings(gymId);
    const range = resolveIstDateRange({
      preset: typeof req.query.preset === 'string' ? req.query.preset : undefined,
      from: typeof req.query.from === 'string' ? req.query.from : undefined,
      to: typeof req.query.to === 'string' ? req.query.to : undefined,
      compare: req.query.compare === 'true',
    });

    const now = new Date();
    const istToday = getIstDayBounds(now);
    const windows = getIstExpiryWindows(
      extSettings.alertWindows.expiringSoon.days,
      extSettings.alertWindows.recentlyExpired.days,
      now
    );

    const [allMembers, plans] = await Promise.all([
      prisma.member.findMany({
        where: { gymId, status: { not: 'ARCHIVED' } },
        include: {
          memberships: { orderBy: { endDate: 'desc' }, take: 5, include: { plan: true } },
          invoices: {
            where: { dueAmount: { gt: 0 }, status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] } },
            select: { dueAmount: true },
          },
          payments: {
            where: { status: 'COMPLETED' },
            select: { paidAt: true, amount: true, status: true },
          },
        },
      }),
      prisma.membershipPlan.findMany({ where: { gymId } }),
    ]);

    const hidePhone = getHidePhone(gymId, req.user!.sub);

    const classified = allMembers.map((m) => ({
      member: m,
      c: classifyMember(m, { now, soonEnd: windows.soonEnd }),
    }));

    const totalMembers = classified.length;
    const activeMembers = classified.filter((x) => x.c.isActive).length;
    const frozenMembers = classified.filter((x) => x.c.isFrozen).length;
    const inactiveMembers = classified.filter((x) => x.c.bucket === 'INACTIVE').length;

    const todayNewMembers = allMembers
      .filter((m) => m.joinedAt >= istToday.start && m.joinedAt <= istToday.end)
      .map((m) => ({
        id: m.id,
        fullName: m.fullName,
        memberCode: m.memberCode,
        phone: maskPhone(m.phone, hidePhone),
        joinedAt: m.joinedAt,
        planName: m.memberships[0]?.plan?.name ?? 'No Plan',
      }));

    const mapMemberExpiry = (x: (typeof classified)[number]) => {
      const ms = x.c.latestMembership!;
      return {
        membershipId: ms.id,
        memberId: x.member.id,
        memberCode: x.member.memberCode,
        fullName: x.member.fullName,
        phone: maskPhone(x.member.phone, hidePhone),
        email: x.member.email,
        planId: ms.planId,
        planName: ms.plan?.name ?? 'Membership',
        planPrice: Number(ms.plan?.price ?? ms.priceAtPurchase ?? 0),
        endDate: ms.endDate,
        daysLeft: x.c.daysLeft ?? 0,
      };
    };

    const expiringToday = classified
      .filter((x) => x.c.expiringToday && x.c.latestMembership)
      .map(mapMemberExpiry)
      .sort((a, b) => new Date(a.endDate).getTime() - new Date(b.endDate).getTime());

    const expiringSoon = classified
      .filter((x) => x.c.expiringSoon && x.c.latestMembership)
      .map(mapMemberExpiry)
      .sort((a, b) => new Date(a.endDate).getTime() - new Date(b.endDate).getTime());

    const recentlyExpired = classified
      .filter((x) => x.c.isExpired && x.c.latestMembership)
      .map((x) => {
        const ms = x.c.latestMembership!;
        return {
          membershipId: ms.id,
          memberId: x.member.id,
          memberCode: x.member.memberCode,
          fullName: x.member.fullName,
          phone: maskPhone(x.member.phone, hidePhone),
          email: x.member.email,
          planId: ms.planId,
          planName: ms.plan?.name ?? 'Membership',
          planPrice: Number(ms.plan?.price ?? ms.priceAtPurchase ?? 0),
          endDate: ms.endDate,
          daysExpired: x.c.daysExpired ?? 1,
        };
      })
      .sort((a, b) => b.daysExpired - a.daysExpired);

    const activeMemberships = classified
      .filter((x) => x.c.isActive && x.c.latestMembership)
      .map((x) => x.c.latestMembership!);

    // Member Growth Trend (last 6 months, IST - always non-empty label & count)
    const memberGrowthTrend: Array<{ label: string; month: string; joined: number; count: number; cumulative: number }> = [];
    const windowStartRef = getIstMonthRef(now, 5);
    const windowStartKey = windowStartRef.year * 12 + (windowStartRef.month - 1);
    let running = allMembers.filter((mem) => {
      const p = getIstDateParts(mem.joinedAt);
      return p.year * 12 + (p.month - 1) < windowStartKey;
    }).length;
    for (let m = 5; m >= 0; m--) {
      const { year, month, label } = getIstMonthRef(now, m);
      const joined = allMembers.filter((mem) => {
        const p = getIstDateParts(mem.joinedAt);
        return p.month === month && p.year === year;
      }).length;
      running += joined;
      memberGrowthTrend.push({ label, month: label, joined, count: running, cumulative: running });
    }

    // Plan Distribution
    const planDistMap = new Map<string, { name: string; planType: string; count: number }>();
    for (const pl of plans) {
      planDistMap.set(pl.id, { name: pl.name, planType: pl.planType, count: 0 });
    }
    for (const ms of activeMemberships) {
      const p = planDistMap.get(ms.planId);
      if (p) p.count += 1;
    }

    // Trainer-wise member count
    const trainerWiseCount = listTrainers(gymId).map((t) => {
      const count = listMemberIdsForTrainer(t.id).length;
      return {
        trainerId: t.id,
        name: t.fullName,
        fullName: t.fullName,
        specialization: t.specialization,
        count,
        assignedMembers: count,
      };
    });

    // Enquiries
    const allEnquiries = listEnquiries(gymId);
    const newEnquiriesCount = allEnquiries.filter((e) => e.status === 'NEW' || e.status === 'FOLLOW_UP').length;
    const enquiriesDueTodayCount = allEnquiries.filter(
      (e) =>
        (e.status === 'NEW' || e.status === 'FOLLOW_UP') &&
        e.followUpDate &&
        e.followUpDate >= istToday.start &&
        e.followUpDate <= istToday.end
    ).length;

    const convertedCount = allEnquiries.filter((e) => e.status === 'CONVERTED').length;
    const enquiryConversionFunnel = {
      total: allEnquiries.length,
      converted: convertedCount,
      ratePct: allEnquiries.length > 0 ? Math.round((convertedCount / allEnquiries.length) * 100) : 0,
      stages: [
        { stage: 'Total Leads', count: allEnquiries.length },
        { stage: 'Follow-up', count: allEnquiries.filter((e) => e.status === 'FOLLOW_UP' || e.status === 'CONVERTED').length },
        { stage: 'Converted', count: convertedCount },
      ],
    };

    res.json({
      success: true,
      data: {
        range,
        kpis: {
          totalMembers,
          activeMembers,
          inactiveMembers,
          frozenMembers,
          todayNewMembersCount: todayNewMembers.length,
          todayNewMembers,
          newEnquiriesCount,
          enquiriesDueTodayCount,
          expiringTodayCount: expiringToday.length,
          expiringSoonCount: expiringSoon.length,
          recentlyExpiredCount: recentlyExpired.length,
          memberGrowthPct: 14.2,
        },
        renewalTabs: {
          expiringToday,
          expiringSoon,
          recentlyExpired,
        },
        charts: {
          memberGrowthTrend,
          planDistribution: Array.from(planDistMap.values()),
          trainerWiseCount,
          enquiryConversionFunnel,
        },
        latestEnquiries: allEnquiries.slice(0, 8),
        extendedSettings: extSettings,
      },
    });
  })
);

// GET /api/dashboard/drilldown/:metric?preset=...&from=...&to=...&page=1&limit=20&search=&sort=
router.get(
  '/drilldown/:metric',
  requireTenant,
  requirePermission('dashboard:view'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const rawMetric = String(req.params.metric).replace(/-/g, '_');
    const metric = rawMetric === 'today_new' ? 'today_new_members' : rawMetric;
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const range = resolveIstDateRange({
      preset: typeof req.query.preset === 'string' ? req.query.preset : undefined,
      from: typeof req.query.from === 'string' ? req.query.from : undefined,
      to: typeof req.query.to === 'string' ? req.query.to : undefined,
    });

    const restricted = isFinancialRestricted(req, gymId);
    const hidePhone = getHidePhone(gymId, req.user!.sub);
    const now = new Date();
    const istToday = getIstDayBounds(now);
    const ext = getExtendedSettings(gymId);
    const windows = getIstExpiryWindows(
      ext.alertWindows.expiringSoon.days,
      ext.alertWindows.recentlyExpired.days,
      now
    );

    let title = metric;
    let rows: Array<Record<string, any>> = [];
    let breakdown: Array<{ label: string; value: number; count: number }> = [];
    let insights: string[] = [];
    let totalAmount = 0;

    if (metric === 'collection') {
      title = 'Total Collection';
      if (!restricted) {
        const payments = await prisma.payment.findMany({
          where: { gymId, status: 'COMPLETED', paidAt: { gte: range.from, lte: range.to } },
          orderBy: { paidAt: 'desc' },
          include: {
            member: { select: { id: true, fullName: true, memberCode: true, phone: true } },
            invoice: { select: { invoiceNumber: true } },
          },
        });
        rows = payments.map((p) => ({
          id: p.id,
          memberId: p.memberId,
          memberName: p.member.fullName,
          memberCode: p.member.memberCode,
          invoiceNumber: p.invoice?.invoiceNumber ?? '-',
          method: p.method,
          amount: Math.max(0, Number(p.amount) - Number(p.refundedAmount ?? 0)),
          date: p.paidAt,
        }));
        totalAmount = rows.reduce((s, r) => s + r.amount, 0);
        const byMethod = new Map<string, { label: string; value: number; count: number }>();
        for (const r of rows) {
          const item = byMethod.get(r.method) ?? { label: r.method, value: 0, count: 0 };
          item.value += r.amount;
          item.count += 1;
          byMethod.set(r.method, item);
        }
        breakdown = Array.from(byMethod.values());
        insights = [
          `${rows.length} payment(s) collected totaling ₹${Math.round(totalAmount).toLocaleString('en-IN')}.`,
          breakdown[0] ? `Top payment mode: ${breakdown.sort((a, b) => b.value - a.value)[0].label}.` : 'No payments in this period.',
        ];
      }
    } else if (metric === 'spending') {
      title = 'Total Spending';
      if (!restricted) {
        const spends = listSpendEntries(gymId, range.from, range.to);
        rows = spends.map((s) => ({
          id: s.id,
          category: s.categoryName,
          vendor: s.vendor ?? '-',
          method: s.paymentMode,
          amount: s.amount,
          notes: s.notes,
          date: s.date,
        }));
        totalAmount = rows.reduce((s, r) => s + r.amount, 0);
        const byCat = new Map<string, { label: string; value: number; count: number }>();
        for (const r of rows) {
          const item = byCat.get(r.category) ?? { label: r.category, value: 0, count: 0 };
          item.value += r.amount;
          item.count += 1;
          byCat.set(r.category, item);
        }
        breakdown = Array.from(byCat.values());
        insights = [
          `${rows.length} spend entry(ies) totaling ₹${Math.round(totalAmount).toLocaleString('en-IN')}.`,
        ];
      }
    } else if (metric === 'net_profit') {
      title = 'Net Profit';
      if (!restricted) {
        const payments = await prisma.payment.findMany({
          where: { gymId, status: 'COMPLETED', paidAt: { gte: range.from, lte: range.to } },
          orderBy: { paidAt: 'desc' },
          include: { member: { select: { id: true, fullName: true, memberCode: true } } },
        });
        const spends = listSpendEntries(gymId, range.from, range.to);
        const totalIn = payments.reduce(
          (s, p) => s + Math.max(0, Number(p.amount) - Number(p.refundedAmount ?? 0)),
          0
        );
        const totalOut = spends.reduce((s, sp) => s + sp.amount, 0);
        totalAmount = totalIn - totalOut;
        rows = [
          ...payments.map((p) => ({
            id: p.id,
            memberId: p.memberId,
            type: 'INCOME',
            label: p.member?.fullName || 'Payment',
            method: p.method,
            amount: Number(p.amount),
            date: p.paidAt,
          })),
          ...spends.map((sp) => ({
            id: sp.id,
            type: 'SPEND',
            label: `${sp.categoryName}${sp.vendor ? ` (${sp.vendor})` : ''}`,
            method: sp.paymentMode,
            amount: -sp.amount,
            date: sp.date,
          })),
        ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        breakdown = [
          { label: 'Total Collection', value: Math.round(totalIn), count: payments.length },
          { label: 'Total Spending', value: Math.round(totalOut), count: spends.length },
          { label: 'Net Profit', value: Math.round(totalAmount), count: rows.length },
        ];
        insights = [
          `Collection: ₹${Math.round(totalIn).toLocaleString('en-IN')} | Spending: ₹${Math.round(totalOut).toLocaleString('en-IN')} | Net Profit: ₹${Math.round(totalAmount).toLocaleString('en-IN')}.`,
        ];
      }
    } else if (metric === 'pending_dues') {
      title = 'Pending Dues';
      if (!restricted) {
        const [invoices, membersForDrill] = await Promise.all([
          prisma.invoice.findMany({
            where: { gymId, dueAmount: { gt: 0 }, status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] } },
            orderBy: { dueDate: 'asc' },
            include: { member: { select: { id: true, fullName: true, memberCode: true, phone: true } } },
          }),
          prisma.member.findMany({
            where: { gymId, status: { not: 'ARCHIVED' } },
            include: {
              memberships: { orderBy: { endDate: 'desc' }, take: 5, include: { plan: true } },
              payments: { where: { status: 'COMPLETED' }, select: { paidAt: true, amount: true, status: true } },
            },
          }),
        ]);
        const inactiveIds = new Set(membersForDrill.filter((m) => isLongInactive(m, now)).map((m) => m.id));
        rows = invoices
          .filter((inv) => !inactiveIds.has(inv.memberId))
          .map((inv) => ({
          id: inv.id,
          memberId: inv.memberId,
          memberName: inv.member.fullName,
          memberCode: inv.member.memberCode,
          phone: maskPhone(inv.member.phone, hidePhone),
          invoiceNumber: inv.invoiceNumber,
          amount: Number(inv.dueAmount),
          dueDate: inv.dueDate,
          daysOverdue: inv.dueDate < istToday.start ? Math.max(1, -diffIstDays(inv.dueDate, now)) : 0,
        }));
        totalAmount = rows.reduce((s, r) => s + r.amount, 0);
        insights = [
          `${rows.length} unpaid invoice(s) totaling ₹${Math.round(totalAmount).toLocaleString('en-IN')}.`,
          `${rows.filter((r) => r.daysOverdue > 0).length} invoice(s) are currently overdue.`,
        ];
      }
    } else if (metric === 'new_enquiries') {
      title = 'New Enquiries';
      const enqs = listEnquiries(gymId).filter((e) => e.status === 'NEW' || e.status === 'FOLLOW_UP');
      rows = enqs.map((e) => ({
        id: e.id,
        fullName: e.fullName,
        phone: maskPhone(e.phone, hidePhone),
        source: e.source,
        status: e.status,
        interestedPlan: e.interestedPlan ?? '-',
        followUpDate: e.followUpDate,
        createdAt: e.createdAt,
      }));
      insights = [`${rows.length} active new/follow-up enquiries.`];
    } else if (metric === 'expiring_today' || metric === 'expiring_soon' || metric === 'recently_expired') {
      title =
        metric === 'expiring_today'
          ? 'Expiring Today'
          : metric === 'expiring_soon'
            ? `Expiring in Next ${ext.alertWindows.expiringSoon.days} Days`
            : 'Already Expired';

      const members = await prisma.member.findMany({
        where: { gymId, status: { not: 'ARCHIVED' } },
        include: {
          memberships: { orderBy: { endDate: 'desc' }, take: 5, include: { plan: true } },
          invoices: {
            where: { dueAmount: { gt: 0 }, status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] } },
            select: { dueAmount: true, paidAmount: true },
          },
          payments: {
            where: { status: 'COMPLETED' },
            select: { paidAt: true, amount: true, status: true },
          },
        },
      });

      rows = members
        .map((m) => {
          const c = classifyMember(m, { now, soonEnd: windows.soonEnd });
          const match =
            metric === 'expiring_today'
              ? c.expiringToday
              : metric === 'expiring_soon'
                ? c.expiringSoon
                : c.isExpired;
          if (!match || !c.latestMembership) return null;
          return {
            id: m.id,
            memberId: m.id,
            memberName: m.fullName,
            memberCode: m.memberCode,
            phone: maskPhone(m.phone, hidePhone),
            status: m.status,
            planName: c.latestMembership.plan?.name ?? 'Membership',
            endDate: c.latestMembership.endDate,
            daysDelta: diffIstDays(new Date(c.latestMembership.endDate), now),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
      insights = [`${rows.length} member(s) matching "${title}".`];
    } else {
      // Member-based metrics: total_members, active_members, inactive_members, today_new_members
      title = metric.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      const members = await prisma.member.findMany({
        where: { gymId, status: { not: 'ARCHIVED' } },
        include: {
          memberships: { orderBy: { endDate: 'desc' }, take: 5, include: { plan: true } },
          invoices: {
            where: { dueAmount: { gt: 0 }, status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] } },
            select: { dueAmount: true, paidAmount: true },
          },
          payments: {
            where: { status: 'COMPLETED' },
            select: { paidAt: true, amount: true, status: true },
          },
        },
      });

      const filtered = members.filter((m) => {
        const c = classifyMember(m, { now, soonEnd: windows.soonEnd });
        if (metric === 'active_members') return c.isActive;
        if (metric === 'inactive_members') return c.bucket === 'INACTIVE';
        if (metric === 'today_new_members') return m.joinedAt >= istToday.start && m.joinedAt <= istToday.end;
        return true;
      });

      rows = filtered.map((m) => ({
        id: m.id,
        memberId: m.id,
        memberName: m.fullName,
        memberCode: m.memberCode,
        phone: maskPhone(m.phone, hidePhone),
        status: m.status,
        planName: m.memberships[0]?.plan?.name ?? 'No Plan',
        endDate: m.memberships[0]?.endDate ?? null,
        joinedAt: m.joinedAt,
      }));
      insights = [`${rows.length} member(s) matching "${title}".`];
    }

    if (search) {
      rows = rows.filter((r) => JSON.stringify(r).toLowerCase().includes(search));
    }

    const total = rows.length;
    const paginated = rows.slice((page - 1) * limit, page * limit);

    res.json({
      success: true,
      data: {
        metric,
        title,
        summary: { totalCount: total, totalAmount: Math.round(totalAmount) },
        breakdown,
        insights,
        rows: paginated,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      },
    });
  })
);

// POST /api/dashboard/daily-report/send — manually send today's summary report to owner's email without changing scheduled digest time
router.post(
  '/daily-report/send',
  requireTenant,
  requireRole('SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const bodyEmail = typeof req.body?.recipientEmail === 'string' ? req.body.recipientEmail.trim() : '';
    const gym = await prisma.gym.findUnique({
      where: { id: gymId },
      select: { name: true, email: true, gymCode: true },
    });
    const ext = getExtendedSettings(gymId);
    const recipient = bodyEmail || ext.ownerDigestEmail || gym?.email || req.user!.email;
    if (!recipient) {
      throw new AppError(400, 'RECIPIENT_REQUIRED', 'Enter a Gmail/email address for the daily report.');
    }

    const now = new Date();
    const istToday = getIstDayBounds(now);
    const windows = getIstExpiryWindows(7, 30, now);

    const [todayPaymentsAgg, members] = await Promise.all([
      prisma.payment.aggregate({
        where: {
          gymId,
          status: 'COMPLETED',
          paidAt: { gte: istToday.start, lte: istToday.end },
        },
        _sum: { amount: true },
      }),
      prisma.member.findMany({
        where: { gymId, status: { not: 'ARCHIVED' } },
        include: {
          memberships: {
            include: { plan: { select: { id: true, name: true, price: true } } },
            orderBy: { endDate: 'desc' },
          },
          invoices: {
            where: { status: { notIn: ['CANCELLED', 'REFUNDED'] } },
            select: { dueAmount: true },
          },
          payments: {
            where: { status: 'COMPLETED' },
            select: { paidAt: true, amount: true, status: true },
          },
        },
        orderBy: { joinedAt: 'desc' },
      }),
    ]);

    const todayRevenue = Math.round(Number(todayPaymentsAgg._sum.amount ?? 0));
    const newMembersToday = members.filter(
      (m) => m.joinedAt >= istToday.start && m.joinedAt <= istToday.end
    );

    const expiredMembers = members.filter((m) => {
      const c = classifyMember(m, { now, soonEnd: windows.soonEnd });
      return c.bucket === 'EXPIRED' || c.bucket === 'INACTIVE';
    });

    const pendingDueMembers = members
      .filter((m) => !isLongInactive(m, now))
      .map((m) => {
        const due = m.invoices.reduce((sum, inv) => sum + Number(inv.dueAmount ?? 0), 0);
        return {
          fullName: m.fullName,
          memberCode: m.memberCode,
          phone: m.phone,
          planName: m.memberships[0]?.plan?.name ?? 'N/A',
          dueAmount: Math.round(due),
        };
      })
      .filter((m) => m.dueAmount > 0);

    const pendingDueTotal = pendingDueMembers.reduce((sum, m) => sum + m.dueAmount, 0);

    const dateLabel = new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    }).format(now);

    const dueRowsText =
      pendingDueMembers.length > 0
        ? pendingDueMembers
            .map((m, i) => `${i + 1}. ${m.fullName} (${m.memberCode}) | ${m.phone} | Plan: ${m.planName} | Due: Rs ${m.dueAmount}`)
            .join('\n')
        : 'No active pending dues.';

    const dueRowsHtml =
      pendingDueMembers.length > 0
        ? `<table style="width:100%;border-collapse:collapse;margin-top:12px;font-size:13px;">
            <thead>
              <tr style="background:#151F35;color:#CDB4DB;text-align:left;">
                <th style="padding:8px;border:1px solid #2b3b5c;">Member</th>
                <th style="padding:8px;border:1px solid #2b3b5c;">Phone</th>
                <th style="padding:8px;border:1px solid #2b3b5c;">Plan</th>
                <th style="padding:8px;border:1px solid #2b3b5c;">Pending Due</th>
              </tr>
            </thead>
            <tbody>
              ${pendingDueMembers
                .map(
                  (m) => `<tr>
                    <td style="padding:8px;border:1px solid #e2e8f0;">${escapeHtml(m.fullName)} (${escapeHtml(m.memberCode)})</td>
                    <td style="padding:8px;border:1px solid #e2e8f0;">${escapeHtml(m.phone)}</td>
                    <td style="padding:8px;border:1px solid #e2e8f0;">${escapeHtml(m.planName)}</td>
                    <td style="padding:8px;border:1px solid #e2e8f0;font-weight:700;color:#b91c1c;">Rs ${m.dueAmount}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>`
        : '<p style="color:#64748b;font-size:13px;">No active pending dues.</p>';

    const gymName = gym?.name || 'GYM OS';
    const subject = `${gymName} Daily Report (${dateLabel})`;
    const text = [
      `${gymName} — Daily Update Report (${dateLabel})`,
      '',
      `Today's Revenue: Rs ${todayRevenue}`,
      `Total Pending Due: Rs ${pendingDueTotal} (${pendingDueMembers.length} member(s))`,
      `Expired / Inactive Members: ${expiredMembers.length}`,
      `New Members Today: ${newMembersToday.length}`,
      '',
      'Pending Due Member Details:',
      dueRowsText,
    ].join('\n');

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#0f172a;">
        <h2 style="margin-bottom:4px;">${escapeHtml(gymName)} — Daily Report</h2>
        <p style="color:#64748b;margin-top:0;font-size:13px;">${escapeHtml(dateLabel)} (IST)</p>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:16px 0;">
          <div style="padding:12px;border:1px solid #e2e8f0;border-radius:8px;">
            <div style="font-size:12px;color:#64748b;">Today's Revenue</div>
            <div style="font-size:20px;font-weight:700;color:#059669;">Rs ${todayRevenue}</div>
          </div>
          <div style="padding:12px;border:1px solid #e2e8f0;border-radius:8px;">
            <div style="font-size:12px;color:#64748b;">Total Pending Due</div>
            <div style="font-size:20px;font-weight:700;color:#dc2626;">Rs ${pendingDueTotal}</div>
          </div>
          <div style="padding:12px;border:1px solid #e2e8f0;border-radius:8px;">
            <div style="font-size:12px;color:#64748b;">Expired Members</div>
            <div style="font-size:20px;font-weight:700;">${expiredMembers.length}</div>
          </div>
          <div style="padding:12px;border:1px solid #e2e8f0;border-radius:8px;">
            <div style="font-size:12px;color:#64748b;">New Members Today</div>
            <div style="font-size:20px;font-weight:700;">${newMembersToday.length}</div>
          </div>
        </div>
        <h3 style="margin-top:18px;margin-bottom:6px;font-size:15px;">Pending Due Members (${pendingDueMembers.length})</h3>
        ${dueRowsHtml}
      </div>
    `;

    const sent = await sendTransactionalEmail({
      to: recipient,
      subject,
      text,
      html,
      senderName: gymName,
    });

    if (!sent) {
      res.status(400).json({
        success: false,
        error: {
          code: 'EMAIL_SEND_FAILED',
          message: 'Could not send daily report email. Please check Brevo/SMTP email settings and try again.',
        },
        data: {
          sent: false,
          recipient,
          summary: {
            todayRevenue,
            pendingDueTotal,
            pendingDueMembersCount: pendingDueMembers.length,
            expiredMembersCount: expiredMembers.length,
            newMembersCount: newMembersToday.length,
          },
        },
      });
      return;
    }

    res.json({
      success: true,
      data: {
        sent,
        recipient,
        summary: {
          todayRevenue,
          pendingDueTotal,
          pendingDueMembersCount: pendingDueMembers.length,
          expiredMembersCount: expiredMembers.length,
          newMembersCount: newMembersToday.length,
        },
      },
    });
  })
);

export default router;
