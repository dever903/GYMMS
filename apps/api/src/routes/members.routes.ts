import crypto from 'node:crypto';
import { Gender, InvoiceStatus, MemberStatus, PaymentMethod, Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import {
  addRenewalRecord,
  findTrainerById,
  getMemberExtras,
  listRenewalsForMember,
  setMemberExtras,
} from '../lib/dashboard-store';
import {
  clearMemberOverride,
  findStaffByUserId,
  getExtendedSettings,
  getMemberOverride,
  logActivity,
  moveToRecycleBin,
  setMemberOverride,
} from '../lib/luxury-store';
import { prisma } from '../lib/prisma';
import { recordImageEvent } from '../lib/superadmin-store';
import { uploadBase64ToCloudinary } from '../utils/cloudinary';
import { requireAuth, requireModulePermission, requirePermission, requireTenant } from '../middleware/auth';
import { recordAuditLog } from '../utils/audit';
import { AppError, asyncHandler } from '../utils/errors';
import { diffIstDays, getIstDayBounds, parseIstDateNoon } from '../utils/ist-date';
import { classifyMember } from '../utils/member-classification';
import { computeAutoMemberStatus } from '../utils/member-status';
import { addDays, computeRenewalDates, computeUnfreezeEndDate } from '../utils/membership';

const router = Router();
router.use(requireAuth, requireTenant);

function normalizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function parseValidDate(raw: string, label: string): Date {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    throw new AppError(400, 'INVALID_DATE', `Invalid ${label}`);
  }
  return d;
}

function enforceStaffDiscountLimit(gymId: string, userId: string, subtotal: number, discount: number) {
  if (discount <= 0) return;
  const staff = findStaffByUserId(gymId, userId);
  const maxPct = staff?.permissions.restrictions.maxDiscountPct;
  if (typeof maxPct === 'number' && maxPct >= 0 && maxPct < 100) {
    const maxAllowed = Number(((subtotal * maxPct) / 100).toFixed(2));
    if (discount > maxAllowed + 0.01) {
      throw new AppError(
        403,
        'DISCOUNT_LIMIT_EXCEEDED',
        `Discount exceeds your allowed limit of ${maxPct}% (max ₹${maxAllowed})`
      );
    }
  }
}

const emptyToUndef = (v?: string | null) => (v && v.trim() !== '' ? v.trim() : undefined);

const createMemberSchema = z.object({
  branchId: z.string().optional().nullable(),
  memberCode: z.string().max(40).optional().nullable(),
  fullName: z.string().min(2).max(120),
  email: z.string().email().optional().nullable().or(z.literal('')),
  phone: z.string().min(6).max(20),
  gender: z.nativeEnum(Gender).optional().nullable().or(z.literal('')),
  dateOfBirth: z.string().optional().nullable(),
  address: z.string().max(300).optional().nullable(),
  photoUrl: z.string().max(5_000_000).optional().nullable(),
  emergencyContactName: z.string().max(120).optional().nullable(),
  emergencyContactPhone: z.string().max(20).optional().nullable(),
  emergencyContactRelation: z.string().max(60).optional().nullable(),
  trainerId: z.string().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
  planId: z.string().optional().nullable(),
  joinedAt: z.string().optional().nullable(),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  discount: z.coerce.number().min(0).default(0),
  paidAmount: z.coerce.number().min(0).optional(),
  dueDate: z.string().optional().nullable(),
  paymentMode: z.nativeEnum(PaymentMethod).default('UPI'),
  paymentDate: z.string().optional().nullable(),
});

const updateMemberSchema = z.object({
  branchId: z.string().optional(),
  memberCode: z.string().min(2).max(40).optional(),
  fullName: z.string().min(2).max(120).optional(),
  email: z.string().email().optional().nullable().or(z.literal('')),
  phone: z.string().min(6).max(20).optional(),
  gender: z.nativeEnum(Gender).optional().nullable(),
  dateOfBirth: z.string().optional().nullable(),
  address: z.string().max(300).optional().nullable(),
  photoUrl: z.string().max(5_000_000).optional().nullable(),
  emergencyContactName: z.string().max(120).optional().nullable(),
  emergencyContactPhone: z.string().max(20).optional().nullable(),
  emergencyContactRelation: z.string().max(60).optional().nullable(),
  trainerId: z.string().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
  status: z.nativeEnum(MemberStatus).optional(),
  // Optional plan/date adjustments (require reason)
  planId: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  reason: z.string().max(400).optional(),
});

const assignMembershipSchema = z.object({
  planId: z.string().min(1),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  discount: z.coerce.number().min(0).default(0),
  paidAmount: z.coerce.number().min(0).optional(),
  paymentMode: z.nativeEnum(PaymentMethod).default('UPI'),
  paymentDate: z.string().optional(),
  dueDate: z.string().optional(),
  notes: z.string().max(500).optional(),
  createInvoice: z.boolean().default(true),
});

const collectDueSchema = z.object({
  invoiceId: z.string().optional(),
  amount: z.coerce.number().positive(),
  paymentMode: z.nativeEnum(PaymentMethod).default('UPI'),
  notes: z.string().max(400).optional(),
});

const extendSchema = z.object({
  days: z.coerce.number().int().positive().max(3650),
  reason: z.string().min(2).max(300),
});

const transferSchema = z.object({
  targetMemberId: z.string().min(1),
  reason: z.string().max(300).optional(),
});

function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

// GET /api/members/search?phone=... (or ?q=...) — partial phone, name, or memberCode
router.get(
  '/search',
  requirePermission('members:read'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const rawQuery =
      (typeof req.query.phone === 'string' && req.query.phone.trim()) ||
      (typeof req.query.q === 'string' && req.query.q.trim()) ||
      '';

    if (!rawQuery) {
      res.json({ success: true, data: { members: [] } });
      return;
    }

    const qLower = rawQuery.toLowerCase();
    const qDigits = rawQuery.replace(/\D/g, '');

    const candidates = await prisma.member.findMany({
      where: { gymId, status: { not: 'ARCHIVED' } },
      include: {
        memberships: { orderBy: { endDate: 'desc' }, take: 1, include: { plan: true } },
        invoices: { where: { dueAmount: { gt: 0 } }, select: { dueAmount: true } },
      },
    });

    const staffAccess = findStaffByUserId(gymId, req.user!.sub);
    const hidePhone = Boolean(staffAccess?.permissions.restrictions.hidePhone);
    const maskPhone = (p: string) => (hidePhone ? '******' + p.slice(-4) : p);

    const matched = candidates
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
        const extras = getMemberExtras(m.id);
        const dueAmount = m.invoices.reduce((s, inv) => s + Number(inv.dueAmount), 0);
        return {
          id: m.id,
          photoUrl: m.photoUrl,
          fullName: m.fullName,
          memberCode: m.memberCode,
          phone: maskPhone(m.phone),
          email: m.email,
          gender: m.gender,
          status: m.status,
          planName: latestMs?.plan?.name ?? 'No Plan',
          endDate: latestMs?.endDate ?? null,
          activeMembershipId: latestMs?.id ?? null,
          dueAmount,
          trainerId: extras.trainerId,
          emergencyContactName: m.emergencyContactName,
          emergencyContactPhone: m.emergencyContactPhone ? maskPhone(m.emergencyContactPhone) : m.emergencyContactPhone,
          emergencyContactRelation: extras.emergencyContactRelation,
        };
      });

    res.json({ success: true, data: { members: matched } });
  })
);

