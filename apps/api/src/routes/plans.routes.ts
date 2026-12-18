import { PlanType, Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireModulePermission, requirePermission, requireTenant } from '../middleware/auth';
import { AppError, asyncHandler } from '../utils/errors';

const router = Router();
router.use(requireAuth, requireTenant);

const createPlanSchema = z.object({
  branchId: z.string().optional().nullable(),
  name: z.string().min(2).max(120),
  description: z.string().max(500).optional().nullable(),
  planType: z.nativeEnum(PlanType),
  durationDays: z.coerce.number().int().positive().max(3650),
  sessionLimit: z.coerce.number().int().positive().optional().nullable(),
  price: z.coerce.number().nonnegative(),
  gstRate: z.coerce.number().min(0).max(100).default(18),
  isActive: z.boolean().default(true),
});

const updatePlanSchema = createPlanSchema.partial();

// GET /api/plans
router.get(
  '/',
  requirePermission('plans:read'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    const where: Prisma.MembershipPlanWhereInput = {
      ...(gymId ? { gymId } : {}),
    };

    if (req.query.isActive === 'true') where.isActive = true;
    if (req.query.isActive === 'false') where.isActive = false;
    if (typeof req.query.planType === 'string' && req.query.planType in PlanType) {
      where.planType = req.query.planType as PlanType;
    }
    if (typeof req.query.branchId === 'string' && req.query.branchId) {
      where.branchId = req.query.branchId;
    }

    const plans = await prisma.membershipPlan.findMany({
      where,
      orderBy: [{ isActive: 'desc' }, { price: 'asc' }],
      include: {
        branch: { select: { id: true, name: true } },
        _count: { select: { memberships: true } },
      },
    });

    res.json({ success: true, data: { plans } });
  })
);

// POST /api/plans
router.post(
  '/',
  requireModulePermission('plans', 'add', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const body = createPlanSchema.parse(req.body);

    const branchIdClean = body.branchId?.trim() ? body.branchId.trim() : null;
    if (branchIdClean) {
      const branch = await prisma.branch.findFirst({
        where: { id: branchIdClean, gymId },
      });
      if (!branch) throw new AppError(404, 'BRANCH_NOT_FOUND', 'Branch not found in this gym');
    }

    const plan = await prisma.membershipPlan.create({
      data: {
        gymId,
        branchId: branchIdClean,
        name: body.name,
        description: body.description?.trim() ? body.description.trim() : null,
        planType: body.planType,
        durationDays: body.durationDays,
        sessionLimit: body.sessionLimit ?? null,
        price: body.price,
        gstRate: body.gstRate,
        isActive: body.isActive,
      },
    });

    res.status(201).json({ success: true, data: { plan } });
  })
);

// PATCH /api/plans/:id
router.patch(
  '/:id',
  requireModulePermission('plans', 'edit', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    const planId = String(req.params.id);
    const body = updatePlanSchema.parse(req.body);

    const existing = await prisma.membershipPlan.findFirst({
      where: { id: planId, ...(gymId ? { gymId } : {}) },
    });
    if (!existing) throw new AppError(404, 'PLAN_NOT_FOUND', 'Membership plan not found');

    const branchIdClean =
      body.branchId === undefined ? undefined : body.branchId?.trim() ? body.branchId.trim() : null;
    if (branchIdClean) {
      const branch = await prisma.branch.findFirst({
        where: { id: branchIdClean, gymId: existing.gymId },
      });
      if (!branch) throw new AppError(404, 'BRANCH_NOT_FOUND', 'Branch not found for this gym');
    }

    const plan = await prisma.membershipPlan.update({
      where: { id: existing.id },
      data: {
        ...body,
        ...(branchIdClean !== undefined ? { branchId: branchIdClean } : {}),
      },
    });

    res.json({ success: true, data: { plan } });
  })
);

// DELETE /api/plans/:id (deactivates plan so historical memberships remain intact)
router.delete(
  '/:id',
  requireModulePermission('plans', 'delete', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    const planId = String(req.params.id);

    const existing = await prisma.membershipPlan.findFirst({
      where: { id: planId, ...(gymId ? { gymId } : {}) },
    });
    if (!existing) throw new AppError(404, 'PLAN_NOT_FOUND', 'Membership plan not found');

    const plan = await prisma.membershipPlan.update({
      where: { id: existing.id },
      data: { isActive: false },
    });

    res.json({ success: true, data: { plan, deactivated: true } });
  })
);

export default router;
