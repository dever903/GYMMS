import { Router } from 'express';
import { z } from 'zod';
import {
  createTrainer,
  findTrainerById,
  listMemberIdsForTrainer,
  listRenewalsForGym,
  listTrainers,
  recordTrainerPayout,
  setMemberExtras,
  updateTrainer,
} from '../lib/dashboard-store';
import { createSpendEntry, findStaffByUserId, listSpendCategories } from '../lib/luxury-store';
import { prisma } from '../lib/prisma';
import { requireAuth, requireModulePermission, requireTenant } from '../middleware/auth';
import { recordAuditLog } from '../utils/audit';
import { AppError, asyncHandler } from '../utils/errors';
import { getIstExpiryWindows } from '../utils/ist-date';

const router = Router();
router.use(requireAuth, requireTenant);

const trainerCreateSchema = z.object({
  fullName: z.string().min(2).max(120),
  phone: z.string().min(6).max(20),
  email: z.string().email().optional().nullable().or(z.literal('')),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).default('MALE'),
  photoUrl: z.string().max(200000).optional().nullable(),
  specialization: z.string().min(2).max(120),
  experienceYears: z.coerce.number().int().min(0).max(50).default(1),
  joiningDate: z.string().optional(),
  salaryType: z.enum(['FIXED', 'PER_MEMBER']).default('FIXED'),
  salaryAmount: z.coerce.number().nonnegative(),
  idProofUrl: z.string().max(200000).optional().nullable(),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
  notes: z.string().max(500).optional().nullable(),
});

const trainerUpdateSchema = trainerCreateSchema.partial();

const assignSchema = z.object({
  memberId: z.string().min(1),
  action: z.enum(['assign', 'unassign', 'transfer']).default('assign'),
  targetTrainerId: z.string().optional(),
});

const payoutSchema = z.object({
  amount: z.coerce.number().positive(),
  paidAt: z.string().optional(),
  mode: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER']).default('BANK_TRANSFER'),
  note: z.string().max(300).optional().nullable(),
});

// GET /api/trainers
router.get(
  '/',
  requireModulePermission('trainers', 'view', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'TRAINER', 'RECEPTIONIST', 'ACCOUNTANT']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const rawTrainers = listTrainers(gymId);
    const staffAccess = findStaffByUserId(gymId, req.user!.sub);
    const hidePhone = Boolean(staffAccess?.permissions.restrictions.hidePhone);
    const maskPhone = (phone: string) => (hidePhone ? '******' + phone.slice(-4) : phone);
    const windows = getIstExpiryWindows(7, 15);
    const renewals = listRenewalsForGym(gymId);

    const members = await prisma.member.findMany({
      where: { gymId, status: { not: 'ARCHIVED' } },
      include: {
        memberships: { orderBy: { endDate: 'desc' }, take: 1, include: { plan: { select: { name: true } } } },
      },
    });

    const memberMap = new Map(members.map((m) => [m.id, m]));

    const enriched = rawTrainers.map((t) => {
      const assignedIds = listMemberIdsForTrainer(t.id).filter((id) => memberMap.has(id));
      const assignedList = assignedIds.map((id) => {
        const m = memberMap.get(id)!;
        const latestMs = m.memberships[0];
        return {
          id: m.id,
          memberCode: m.memberCode,
          fullName: m.fullName,
          phone: maskPhone(m.phone),
          status: m.status,
          planName: latestMs?.plan?.name ?? 'No Plan',
          endDate: latestMs?.endDate ?? null,
        };
      });

      const expiringSoonCount = assignedList.filter(
        (m) => m.endDate && m.endDate >= windows.todayStart && m.endDate <= windows.soonEnd
      ).length;

      const assignedIdSet = new Set(assignedIds);
      const renewedCount = renewals.filter((r) => assignedIdSet.has(r.memberId)).length;

      return {
        ...t,
        phone: maskPhone(t.phone),
        assignedMembers: assignedIds.length,
        assignedMemberList: assignedList,
        expiringSoonCount,
        renewedCount,
      };
    });

    res.json({ success: true, data: { trainers: enriched } });
  })
);

// POST /api/trainers
router.post(
  '/',
  requireModulePermission('trainers', 'add', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const body = trainerCreateSchema.parse(req.body);
    const trainer = createTrainer(gymId, {
      fullName: body.fullName,
      phone: body.phone,
      email: body.email === '' ? null : body.email ?? null,
      gender: body.gender,
      photoUrl: body.photoUrl?.trim() ? body.photoUrl.trim() : null,
      specialization: body.specialization,
      experienceYears: body.experienceYears,
      joiningDate: body.joiningDate?.trim() ? new Date(body.joiningDate) : new Date(),
      salaryType: body.salaryType,
      salaryAmount: body.salaryAmount,
      idProofUrl: body.idProofUrl?.trim() ? body.idProofUrl.trim() : null,
      status: body.status,
      notes: body.notes?.trim() ? body.notes.trim() : null,
    });

    res.status(201).json({ success: true, data: { trainer } });
  })
);