// GET /api/members
router.get(
  '/',
  requirePermission('members:read'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const statusParam = typeof req.query.status === 'string' ? req.query.status : '';
    const branchId = typeof req.query.branchId === 'string' ? req.query.branchId : '';
    const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'createdAt';
    const sortOrder = req.query.sortOrder === 'asc' ? 'asc' : 'desc';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

    const where: Prisma.MemberWhereInput = {
      ...(gymId ? { gymId } : {}),
      ...(branchId ? { branchId } : {}),
    };

    if (statusParam && statusParam in MemberStatus) {
      where.status = statusParam as MemberStatus;
    } else {
      where.status = { not: 'ARCHIVED' };
    }

    if (search) {
      where.OR = [
        { fullName: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { memberCode: { contains: search, mode: 'insensitive' } },
      ];
    }

    const validSortFields = ['createdAt', 'joinedAt', 'fullName', 'memberCode'];
    const orderField = validSortFields.includes(sortBy) ? sortBy : 'createdAt';

    const [total, members] = await Promise.all([
      prisma.member.count({ where }),
      prisma.member.findMany({
        where,
        orderBy: { [orderField]: sortOrder },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          branch: { select: { id: true, name: true } },
          memberships: {
            orderBy: { endDate: 'desc' },
            take: 1,
            include: { plan: { select: { id: true, name: true, planType: true } } },
          },
        },
      }),
    ]);

    const staffAccess = gymId ? findStaffByUserId(gymId, req.user!.sub) : undefined;
    const hidePhone = Boolean(staffAccess?.permissions.restrictions.hidePhone);

    res.json({
      success: true,
      data: {
        members: members.map((m) => {
          const ov = getMemberOverride(m.id);
          return {
            ...m,
            phone: hidePhone ? '******' + m.phone.slice(-4) : m.phone,
            ...getMemberExtras(m.id),
            isManualOverride: ov.isManualOverride,
            manualOverrideReason: ov.manualOverrideReason,
          };
        }),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  })
);

// GET /api/members/expired-priority & GET /api/members/expired (Sorted highest days expired first, with pending due)
async function handleExpiredMembersList(req: any, res: any) {
  const gymId = req.tenantGymId;
  if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

  const staff = findStaffByUserId(gymId, req.user!.sub);
  const hidePhone = Boolean(staff?.permissions.restrictions.hidePhone);
  const hideDues = Boolean(staff?.permissions.restrictions.hideDues);

  const now = new Date();

  const [gym, members] = await Promise.all([
    prisma.gym.findUnique({ where: { id: gymId }, select: { name: true } }),
    prisma.member.findMany({
      where: { gymId, status: { not: 'ARCHIVED' } },
      include: {
        memberships: {
          where: { status: { not: 'CANCELLED' } },
          orderBy: { endDate: 'desc' },
          include: { plan: { select: { id: true, name: true, price: true, durationDays: true, planType: true } } },
        },
        invoices: {
          where: { status: { notIn: ['CANCELLED', 'REFUNDED'] } },
          select: { dueAmount: true, paidAmount: true },
        },
        payments: {
          where: { status: 'COMPLETED' },
          select: { paidAt: true, amount: true, status: true },
        },
      },
    }),
  ]);

  const expiredList = members
    .map((m) => {
      const c = classifyMember(m, { now });
      if (!c.isExpiredOrDue || !c.latestMembership) return null;
      const latest = c.latestMembership;
      return {
        id: m.id,
        memberCode: m.memberCode,
        fullName: m.fullName,
        phone: hidePhone ? '******' + m.phone.slice(-4) : m.phone,
        rawPhone: hidePhone ? '' : m.phone,
        photoUrl: m.photoUrl,
        planId: latest.plan?.id ?? latest.planId ?? null,
        planName: latest.plan?.name ?? 'Membership',
        planPrice: latest.plan?.price ? Number(latest.plan.price) : Number(latest.priceAtPurchase ?? 0),
        endDate: new Date(latest.endDate).toISOString(),
        daysExpired: c.daysExpired ?? 0,
        isLongInactive: c.isLongInactive,
        inactiveDueAmount: hideDues ? 0 : Math.round(c.inactiveDueAmount),
        paidAmount: hideDues ? 0 : Math.round(c.paidAmount),
        pendingDue: hideDues ? 0 : Math.round(c.pendingDue),
        status: c.isLongInactive ? 'INACTIVE' : 'EXPIRED',
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => b.daysExpired - a.daysExpired);

  const totalPendingDue = expiredList.reduce((s, m) => s + m.pendingDue, 0);
  const longInactiveCount = expiredList.filter((m) => m.isLongInactive).length;
  const ext = getExtendedSettings(gymId);
  res.json({
    success: true,
    data: {
      members: expiredList,
      totalPendingDue,
      longInactiveCount,
      gymName: gym?.name || 'GYM OS',
      whatsappReminderTemplate:
        ext.whatsappReminderTemplate ||
        'Hello {memberName}, your {planName} membership at {gymName} expired {daysExpired} day(s) ago. Pending due: {pendingDue}. Please renew or complete your payment at the reception. Thank you!',
    },
  });
}

router.get(
  '/expired-priority',
  requireModulePermission('members', 'view', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST', 'TRAINER', 'ACCOUNTANT']),
  asyncHandler(handleExpiredMembersList)
);
router.get(
  '/expired',
  requireModulePermission('members', 'view', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST', 'TRAINER', 'ACCOUNTANT']),
  asyncHandler(handleExpiredMembersList)
);

// GET /api/members/running (Currently running memberships)
router.get(
  '/running',
  requireModulePermission('members', 'view', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST', 'TRAINER', 'ACCOUNTANT']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const staff = findStaffByUserId(gymId, req.user!.sub);
    const hidePhone = Boolean(staff?.permissions.restrictions.hidePhone);
    const now = new Date();

    const members = await prisma.member.findMany({
      where: { gymId, status: { not: 'ARCHIVED' } },
      include: {
        memberships: {
          where: { status: { not: 'CANCELLED' } },
          orderBy: { endDate: 'desc' },
          include: { plan: { select: { id: true, name: true, durationDays: true, price: true } } },
        },
        invoices: {
          where: { status: { notIn: ['CANCELLED', 'REFUNDED'] } },
          orderBy: { issuedAt: 'desc' },
          select: { paidAmount: true, dueAmount: true, totalAmount: true },
        },
      },
    });

    const running = members
      .map((m) => {
        const c = classifyMember(m, { now });
        if (!c.isRunning || !c.latestMembership) return null;
        const active = c.latestMembership;
        const totalPaid = m.invoices.reduce((s, i) => s + Number(i.paidAmount || 0), 0);
        const totalDue = m.invoices.reduce((s, i) => s + Number(i.dueAmount || 0), 0);
        if (totalDue > 0) return null;
        return {
          id: m.id,
          membershipId: active.id,
          memberCode: m.memberCode,
          fullName: m.fullName,
          phone: hidePhone ? '******' + m.phone.slice(-4) : m.phone,
          photoUrl: m.photoUrl,
          planId: active.plan?.id ?? active.planId,
          planName: active.plan?.name ?? 'Membership',
          durationDays: active.plan?.durationDays ?? 30,
          startDate: new Date(active.startDate).toISOString(),
          endDate: new Date(active.endDate).toISOString(),
          daysLeft: c.daysLeft ?? 0,
          paidAmount: totalPaid,
          dueAmount: totalDue,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => a.daysLeft - b.daysLeft);

    res.json({ success: true, data: { members: running } });
  })
);

// PATCH /api/members/:id/memberships/:membershipId/dates
router.patch(
  '/:id/memberships/:membershipId/dates',
  requireModulePermission('members', 'edit', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const schema = z.object({
      startDate: z.string().min(1),
      endDate: z.string().optional(),
    });
    const body = schema.parse(req.body);
    const memberId = String(req.params.id);
    const membershipId = String(req.params.membershipId);

    const existing = await prisma.memberMembership.findFirst({
      where: { id: membershipId, memberId, gymId },
      include: { plan: true },
    });
    if (!existing) throw new AppError(404, 'MEMBERSHIP_NOT_FOUND', 'Membership not found');

    const start = parseIstDateNoon(body.startDate);
    if (Number.isNaN(start.getTime())) throw new AppError(400, 'INVALID_DATE', 'Invalid start date');
    const end = body.endDate
      ? parseIstDateNoon(body.endDate)
      : addDays(start, existing.plan?.durationDays ?? 30);
    if (Number.isNaN(end.getTime())) throw new AppError(400, 'INVALID_DATE', 'Invalid end date');

    const todayStart = getIstDayBounds(new Date()).start;
    const isExpired = end.getTime() < todayStart.getTime();

    const updated = await prisma.$transaction(async (tx) => {
      const m = await tx.memberMembership.update({
        where: { id: membershipId },
        data: {
          startDate: start,
          endDate: end,
          status: isExpired ? 'EXPIRED' : 'ACTIVE',
        },
      });
      await tx.member.update({
        where: { id: memberId },
        data: { status: isExpired ? 'EXPIRED' : 'ACTIVE' },
      });
      return m;
    });

    res.json({ success: true, data: { membership: updated } });
  })
);

// GET /api/members/export
router.get(
  '/export',
  requirePermission('members:read'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    const members = await prisma.member.findMany({
      where: {
        ...(gymId ? { gymId } : {}),
        status: { not: 'ARCHIVED' },
      },
      orderBy: { createdAt: 'desc' },
      include: {
        branch: { select: { name: true } },
        memberships: {
          where: { status: { in: ['ACTIVE', 'FROZEN'] } },
          orderBy: { endDate: 'desc' },
          take: 1,
          include: { plan: { select: { name: true } } },
        },
      },
    });

    const headers = ['Member Code', 'Full Name', 'Phone', 'Email', 'Branch', 'Status', 'Current Plan', 'End Date', 'Joined At'];
    const rows = members.map((m) => [
      m.memberCode,
      m.fullName,
      m.phone,
      m.email ?? '',
      m.branch.name,
      m.status,
      m.memberships[0]?.plan.name ?? 'None',
      m.memberships[0]?.endDate.toISOString().slice(0, 10) ?? '',
      m.joinedAt.toISOString().slice(0, 10),
    ]);

    const csv = [headers, ...rows]
      .map((row) => row.map(sanitizeCsvCell).join(','))
      .join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="members-export.csv"');
    res.send(csv);
  })
);

// POST /api/members
router.post(
  '/',
  requireModulePermission('members', 'add', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const body = createMemberSchema.parse(req.body);

    // Unique 10-digit phone check per gym (allow shared family number when relation is specified)
    const normalizedInputPhone = normalizePhoneDigits(body.phone);
    const relationProvided = emptyToUndef(body.emergencyContactRelation);
    if (normalizedInputPhone.length >= 10) {
      const existingMembers = await prisma.member.findMany({
        where: { gymId, status: { not: 'ARCHIVED' } },
        select: { id: true, fullName: true, memberCode: true, phone: true },
      });
      const dup = existingMembers.find(
        (m) => normalizePhoneDigits(m.phone) === normalizedInputPhone
      );
      if (dup && (!relationProvided || relationProvided.length < 2)) {
        throw new AppError(
          409,
          'DUPLICATE_PHONE',
          `A member with phone ${body.phone} already exists (${dup.fullName}, ${dup.memberCode}). Enter relation to share this number.`,
          { existingMember: dup }
        );
      }
    }

    const branchIdClean = emptyToUndef(body.branchId);
    const branch = branchIdClean
      ? await prisma.branch.findFirst({ where: { id: branchIdClean, gymId } })
      : (await prisma.branch.findFirst({ where: { gymId, isMain: true } })) ??
        (await prisma.branch.findFirst({ where: { gymId } }));

    if (!branch) {
      throw new AppError(404, 'BRANCH_NOT_FOUND', 'No branch found for this gym');
    }

    const allGymCodes = await prisma.member.findMany({
      where: { gymId },
      select: { memberCode: true },
    });
    let maxCodeNum = 0;
    for (const row of allGymCodes) {
      const match = row.memberCode.match(/(\d+)$/);
      if (match) {
        const n = Number(match[1]);
        if (Number.isFinite(n) && n > maxCodeNum) maxCodeNum = n;
      }
    }
    const memberCode =
      emptyToUndef(body.memberCode) ||
      `GYM-${String(Math.max(maxCodeNum, allGymCodes.length) + 1).padStart(4, '0')}`;
    const qrToken = `GYMOS-QR-${crypto.randomUUID()}`;
    const gymInfo = await prisma.gym.findUnique({ where: { id: gymId }, select: { name: true, gymCode: true } });
    const rawPhoto = emptyToUndef(body.photoUrl);
    const resolvedPhoto = rawPhoto
      ? await uploadBase64ToCloudinary(rawPhoto, `gyms/${gymInfo?.gymCode || gymId}/members`)
      : null;

    const trainerIdClean = emptyToUndef(body.trainerId) ?? null;
    if (trainerIdClean && !findTrainerById(gymId, trainerIdClean)) {
      throw new AppError(404, 'TRAINER_NOT_FOUND', 'Selected trainer not found');
    }

    const created = await prisma.$transaction(async (tx) => {
      const dobClean = emptyToUndef(body.dateOfBirth);
      let member = await tx.member.create({
        data: {
          gymId,
          branchId: branch.id,
          memberCode,
          qrToken,
          fullName: body.fullName,
          email: emptyToUndef(body.email) ?? null,
          phone: body.phone,
          gender: body.gender === '' ? null : body.gender ?? null,
          dateOfBirth: dobClean ? parseValidDate(dobClean, 'date of birth') : null,
          address: emptyToUndef(body.address) ?? null,
          photoUrl: resolvedPhoto,
          emergencyContactName: emptyToUndef(body.emergencyContactName) ?? null,
          emergencyContactPhone: emptyToUndef(body.emergencyContactPhone) ?? null,
          notes: emptyToUndef(body.notes) ?? null,
          joinedAt: body.joinedAt ? parseValidDate(body.joinedAt, 'joined date') : new Date(),
          status: 'ACTIVE',
        },
      });

      setMemberExtras(member.id, {
        trainerId: trainerIdClean,
        emergencyContactRelation: emptyToUndef(body.emergencyContactRelation) ?? null,
      });

      let membership = null;
      let invoice = null;
      let payment = null;

      const planIdClean = emptyToUndef(body.planId);
      if (planIdClean) {
        const plan = await tx.membershipPlan.findFirst({
          where: { id: planIdClean, gymId, isActive: true },
        });
        if (!plan) {
          throw new AppError(404, 'PLAN_NOT_FOUND', 'Selected membership plan not found');
        }

        const startStr = emptyToUndef(body.startDate);
        const endStr = emptyToUndef(body.endDate);
        const startDate = startStr ? parseValidDate(startStr, 'membership start date') : new Date();
        const endDate = endStr ? parseValidDate(endStr, 'membership end date') : addDays(startDate, plan.durationDays);

        const subtotal = Number(plan.price);
        const discount = Math.min(subtotal, body.discount ?? 0);
        enforceStaffDiscountLimit(gymId, req.user!.sub, subtotal, discount);
        const taxable = Math.max(0, subtotal - discount);
        const gstRate = Number(plan.gstRate);
        const gstAmount = Number(((taxable * gstRate) / 100).toFixed(2));
        const totalAmount = Number((taxable + gstAmount).toFixed(2));
        const paidNow = Math.min(totalAmount, body.paidAmount ?? 0);
        const dueAmount = Math.max(0, Number((totalAmount - paidNow).toFixed(2)));
        const invStatus: InvoiceStatus =
          dueAmount <= 0 ? 'PAID' : paidNow > 0 ? 'PARTIALLY_PAID' : 'ISSUED';
        const invNum = `INV-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

        membership = await tx.memberMembership.create({
          data: {
            gymId,
            branchId: branch.id,
            memberId: member.id,
            planId: plan.id,
            status: dueAmount > 0 ? 'PENDING' : 'ACTIVE',
            startDate,
            endDate,
            sessionsTotal: plan.sessionLimit,
            priceAtPurchase: plan.price,
          },
          include: { plan: true },
        });

        if (dueAmount > 0 && paidNow === 0) {
          member = await tx.member.update({
            where: { id: member.id },
            data: { status: 'EXPIRED' },
          });
        }

        invoice = await tx.invoice.create({
          data: {
            gymId,
            branchId: branch.id,
            memberId: member.id,
            membershipId: membership.id,
            invoiceNumber: invNum,
            subtotal,
            discount,
            gstRate,
            gstAmount,
            totalAmount,
            paidAmount: paidNow,
            dueAmount,
            status: invStatus,
            dueDate: emptyToUndef(body.dueDate) ? parseValidDate(emptyToUndef(body.dueDate)!, 'due date') : addDays(new Date(), 7),
            notes: emptyToUndef(body.notes) ?? null,
          },
        });

        if (paidNow > 0) {
          const payDateClean = emptyToUndef(body.paymentDate);
          payment = await tx.payment.create({
            data: {
              gymId,
              branchId: branch.id,
              memberId: member.id,
              invoiceId: invoice.id,
              amount: paidNow,
              method: body.paymentMode,
              status: 'COMPLETED',
              isAdvance: dueAmount > 0,
              recordedByUserId: req.user!.sub,
              paidAt: payDateClean ? parseValidDate(payDateClean, 'payment date') : new Date(),
              notes: emptyToUndef(body.notes) ?? null,
            },
          });
        }

        addRenewalRecord({
          gymId,
          memberId: member.id,
          membershipId: membership.id,
          planId: plan.id,
          planName: plan.name,
          startDate,
          endDate,
          amountPaid: paidNow,
          discount,
          paymentMode: body.paymentMode,
          notes: body.notes ?? 'Initial admission',
          createdBy: req.user!.email,
        });
      }

      await recordAuditLog(
        {
          gymId,
          branchId: branch.id,
          actorUserId: req.user!.sub,
          action: 'MEMBER_CREATED',
          entityType: 'Member',
          entityId: member.id,
          metadata: { memberCode, fullName: member.fullName },
          ipAddress: req.ip,
        },
        tx
      );

      return {
        member: { ...member, ...getMemberExtras(member.id) },
        membership,
        invoice,
        payment,
      };
    });

    res.status(201).json({ success: true, data: created });
  })
);

// GET /api/members/:id
router.get(
  '/:id',
  requirePermission('members:read'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    const memberId = String(req.params.id);

    const member = await prisma.member.findFirst({
      where: { id: memberId, ...(gymId ? { gymId } : {}) },
      include: {
        branch: { select: { id: true, name: true, code: true } },
        memberships: {
          orderBy: { createdAt: 'desc' },
          include: { plan: true },
        },
        invoices: {
          orderBy: { issuedAt: 'desc' },
          include: { payments: true },
        },
      },
    });

    if (!member) {
      throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found');
    }

    const timeline = await prisma.auditLog.findMany({
      where: {
        ...(gymId ? { gymId } : {}),
        entityId: member.id,
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: { actor: { select: { id: true, fullName: true, role: true } } },
    });

    const renewals = listRenewalsForMember(member.gymId, member.id);
    const staffAccess = gymId ? findStaffByUserId(gymId, req.user!.sub) : undefined;
    const hidePhone = Boolean(staffAccess?.permissions.restrictions.hidePhone);
    const ov = getMemberOverride(member.id);
    const c = classifyMember(member, { now: new Date() });

    res.json({
      success: true,
      data: {
        member: {
          ...member,
          phone: hidePhone ? '******' + member.phone.slice(-4) : member.phone,
          ...getMemberExtras(member.id),
          isManualOverride: ov.isManualOverride,
          manualOverrideReason: ov.manualOverrideReason,
          isLongInactive: c.isLongInactive,
          inactiveDueAmount: Math.round(c.inactiveDueAmount),
        },
        renewals,
        qrPayload: {
          qrToken: member.qrToken,
          memberCode: member.memberCode,
          gymId: member.gymId,
        },
        timeline,
      },
    });
  })
);

async function handleMemberUpdate(req: any, res: any) {
  const gymId = req.tenantGymId;
  const memberId = String(req.params.id);
  const body = updateMemberSchema.parse(req.body);

  const existing = await prisma.member.findFirst({
    where: { id: memberId, ...(gymId ? { gymId } : {}) },
    include: {
      memberships: { orderBy: { endDate: 'desc' }, take: 1 },
    },
  });
  if (!existing) throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found');

  const isPlanOrDateChange = Boolean(body.planId || body.startDate || body.endDate);
  if (isPlanOrDateChange && (!body.reason || body.reason.trim().length < 2)) {
    throw new AppError(
      400,
      'REASON_REQUIRED',
      'A reason is required when modifying plan or membership dates'
    );
  }

  if (body.branchId) {
    const branch = await prisma.branch.findFirst({
      where: { id: body.branchId, gymId: existing.gymId },
    });
    if (!branch) throw new AppError(404, 'BRANCH_NOT_FOUND', 'Branch not found for this gym');
  }
  if (body.trainerId && !findTrainerById(existing.gymId, body.trainerId)) {
    throw new AppError(404, 'TRAINER_NOT_FOUND', 'Selected trainer not found');
  }
  if (body.planId) {
    const plan = await prisma.membershipPlan.findFirst({
      where: { id: body.planId, gymId: existing.gymId },
    });
    if (!plan) throw new AppError(404, 'PLAN_NOT_FOUND', 'Selected membership plan not found');
  }

  const gymInfoUpdate = await prisma.gym.findUnique({ where: { id: gymId }, select: { name: true, gymCode: true } });
  let nextPhotoUrl = body.photoUrl;
  if (typeof nextPhotoUrl === 'string' && nextPhotoUrl.startsWith('data:image/')) {
    nextPhotoUrl = await uploadBase64ToCloudinary(nextPhotoUrl, `gyms/${gymInfoUpdate?.gymCode || gymId}/members`);
  }
  if (nextPhotoUrl && nextPhotoUrl !== existing.photoUrl) {
    recordImageEvent({
      gymId,
      gymName: gymInfoUpdate?.name || 'Gym',
      gymCode: gymInfoUpdate?.gymCode ?? null,
      action: 'added',
      target: 'member',
      label: body.fullName || existing.fullName,
      imageUrl: nextPhotoUrl,
    });
  } else if (nextPhotoUrl === null && existing.photoUrl) {
    recordImageEvent({
      gymId,
      gymName: gymInfoUpdate?.name || 'Gym',
      gymCode: gymInfoUpdate?.gymCode ?? null,
      action: 'deleted',
      target: 'member',
      label: existing.fullName,
      imageUrl: existing.photoUrl,
    });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const member = await tx.member.update({
      where: { id: existing.id },
      data: {
        branchId: body.branchId,
        memberCode: body.memberCode,
        fullName: body.fullName,
        email: body.email === '' ? null : body.email,
        phone: body.phone,
        gender: body.gender,
        dateOfBirth: body.dateOfBirth ? parseValidDate(body.dateOfBirth, 'date of birth') : undefined,
        address: body.address,
        photoUrl: nextPhotoUrl,
        emergencyContactName: body.emergencyContactName,
        emergencyContactPhone: body.emergencyContactPhone,
        notes: body.notes,
        status: body.status,
      },
    });

    if (body.trainerId !== undefined || body.emergencyContactRelation !== undefined) {
      setMemberExtras(existing.id, {
        trainerId: body.trainerId,
        emergencyContactRelation: body.emergencyContactRelation,
      });
    }

    let updatedMembership = existing.memberships[0] ?? null;
    if (isPlanOrDateChange) {
      const todayStart = getIstDayBounds(new Date()).start;
      if (updatedMembership) {
        const nextStart = body.startDate ? parseIstDateNoon(body.startDate) : updatedMembership.startDate;
        if (Number.isNaN(nextStart.getTime())) throw new AppError(400, 'INVALID_DATE', 'Invalid membership start date');
        const nextEnd = body.endDate ? parseIstDateNoon(body.endDate) : updatedMembership.endDate;
        if (Number.isNaN(nextEnd.getTime())) throw new AppError(400, 'INVALID_DATE', 'Invalid membership end date');
        const isExpired = nextEnd.getTime() < todayStart.getTime();
        const nextMsStatus = isExpired ? 'EXPIRED' : 'ACTIVE';

        updatedMembership = await tx.memberMembership.update({
          where: { id: updatedMembership.id },
          data: {
            planId: body.planId ?? updatedMembership.planId,
            startDate: nextStart,
            endDate: nextEnd,
            status: updatedMembership.status === 'FROZEN' ? 'FROZEN' : nextMsStatus,
          },
        });

        if (!body.status && existing.status !== 'FROZEN') {
          await tx.member.update({
            where: { id: existing.id },
            data: { status: isExpired ? 'EXPIRED' : 'ACTIVE' },
          });
        }
      } else if (body.planId) {
        const plan = await tx.membershipPlan.findFirst({
          where: { id: body.planId, gymId: existing.gymId },
        });
        if (plan) {
          const nextStart = body.startDate ? parseIstDateNoon(body.startDate) : new Date();
          if (Number.isNaN(nextStart.getTime())) throw new AppError(400, 'INVALID_DATE', 'Invalid membership start date');
          const nextEnd = body.endDate ? parseIstDateNoon(body.endDate) : addDays(nextStart, plan.durationDays);
          if (Number.isNaN(nextEnd.getTime())) throw new AppError(400, 'INVALID_DATE', 'Invalid membership end date');
          const isExpired = nextEnd.getTime() < todayStart.getTime();
          updatedMembership = await tx.memberMembership.create({
            data: {
              gymId: existing.gymId,
              branchId: existing.branchId,
              memberId: existing.id,
              planId: plan.id,
              status: isExpired ? 'EXPIRED' : 'ACTIVE',
              startDate: nextStart,
              endDate: nextEnd,
              sessionsTotal: plan.sessionLimit,
              priceAtPurchase: plan.price,
            },
          });
          if (!body.status) {
            await tx.member.update({
              where: { id: existing.id },
              data: { status: isExpired ? 'EXPIRED' : 'ACTIVE' },
            });
          }
        }
      }
    }

    await recordAuditLog(
      {
        gymId: existing.gymId,
        branchId: existing.branchId,
        actorUserId: req.user!.sub,
        action: isPlanOrDateChange ? 'MEMBERSHIP_ADJUSTED' : 'MEMBER_UPDATED',
        entityType: 'Member',
        entityId: existing.id,
        metadata: {
          reason: body.reason ?? null,
          changedFields: Object.keys(body),
          planId: body.planId ?? null,
          startDate: body.startDate ?? null,
          endDate: body.endDate ?? null,
        },
        ipAddress: req.ip,
      },
      tx
    );

    return { member: { ...member, ...getMemberExtras(member.id) }, membership: updatedMembership };
  });

  res.json({ success: true, data: updated });
}

// PUT /api/members/:id & PATCH /api/members/:id
router.put('/:id', requireModulePermission('members', 'edit', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST']), asyncHandler(handleMemberUpdate));
router.patch('/:id', requireModulePermission('members', 'edit', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST']), asyncHandler(handleMemberUpdate));

// DELETE /api/members/:id (Soft Archive + AuditLog)
router.delete(
  '/:id',
  requireModulePermission('members', 'delete', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    const memberId = String(req.params.id);

    const existing = await prisma.member.findFirst({
      where: { id: memberId, ...(gymId ? { gymId } : {}) },
    });
    if (!existing) throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found');

    const member = await prisma.$transaction(async (tx) => {
      const updated = await tx.member.update({
        where: { id: existing.id },
        data: { status: 'ARCHIVED', archivedAt: new Date() },
      });

      await recordAuditLog(
        {
          gymId: existing.gymId,
          branchId: existing.branchId,
          actorUserId: req.user!.sub,
          action: 'MEMBER_ARCHIVED',
          entityType: 'Member',
          entityId: existing.id,
          metadata: { memberCode: existing.memberCode, fullName: existing.fullName },
          ipAddress: req.ip,
        },
        tx
      );

      return updated;
    });

    const recycleItem = moveToRecycleBin(existing.gymId, {
      entityType: 'member',
      entityId: existing.id,
      title: `${existing.fullName} (${existing.memberCode})`,
      subtitle: existing.phone,
      payload: { status: existing.status },
      deletedBy: req.user!.email,
    });

    logActivity({
      gymId: existing.gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'MEMBER_ARCHIVED',
      module: 'members',
      entityType: 'Member',
      entityId: existing.id,
      entityName: `${existing.fullName} (${existing.memberCode})`,
      before: { status: existing.status },
      after: { status: 'ARCHIVED' },
      reason: 'Moved to Recycle Bin',
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Unknown').slice(0, 60),
      isSuspicious: true,
    });

    res.json({ success: true, data: { member, archived: true, recycleItem } });
  })
);

// POST /api/members/:id/status (Manual Active/Inactive/Frozen override)
router.post(
  '/:id/status',
  requirePermission('members:write'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    const memberId = String(req.params.id);
    const body = z
      .object({
        status: z.enum(['ACTIVE', 'INACTIVE', 'FROZEN']),
        reason: z.string().min(2).max(300),
      })
      .parse(req.body);

    const existing = await prisma.member.findFirst({
      where: { id: memberId, ...(gymId ? { gymId } : {}) },
    });
    if (!existing) throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found');

    const updated = await prisma.member.update({
      where: { id: existing.id },
      data: { status: body.status },
    });

    const override = setMemberOverride(existing.id, {
      manualStatus: body.status,
      reason: body.reason,
      updatedBy: req.user!.email,
    });

    logActivity({
      gymId: existing.gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'MEMBER_STATUS_MANUAL_OVERRIDE',
      module: 'members',
      entityType: 'Member',
      entityId: existing.id,
      entityName: `${existing.fullName} (${existing.memberCode})`,
      before: { status: existing.status },
      after: { status: body.status, isManualOverride: true },
      reason: body.reason,
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Unknown').slice(0, 60),
      isSuspicious: false,
    });

    res.json({
      success: true,
      data: {
        member: {
          ...updated,
          ...getMemberExtras(updated.id),
          isManualOverride: override.isManualOverride,
          manualOverrideReason: override.manualOverrideReason,
        },
      },
    });
  })
);

// POST /api/members/:id/status/reset-auto
router.post(
  '/:id/status/reset-auto',
  requirePermission('members:write'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    const memberId = String(req.params.id);

    const existing = await prisma.member.findFirst({
      where: { id: memberId, ...(gymId ? { gymId } : {}) },
      include: { memberships: true },
    });
    if (!existing) throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found');

    clearMemberOverride(existing.id);
    const autoStatus = computeAutoMemberStatus({
      currentStatus: existing.status,
      isManualOverride: false,
      memberships: existing.memberships,
    });

    const updated = await prisma.member.update({
      where: { id: existing.id },
      data: { status: autoStatus },
    });

    logActivity({
      gymId: existing.gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'MEMBER_STATUS_RESET_AUTO',
      module: 'members',
      entityType: 'Member',
      entityId: existing.id,
      entityName: `${existing.fullName} (${existing.memberCode})`,
      before: { status: existing.status },
      after: { status: autoStatus, isManualOverride: false },
      reason: 'Reset to automatic membership status',
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Unknown').slice(0, 60),
      isSuspicious: false,
    });

    res.json({
      success: true,
      data: {
        member: {
          ...updated,
          ...getMemberExtras(updated.id),
          isManualOverride: false,
          manualOverrideReason: null,
        },
      },
    });
  })
);

// POST /api/members/:id/revert (Revert member fields from an audit/activity snapshot)
router.post(
  '/:id/revert',
  requirePermission('members:write'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    const memberId = String(req.params.id);
    const { fullName, phone, email, status, reason } = z
      .object({
        fullName: z.string().min(2).max(120).optional(),
        phone: z.string().min(6).max(20).optional(),
        email: z.string().email().optional().nullable(),
        status: z.nativeEnum(MemberStatus).optional(),
        reason: z.string().max(300).optional(),
      })
      .parse(req.body ?? {});

    const existing = await prisma.member.findFirst({
      where: { id: memberId, ...(gymId ? { gymId } : {}) },
    });
    if (!existing) throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found');

    const updated = await prisma.member.update({
      where: { id: existing.id },
      data: {
        ...(fullName ? { fullName } : {}),
        ...(phone ? { phone } : {}),
        ...(email !== undefined ? { email } : {}),
        ...(status ? { status } : {}),
      },
    });

    logActivity({
      gymId: existing.gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'MEMBER_REVERTED',
      module: 'members',
      entityType: 'Member',
      entityId: existing.id,
      entityName: `${existing.fullName} (${existing.memberCode})`,
      before: { fullName: existing.fullName, phone: existing.phone, status: existing.status },
      after: { fullName: updated.fullName, phone: updated.phone, status: updated.status },
      reason: reason ?? 'Reverted from change history',
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Unknown').slice(0, 60),
      isSuspicious: false,
    });

    res.json({ success: true, data: { member: { ...updated, ...getMemberExtras(updated.id) } } });
  })
);

async function handleRenewOrAssign(req: any, res: any) {
  const gymId = req.tenantGymId;
  const memberId = String(req.params.id);
  const body = assignMembershipSchema.parse(req.body);

  const member = await prisma.member.findFirst({
    where: { id: memberId, ...(gymId ? { gymId } : {}) },
    include: {
      memberships: {
        where: { status: 'ACTIVE' },
        orderBy: { endDate: 'desc' },
        take: 1,
      },
    },
  });
  if (!member) throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found');

  const plan = await prisma.membershipPlan.findFirst({
    where: { id: body.planId, gymId: member.gymId, isActive: true },
  });
  if (!plan) throw new AppError(404, 'PLAN_NOT_FOUND', 'Membership plan not found or inactive');

  const latestActive = member.memberships[0];
  const computed = computeRenewalDates(latestActive?.endDate ?? null, plan.durationDays);
  const startDate = body.startDate ? parseValidDate(body.startDate, 'membership start date') : computed.startDate;
  const endDate = body.endDate ? parseValidDate(body.endDate, 'membership end date') : addDays(startDate, plan.durationDays);

  const result = await prisma.$transaction(async (tx) => {
    let payment = null;
    const subtotal = Number(plan.price);
    const discount = Math.min(subtotal, body.discount);
    enforceStaffDiscountLimit(member.gymId, req.user!.sub, subtotal, discount);
    const taxable = Math.max(0, subtotal - discount);
    const gstRate = Number(plan.gstRate);
    const gstAmount = Number(((taxable * gstRate) / 100).toFixed(2));
    const totalAmount = Number((taxable + gstAmount).toFixed(2));
    const paidNow = Math.min(totalAmount, body.paidAmount ?? 0);
    const dueAmount = Math.max(0, Number((totalAmount - paidNow).toFixed(2)));
    const hasInvoiceDue = Boolean(body.createInvoice && dueAmount > 0);

    const membership = await tx.memberMembership.create({
      data: {
        gymId: member.gymId,
        branchId: member.branchId,
        memberId: member.id,
        planId: plan.id,
        status: hasInvoiceDue ? 'PENDING' : 'ACTIVE',
        startDate,
        endDate,
        sessionsTotal: plan.sessionLimit,
        priceAtPurchase: plan.price,
        notes: body.notes ?? null,
      },
      include: { plan: true },
    });

    await tx.member.update({
      where: { id: member.id },
      data: { status: hasInvoiceDue ? (paidNow > 0 ? 'ACTIVE' : 'EXPIRED') : 'ACTIVE' },
    });

    let invoice = null;

    if (body.createInvoice) {
      const invStatus: InvoiceStatus =
        dueAmount <= 0 ? 'PAID' : paidNow > 0 ? 'PARTIALLY_PAID' : 'ISSUED';
      const invNum = `INV-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

      invoice = await tx.invoice.create({
        data: {
          gymId: member.gymId,
          branchId: member.branchId,
          memberId: member.id,
          membershipId: membership.id,
          invoiceNumber: invNum,
          subtotal,
          discount,
          gstRate,
          gstAmount,
          totalAmount,
          paidAmount: paidNow,
          dueAmount,
          status: invStatus,
          dueDate: body.dueDate ? parseValidDate(body.dueDate, 'due date') : addDays(new Date(), 7),
          notes: body.notes ?? null,
        },
      });

      if (paidNow > 0) {
        payment = await tx.payment.create({
          data: {
            gymId: member.gymId,
            branchId: member.branchId,
            memberId: member.id,
            invoiceId: invoice.id,
            amount: paidNow,
            method: body.paymentMode,
            status: 'COMPLETED',
            isAdvance: dueAmount > 0,
            recordedByUserId: req.user!.sub,
            paidAt: body.paymentDate ? parseValidDate(body.paymentDate, 'payment date') : new Date(),
            notes: body.notes ?? null,
          },
        });
      }
    }

    const renewal = addRenewalRecord({
      gymId: member.gymId,
      memberId: member.id,
      membershipId: membership.id,
      planId: plan.id,
      planName: plan.name,
      startDate,
      endDate,
      amountPaid: paidNow,
      discount,
      paymentMode: body.paymentMode,
      notes: body.notes ?? null,
      createdBy: req.user!.email,
    });

    await recordAuditLog(
      {
        gymId: member.gymId,
        branchId: member.branchId,
        actorUserId: req.user!.sub,
        action: 'MEMBERSHIP_RENEWED',
        entityType: 'Member',
        entityId: member.id,
        metadata: { membershipId: membership.id, planName: plan.name, endDate, paidNow },
        ipAddress: req.ip,
      },
      tx
    );

    return { membership, invoice, payment, renewal };
  });

  res.status(201).json({ success: true, data: result });
}

// POST /api/members/:id/memberships & POST /api/members/:id/renew
router.post('/:id/memberships', requirePermission('members:write'), asyncHandler(handleRenewOrAssign));
router.post('/:id/renew', requirePermission('members:write'), asyncHandler(handleRenewOrAssign));

// POST /api/members/:id/collect-due
router.post(
  '/:id/collect-due',
  requirePermission('billing:write'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    const memberId = String(req.params.id);
    const body = collectDueSchema.parse(req.body);

    const member = await prisma.member.findFirst({
      where: { id: memberId, ...(gymId ? { gymId } : {}) },
    });
    if (!member) throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found');

    const result = await prisma.$transaction(async (tx) => {
      const invoice = body.invoiceId
        ? await tx.invoice.findFirst({ where: { id: body.invoiceId, memberId: member.id, gymId: member.gymId } })
        : await tx.invoice.findFirst({
            where: { memberId: member.id, gymId: member.gymId, dueAmount: { gt: 0 } },
            orderBy: { dueDate: 'asc' },
          });

      if (!invoice) {
        throw new AppError(404, 'NO_PENDING_INVOICE', 'No pending due invoice found for this member');
      }
      if (invoice.status === 'CANCELLED' || invoice.status === 'REFUNDED') {
        throw new AppError(400, 'INVALID_INVOICE_STATUS', 'Cannot collect due for cancelled/refunded invoice');
      }
      if (body.amount > Number(invoice.dueAmount) + 0.01) {
        throw new AppError(400, 'OVERPAYMENT_NOT_ALLOWED', 'Amount exceeds pending due');
      }

      const payment = await tx.payment.create({
        data: {
          gymId: invoice.gymId,
          branchId: invoice.branchId,
          memberId: invoice.memberId,
          invoiceId: invoice.id,
          amount: body.amount,
          method: body.paymentMode,
          status: 'COMPLETED',
          isAdvance: false,
          recordedByUserId: req.user!.sub,
          notes: body.notes ?? 'Due collected',
        },
      });

      const newPaid = Number((Number(invoice.paidAmount) + body.amount).toFixed(2));
      const newDue = Math.max(0, Number((Number(invoice.totalAmount) - newPaid).toFixed(2)));
      const newStatus: InvoiceStatus = newDue <= 0 ? 'PAID' : 'PARTIALLY_PAID';

      const updatedInvoice = await tx.invoice.update({
        where: { id: invoice.id },
        data: { paidAmount: newPaid, dueAmount: newDue, status: newStatus },
      });

      if (newDue <= 0) {
        const todayStart = getIstDayBounds(new Date()).start;
        if (invoice.membershipId) {
          const ms = await tx.memberMembership.findFirst({
            where: { id: invoice.membershipId, gymId: invoice.gymId },
          });
          if (ms && ms.status === 'PENDING' && new Date(ms.endDate).getTime() >= todayStart.getTime()) {
            await tx.memberMembership.update({
              where: { id: ms.id },
              data: { status: 'ACTIVE' },
            });
          }
        }
        const remainingUnpaid = await tx.invoice.count({
          where: {
            memberId: member.id,
            gymId: invoice.gymId,
            dueAmount: { gt: 0 },
            status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] },
          },
        });
        const activeMembership = await tx.memberMembership.findFirst({
          where: {
            memberId: member.id,
            gymId: invoice.gymId,
            status: 'ACTIVE',
            endDate: { gte: todayStart },
          },
        });
        if (remainingUnpaid === 0 && activeMembership && member.status === 'EXPIRED') {
          await tx.member.update({
            where: { id: member.id },
            data: { status: 'ACTIVE' },
          });
        }
      }

      await recordAuditLog(
        {
          gymId: invoice.gymId,
          branchId: invoice.branchId,
          actorUserId: req.user!.sub,
          action: 'DUE_COLLECTED',
          entityType: 'Member',
          entityId: member.id,
          metadata: { invoiceId: invoice.id, paymentId: payment.id, amount: body.amount, mode: body.paymentMode },
          ipAddress: req.ip,
        },
        tx
      );

      return { payment, invoice: updatedInvoice };
    });

    res.status(201).json({ success: true, data: result });
  })
);

// POST /api/members/:id/extend
router.post(
  '/:id/extend',
  requirePermission('members:write'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    const memberId = String(req.params.id);
    const { days, reason } = extendSchema.parse(req.body);

    const membership = await prisma.memberMembership.findFirst({
      where: { memberId, ...(gymId ? { gymId } : {}) },
      orderBy: { endDate: 'desc' },
    });
    if (!membership) throw new AppError(404, 'MEMBERSHIP_NOT_FOUND', 'No membership found for member');

    const newEndDate = addDays(membership.endDate, days);
    const updated = await prisma.$transaction(async (tx) => {
      const m = await tx.memberMembership.update({
        where: { id: membership.id },
        data: {
          endDate: newEndDate,
          status: membership.status === 'EXPIRED' ? 'ACTIVE' : membership.status,
        },
      });
      await tx.member.update({
        where: { id: memberId },
        data: { status: 'ACTIVE' },
      });
      await recordAuditLog(
        {
          gymId: membership.gymId,
          branchId: membership.branchId,
          actorUserId: req.user!.sub,
          action: 'MEMBERSHIP_EXTENDED',
          entityType: 'Member',
          entityId: memberId,
          metadata: { membershipId: membership.id, days, reason, newEndDate },
          ipAddress: req.ip,
        },
        tx
      );
      return m;
    });

    res.json({ success: true, data: { membership: updated } });
  })
);

// POST /api/members/:id/memberships/:membershipId/freeze
router.post(
  '/:id/memberships/:membershipId/freeze',
  requirePermission('members:write'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    const memberId = String(req.params.id);
    const membershipId = String(req.params.membershipId);

    const membership = await prisma.memberMembership.findFirst({
      where: { id: membershipId, memberId, ...(gymId ? { gymId } : {}) },
    });
    if (!membership) throw new AppError(404, 'MEMBERSHIP_NOT_FOUND', 'Membership not found');
    if (membership.status !== 'ACTIVE') {
      throw new AppError(400, 'INVALID_STATE', 'Only active memberships can be frozen');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const m = await tx.memberMembership.update({
        where: { id: membership.id },
        data: { status: 'FROZEN', frozenAt: new Date() },
      });
      await tx.member.update({
        where: { id: memberId },
        data: { status: 'FROZEN' },
      });
      await recordAuditLog(
        {
          gymId: membership.gymId,
          branchId: membership.branchId,
          actorUserId: req.user!.sub,
          action: 'MEMBERSHIP_FROZEN',
          entityType: 'Member',
          entityId: memberId,
          metadata: { membershipId },
          ipAddress: req.ip,
        },
        tx
      );
      return m;
    });

    res.json({ success: true, data: { membership: updated } });
  })
);

