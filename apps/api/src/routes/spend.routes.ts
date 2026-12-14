import { Router } from 'express';
import { z } from 'zod';
import {
  createSpendCategory,
  createSpendEntry,
  listSpendCategories,
  listSpendEntries,
  logActivity,
  softDeleteSpendCategory,
  softDeleteSpendEntry,
  updateSpendCategory,
  updateSpendEntry,
} from '../lib/luxury-store';
import { requireAuth, requireModulePermission, requireTenant } from '../middleware/auth';
import { AppError, asyncHandler } from '../utils/errors';
import { resolveIstDateRange } from '../utils/ist-date';

const router = Router();
router.use(requireAuth, requireTenant);

const categoryCreateSchema = z.object({
  name: z.string().min(2).max(80),
  icon: z.string().max(40).optional(),
  color: z.string().max(20).optional(),
  monthlyBudget: z.coerce.number().nonnegative().default(10000),
  enabled: z.boolean().default(true),
});

const categoryUpdateSchema = categoryCreateSchema.partial();

const spendCreateSchema = z.object({
  categoryId: z.string().optional(),
  category: z.string().optional(),
  amount: z.coerce.number().positive(),
  date: z.string().optional(),
  incurredAt: z.string().optional(),
  paymentMode: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'ONLINE']).default('UPI'),
  vendor: z.string().max(120).optional().nullable(),
  title: z.string().max(120).optional().nullable(),
  notes: z.string().max(500).optional().default(''),
});

const spendUpdateSchema = spendCreateSchema.partial();

// GET /api/spend/categories
router.get(
  '/categories',
  requireModulePermission('spend', 'view', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'ACCOUNTANT']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');
    const includeDisabled = req.query.includeDisabled !== 'false';
    const categories = listSpendCategories(gymId, includeDisabled);
    res.json({ success: true, data: { categories } });
  })
);

// POST /api/spend/categories
router.post(
  '/categories',
  requireModulePermission('spend', 'add', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'ACCOUNTANT']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');
    const body = categoryCreateSchema.parse(req.body);
    const category = createSpendCategory(gymId, body);
    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'SPEND_CATEGORY_CREATED',
      module: 'spend',
      entityType: 'SpendCategory',
      entityId: category.id,
      entityName: category.name,
      before: null,
      after: { monthlyBudget: category.monthlyBudget },
      reason: null,
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Unknown').slice(0, 60),
      isSuspicious: false,
    });
    res.status(201).json({ success: true, data: { category } });
  })
);

// PUT /api/spend/categories/:id
router.put(
  '/categories/:id',
  requireModulePermission('spend', 'edit', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'ACCOUNTANT']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');
    const body = categoryUpdateSchema.parse(req.body);
    const category = updateSpendCategory(gymId, String(req.params.id), body);
    if (!category) throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Spend category not found');
    res.json({ success: true, data: { category } });
  })
);

// DELETE /api/spend/categories/:id (soft-delete -> Recycle Bin)
router.delete(
  '/categories/:id',
  requireModulePermission('spend', 'delete', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');
    const recycled = softDeleteSpendCategory(gymId, String(req.params.id), req.user!.email);
    if (!recycled) throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Spend category not found');
    res.json({ success: true, data: { deleted: true, recycleItem: recycled } });
  })
);