// PUT /api/trainers/:id
router.put(
  '/:id',
  requireModulePermission('trainers', 'edit', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const body = trainerUpdateSchema.parse(req.body);
    const updated = updateTrainer(gymId, String(req.params.id), {
      ...body,
      email: body.email === '' ? null : body.email,
      joiningDate: body.joiningDate ? new Date(body.joiningDate) : undefined,
    });

    if (!updated) throw new AppError(404, 'TRAINER_NOT_FOUND', 'Trainer not found');
    res.json({ success: true, data: { trainer: updated } });
  })
);

// POST /api/trainers/:id/assign
router.post(
  '/:id/assign',
  requireModulePermission('trainers', 'edit', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'RECEPTIONIST']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const trainerId = String(req.params.id);
    const trainer = findTrainerById(gymId, trainerId);
    if (!trainer) throw new AppError(404, 'TRAINER_NOT_FOUND', 'Trainer not found');

    const body = assignSchema.parse(req.body);
    const member = await prisma.member.findFirst({
      where: { id: body.memberId, gymId, status: { not: 'ARCHIVED' } },
    });
    if (!member) throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found');

    if (body.action === 'unassign') {
      setMemberExtras(member.id, { trainerId: null });
    } else if (body.action === 'transfer') {
      if (!body.targetTrainerId) {
        throw new AppError(400, 'TARGET_TRAINER_REQUIRED', 'targetTrainerId is required for transfer');
      }
      const target = findTrainerById(gymId, body.targetTrainerId);
      if (!target || target.status !== 'ACTIVE') {
        throw new AppError(404, 'TARGET_TRAINER_NOT_FOUND', 'Active target trainer not found');
      }
      setMemberExtras(member.id, { trainerId: target.id });
    } else {
      setMemberExtras(member.id, { trainerId: trainer.id });
    }

    await recordAuditLog({
      gymId,
      branchId: member.branchId,
      actorUserId: req.user!.sub,
      action: `TRAINER_MEMBER_${body.action.toUpperCase()}`,
      entityType: 'Trainer',
      entityId: trainer.id,
      metadata: { memberId: member.id, targetTrainerId: body.targetTrainerId ?? null },
      ipAddress: req.ip,
    });

    res.json({ success: true, data: { updated: true, memberId: member.id } });
  })
);

// POST /api/trainers/:id/payout (auto-creates Salary Expense)
router.post(
  '/:id/payout',
  requireModulePermission('trainers', 'edit', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'ACCOUNTANT']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const body = payoutSchema.parse(req.body);
    const result = recordTrainerPayout(gymId, String(req.params.id), {
      amount: body.amount,
      paidAt: body.paidAt ? new Date(body.paidAt) : new Date(),
      mode: body.mode,
      note: body.note ?? null,
    });

    if (!result) throw new AppError(404, 'TRAINER_NOT_FOUND', 'Trainer not found');

    const salaryCat =
      listSpendCategories(gymId).find((c) => c.name === 'Staff Salary') ??
      listSpendCategories(gymId)[0];
    let spendEntryId: string | null = null;
    if (salaryCat) {
      const entry = createSpendEntry(gymId, {
        categoryId: salaryCat.id,
        amount: body.amount,
        date: result.payout.paidAt,
        paymentMode: body.mode,
        vendor: result.trainer.fullName,
        notes: `Trainer payout: ${result.trainer.fullName}${body.note ? ` (${body.note})` : ''}`,
        referenceId: result.payout.id,
      });
      spendEntryId = entry.id;
    }

    await recordAuditLog({
      gymId,
      actorUserId: req.user!.sub,
      action: 'TRAINER_PAYOUT_RECORDED',
      entityType: 'Trainer',
      entityId: result.trainer.id,
      metadata: { payoutId: result.payout.id, spendEntryId, amount: body.amount },
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, data: result });
  })
);

// PATCH /api/trainers/:id/deactivate
router.patch(
  '/:id/deactivate',
  requireModulePermission('trainers', 'delete', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const trainerId = String(req.params.id);
    const trainer = findTrainerById(gymId, trainerId);
    if (!trainer) throw new AppError(404, 'TRAINER_NOT_FOUND', 'Trainer not found');

    const assignedIds = listMemberIdsForTrainer(trainerId);
    if (assignedIds.length > 0) {
      const activeAssignedCount = await prisma.member.count({
        where: { id: { in: assignedIds }, gymId, status: { not: 'ARCHIVED' } },
      });
      if (activeAssignedCount > 0) {
        throw new AppError(
          409,
          'TRAINER_HAS_MEMBERS',
          `Cannot deactivate trainer while ${activeAssignedCount} active member(s) are still assigned. Reassign them first.`
        );
      }
    }

    const updated = updateTrainer(gymId, trainerId, { status: 'INACTIVE' });
    res.json({ success: true, data: { trainer: updated } });
  })
);

export default router;