// POST /api/members/:id/memberships/:membershipId/unfreeze
router.post(
  '/:id/memberships/:membershipId/unfreeze',
  requirePermission('members:write'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    const memberId = String(req.params.id);
    const membershipId = String(req.params.membershipId);

    const membership = await prisma.memberMembership.findFirst({
      where: { id: membershipId, memberId, ...(gymId ? { gymId } : {}) },
    });
    if (!membership) throw new AppError(404, 'MEMBERSHIP_NOT_FOUND', 'Membership not found');
    if (membership.status !== 'FROZEN' || !membership.frozenAt) {
      throw new AppError(400, 'INVALID_STATE', 'Membership is not currently frozen');
    }

    const { newEndDate, frozenDaysAdded } = computeUnfreezeEndDate(
      membership.endDate,
      membership.frozenAt
    );

    const updated = await prisma.$transaction(async (tx) => {
      const m = await tx.memberMembership.update({
        where: { id: membership.id },
        data: {
          status: 'ACTIVE',
          frozenAt: null,
          endDate: newEndDate,
          freezeDaysUsed: { increment: frozenDaysAdded },
        },
      });
      await tx.member.update({
        where: { id: memberId },
        data: { status: 'ACTIVE' },
      });
      await recordAuditLog(
        {
          gymId: membership.gymId,
          branchId: membership.branchId,
          actorUserId: req.user!.sub,
          action: 'MEMBERSHIP_UNFROZEN',
          entityType: 'Member',
          entityId: memberId,
          metadata: { membershipId, frozenDaysAdded, newEndDate },
          ipAddress: req.ip,
        },
        tx
      );
      return m;
    });

    res.json({ success: true, data: { membership: updated, frozenDaysAdded } });
  })
);

