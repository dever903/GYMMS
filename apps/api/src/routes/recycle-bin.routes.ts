import { Router } from 'express';
import { z } from 'zod';
import {
  listRecycleBin,
  logActivity,
  popRecycleItem,
  RecycleEntityType,
  restoreSpendFromRecycle,
} from '../lib/luxury-store';
import { prisma } from '../lib/prisma';
import { requireAuth, requireModulePermission, requireTenant } from '../middleware/auth';
import { AppError, asyncHandler } from '../utils/errors';
import { computeAutoMemberStatus } from '../utils/member-status';

const router = Router();
router.use(requireAuth, requireTenant);

const bulkRestoreSchema = z.object({
  ids: z.array(z.string().min(1)).min(1),
});

const purgeSchema = z.object({
  confirmText: z.string().min(1),
});

async function restoreItemToDb(gymId: string, id: string, actorEmail: string, actorId: string, actorRole: string, ip: string) {
  const item = listRecycleBin(gymId).find((r) => r.id === id);
  if (!item) return null;

  if (item.entityType === 'member') {
    const member = await prisma.member.findFirst({
      where: { id: item.entityId, gymId },
      include: { memberships: true },
    });
    if (!member) {
      throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member record no longer exists in database');
    }
    const autoStatus = computeAutoMemberStatus({
      currentStatus: member.status === 'ARCHIVED' ? 'ACTIVE' : member.status,
      isManualOverride: false,
      memberships: member.memberships,
    });
    await prisma.member.update({
      where: { id: item.entityId },
      data: { status: autoStatus, archivedAt: null },
    });
  } else if (item.entityType === 'plan') {
    await prisma.membershipPlan.update({
      where: { id: item.entityId },
      data: { isActive: true },
    });
  } else if (item.entityType === 'spend') {
    restoreSpendFromRecycle(item);
  } else {
    throw new AppError(
      400,
      'UNSUPPORTED_RESTORE',
      `Restoring "${item.entityType}" records from the recycle bin is not supported.`
    );
  }

  popRecycleItem(gymId, id);

  logActivity({
    gymId,
    actorId,
    actorName: actorEmail,
    actorRole,
    action: 'RECYCLE_BIN_RESTORED',
    module: 'recycle_bin',
    entityType: item.entityType,
    entityId: item.entityId,
    entityName: item.title,
    before: null,
    after: { restored: true },
    reason: null,
    ip,
    device: 'Web',
    isSuspicious: false,
  });

  return item;
}

// GET /api/recycle-bin
router.get(
  '/',
  requireModulePermission('recycleBin', 'view', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const typeParam = typeof req.query.entityType === 'string' ? req.query.entityType : undefined;
    const items = listRecycleBin(gymId, typeParam as RecycleEntityType | undefined);

    res.json({ success: true, data: { items } });
  })
);

// POST /api/recycle-bin/bulk-restore
router.post(
  '/bulk-restore',
  requireModulePermission('recycleBin', 'restore', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const { ids } = bulkRestoreSchema.parse(req.body);
    const restored: string[] = [];
    for (const id of ids) {
      const item = await restoreItemToDb(
        gymId,
        id,
        req.user!.email,
        req.user!.sub,
        req.user!.role,
        req.ip ?? '127.0.0.1'
      );
      if (item) restored.push(item.id);
    }

    res.json({ success: true, data: { restoredCount: restored.length, restoredIds: restored } });
  })
);

// POST /api/recycle-bin/:id/restore
router.post(
  '/:id/restore',
  requireModulePermission('recycleBin', 'restore', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const item = await restoreItemToDb(
      gymId,
      String(req.params.id),
      req.user!.email,
      req.user!.sub,
      req.user!.role,
      req.ip ?? '127.0.0.1'
    );
    if (!item) throw new AppError(404, 'RECYCLE_ITEM_NOT_FOUND', 'Recycle bin item not found');

    res.json({ success: true, data: { restored: true, item } });
  })
);

// DELETE /api/recycle-bin/:id/purge (requires typed confirmation)
router.delete(
  '/:id/purge',
  requireModulePermission('recycleBin', 'delete', ['SUPER_ADMIN', 'GYM_OWNER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const { confirmText } = purgeSchema.parse(req.body ?? {});
    const item = listRecycleBin(gymId).find((r) => r.id === String(req.params.id));
    if (!item) throw new AppError(404, 'RECYCLE_ITEM_NOT_FOUND', 'Recycle bin item not found');

    if (confirmText.trim().toUpperCase() !== 'DELETE' && confirmText.trim() !== item.title) {
      throw new AppError(
        400,
        'CONFIRMATION_REQUIRED',
        'Please type DELETE or the exact item title to permanently purge this record'
      );
    }

    popRecycleItem(gymId, item.id);

    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'RECYCLE_BIN_PURGED',
      module: 'recycle_bin',
      entityType: item.entityType,
      entityId: item.entityId,
      entityName: item.title,
      before: item.payload,
      after: null,
      reason: 'Permanent purge',
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Unknown').slice(0, 60),
      isSuspicious: true,
    });

    res.json({ success: true, data: { purged: true, id: item.id } });
  })
);

export default router;