// GET /api/spend
router.get(
  '/',
  requireModulePermission('spend', 'view', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'ACCOUNTANT']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const preset = typeof req.query.preset === 'string' ? req.query.preset : undefined;
    const fromParam = typeof req.query.from === 'string' ? req.query.from : undefined;
    const toParam = typeof req.query.to === 'string' ? req.query.to : undefined;
    const categoryId = typeof req.query.categoryId === 'string' && req.query.categoryId ? req.query.categoryId : undefined;

    let fromDate: Date | undefined;
    let toDate: Date | undefined;
    if (preset || (fromParam && toParam)) {
      const range = resolveIstDateRange({ preset, from: fromParam, to: toParam });
      fromDate = range.from;
      toDate = range.to;
    }

    const entries = listSpendEntries(gymId, fromDate, toDate, categoryId);
    const categories = listSpendCategories(gymId, true);
    const totalAmount = entries.reduce((s, e) => s + e.amount, 0);

    const byCategoryMap = new Map<string, { categoryId: string; categoryName: string; amount: number; budget: number; color: string }>();
    for (const c of categories) {
      byCategoryMap.set(c.id, {
        categoryId: c.id,
        categoryName: c.name,
        amount: 0,
        budget: c.monthlyBudget,
        color: c.color,
      });
    }
    for (const e of entries) {
      const item = byCategoryMap.get(e.categoryId);
      if (item) {
        item.amount += e.amount;
      } else {
        byCategoryMap.set(e.categoryId, {
          categoryId: e.categoryId,
          categoryName: e.categoryName,
          amount: e.amount,
          budget: 0,
          color: '#8996AD',
        });
      }
    }

    const byCategory = Array.from(byCategoryMap.values());

    res.json({
      success: true,
      data: {
        entries,
        categories,
        totalAmount,
        byCategory,
        budgetAlerts: [],
      },
    });
  })
);

// POST /api/spend
router.post(
  '/',
  requireModulePermission('spend', 'add', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'ACCOUNTANT', 'RECEPTIONIST']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const body = spendCreateSchema.parse(req.body);
    const categories = listSpendCategories(gymId, true);
    let resolvedCategoryId = body.categoryId?.trim();
    if (!resolvedCategoryId && body.category) {
      const byName = categories.find((c) => c.name.toLowerCase() === body.category!.trim().toLowerCase());
      resolvedCategoryId = byName?.id;
    }
    if (!resolvedCategoryId) {
      resolvedCategoryId = categories.find((c) => c.enabled)?.id ?? categories[0]?.id;
    }
    if (!resolvedCategoryId) {
      throw new AppError(400, 'CATEGORY_REQUIRED', 'Please create a spend category first');
    }

    const rawDate = body.date?.trim() || body.incurredAt?.trim();
    const rawVendor = body.vendor?.trim() || body.title?.trim() || null;

    const entry = createSpendEntry(gymId, {
      categoryId: resolvedCategoryId,
      amount: body.amount,
      date: rawDate ? new Date(rawDate) : new Date(),
      paymentMode: body.paymentMode,
      vendor: rawVendor,
      notes: body.notes ?? '',
    });

    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'SPEND_ADDED',
      module: 'spend',
      entityType: 'SpendEntry',
      entityId: entry.id,
      entityName: `${entry.categoryName} (₹${entry.amount})`,
      before: null,
      after: { amount: entry.amount, category: entry.categoryName, mode: entry.paymentMode },
      reason: null,
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Unknown').slice(0, 60),
      isSuspicious: entry.amount >= 50000,
    });

    res.status(201).json({ success: true, data: { entry } });
  })
);

// PUT /api/spend/:id
router.put(
  '/:id',
  requireModulePermission('spend', 'edit', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'ACCOUNTANT']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const body = spendUpdateSchema.parse(req.body);
    const updated = updateSpendEntry(gymId, String(req.params.id), {
      ...body,
      date: body.date ? new Date(body.date) : undefined,
    });
    if (!updated) throw new AppError(404, 'SPEND_NOT_FOUND', 'Spend entry not found');
    res.json({ success: true, data: { entry: updated } });
  })
);

// DELETE /api/spend/:id (soft-delete -> Recycle Bin)
router.delete(
  '/:id',
  requireModulePermission('spend', 'delete', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'ACCOUNTANT']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const recycled = softDeleteSpendEntry(gymId, String(req.params.id), req.user!.email);
    if (!recycled) throw new AppError(404, 'SPEND_NOT_FOUND', 'Spend entry not found');

    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'SPEND_SOFT_DELETED',
      module: 'spend',
      entityType: 'SpendEntry',
      entityId: recycled.entityId,
      entityName: recycled.title,
      before: recycled.payload,
      after: null,
      reason: 'Moved to Recycle Bin',
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Unknown').slice(0, 60),
      isSuspicious: true,
    });

    res.json({ success: true, data: { deleted: true, recycleItem: recycled } });
  })
);

export default router;