// POST /api/members/:id/memberships/:membershipId/extend
router.post(
  '/:id/memberships/:membershipId/extend',
  requirePermission('members:write'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    const memberId = String(req.params.id);
    const membershipId = String(req.params.membershipId);
    const { days, reason } = extendSchema.parse(req.body);

    const membership = await prisma.memberMembership.findFirst({
      where: { id: membershipId, memberId, ...(gymId ? { gymId } : {}) },
    });
    if (!membership) throw new AppError(404, 'MEMBERSHIP_NOT_FOUND', 'Membership not found');

    const newEndDate = addDays(membership.endDate, days);
    const updated = await prisma.$transaction(async (tx) => {
      const m = await tx.memberMembership.update({
        where: { id: membership.id },
        data: {
          endDate: newEndDate,
          status: membership.status === 'EXPIRED' ? 'ACTIVE' : membership.status,
        },
      });
      await tx.member.update({
        where: { id: memberId },
        data: { status: 'ACTIVE' },
      });
      await recordAuditLog(
        {
          gymId: membership.gymId,
          branchId: membership.branchId,
          actorUserId: req.user!.sub,
          action: 'MEMBERSHIP_EXTENDED',
          entityType: 'Member',
          entityId: memberId,
          metadata: { membershipId, days, reason, newEndDate },
          ipAddress: req.ip,
        },
        tx
      );
      return m;
    });

    res.json({ success: true, data: { membership: updated } });
  })
);

