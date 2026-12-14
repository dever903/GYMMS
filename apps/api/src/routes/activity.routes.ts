import { Router } from 'express';
import { listActivityLogs } from '../lib/luxury-store';
import { requireAuth, requireModulePermission, requireTenant } from '../middleware/auth';
import { AppError, asyncHandler } from '../utils/errors';
import { resolveIstDateRange } from '../utils/ist-date';

const router = Router();
router.use(requireAuth, requireTenant);

// GET /api/activity-log
router.get(
  '/',
  requireModulePermission('activityLog', 'view', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'ACCOUNTANT']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const moduleParam = typeof req.query.module === 'string' && req.query.module ? req.query.module : undefined;
    const actorId = typeof req.query.actorId === 'string' && req.query.actorId ? req.query.actorId : undefined;
    const action = typeof req.query.action === 'string' && req.query.action ? req.query.action : undefined;
    const suspiciousOnly = req.query.suspiciousOnly === 'true';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;

    const preset = typeof req.query.preset === 'string' ? req.query.preset : undefined;
    const fromParam = typeof req.query.from === 'string' ? req.query.from : undefined;
    const toParam = typeof req.query.to === 'string' ? req.query.to : undefined;

    let from: Date | undefined;
    let to: Date | undefined;
    if (preset || (fromParam && toParam)) {
      const range = resolveIstDateRange({ preset, from: fromParam, to: toParam });
      from = range.from;
      to = range.to;
    }

    const { logs, todaySummary } = listActivityLogs(gymId, {
      module: moduleParam,
      actorId,
      action,
      suspiciousOnly,
      from,
      to,
      search,
    });

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
    const total = logs.length;
    const paginated = logs.slice((page - 1) * limit, page * limit);

    res.json({
      success: true,
      data: {
        logs: paginated,
        todaySummary,
        suspiciousHighlights: logs.filter((l) => l.isSuspicious).slice(0, 5),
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

export default router;