// POST /api/members/:id/memberships/:membershipId/transfer
router.post(
  '/:id/memberships/:membershipId/transfer',
  requirePermission('members:write'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    const memberId = String(req.params.id);
    const membershipId = String(req.params.membershipId);
    const { targetMemberId, reason } = transferSchema.parse(req.body);

    if (targetMemberId === memberId) {
      throw new AppError(400, 'INVALID_TRANSFER', 'Cannot transfer membership to the same member');
    }

    const membership = await prisma.memberMembership.findFirst({
      where: { id: membershipId, memberId, ...(gymId ? { gymId } : {}) },
    });
    if (!membership) throw new AppError(404, 'MEMBERSHIP_NOT_FOUND', 'Membership not found');
    if (membership.status !== 'ACTIVE') {
      throw new AppError(400, 'INVALID_STATE', 'Only active memberships can be transferred');
    }

    const targetMember = await prisma.member.findFirst({
      where: { id: targetMemberId, gymId: membership.gymId, status: { not: 'ARCHIVED' } },
    });
    if (!targetMember) {
      throw new AppError(404, 'TARGET_MEMBER_NOT_FOUND', 'Target member not found in this gym');
    }

    const transferred = await prisma.$transaction(async (tx) => {
      const m = await tx.memberMembership.update({
        where: { id: membership.id },
        data: {
          memberId: targetMember.id,
          branchId: targetMember.branchId,
          notes: reason ? `Transferred from ${memberId}: ${reason}` : membership.notes,
        },
      });
      await tx.member.update({
        where: { id: targetMember.id },
        data: { status: 'ACTIVE' },
      });
      const sourceMember = await tx.member.findUnique({
        where: { id: memberId },
        include: { memberships: true },
      });
      if (sourceMember) {
        const nextSourceStatus = computeAutoMemberStatus({
          currentStatus: sourceMember.status,
          isManualOverride: Boolean(getMemberOverride(memberId)),
          memberships: sourceMember.memberships,
        });
        if (nextSourceStatus !== sourceMember.status) {
          await tx.member.update({
            where: { id: sourceMember.id },
            data: { status: nextSourceStatus },
          });
        }
      }
      await recordAuditLog(
        {
          gymId: membership.gymId,
          branchId: membership.branchId,
          actorUserId: req.user!.sub,
          action: 'MEMBERSHIP_TRANSFERRED',
          entityType: 'Member',
          entityId: memberId,
          metadata: { membershipId, fromMemberId: memberId, toMemberId: targetMember.id, reason },
          ipAddress: req.ip,
        },
        tx
      );
      return m;
    });

    res.json({ success: true, data: { membership: transferred } });
  })
);

export default router;
