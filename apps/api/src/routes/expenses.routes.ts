import { Router } from 'express';
import { z } from 'zod';
import { createExpense, listExpenses } from '../lib/dashboard-store';
import { requireAuth, requirePermission, requireRole, requireTenant } from '../middleware/auth';
import { AppError, asyncHandler } from '../utils/errors';

const router = Router();
router.use(requireAuth, requireTenant);

const createExpenseSchema = z.object({
  category: z.string().min(2).max(80),
  amount: z.coerce.number().positive(),
  date: z.string().optional(),
  notes: z.string().max(400).optional().default(''),
});

// GET /api/expenses
router.get(
  '/',
  requireRole('SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'ACCOUNTANT', 'RECEPTIONIST'),
  requirePermission('billing:read'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const from = typeof req.query.from === 'string' && req.query.from ? new Date(req.query.from) : undefined;
    const to = typeof req.query.to === 'string' && req.query.to ? new Date(req.query.to) : undefined;
    const category = typeof req.query.category === 'string' && req.query.category ? req.query.category : undefined;

    const items = listExpenses(gymId, from, to, category);
    const totalAmount = items.reduce((s, e) => s + e.amount, 0);

    const catMap = new Map<string, number>();
    for (const item of items) {
      catMap.set(item.category, (catMap.get(item.category) ?? 0) + item.amount);
    }

    res.json({
      success: true,
      data: {
        expenses: items,
        totalAmount,
        byCategory: Array.from(catMap.entries()).map(([cat, amount]) => ({ category: cat, amount })),
      },
    });
  })
);

// POST /api/expenses
router.post(
  '/',
  requireRole('SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'ACCOUNTANT', 'RECEPTIONIST'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const body = createExpenseSchema.parse(req.body);
    const expense = createExpense(gymId, {
      category: body.category,
      amount: body.amount,
      date: body.date ? new Date(body.date) : new Date(),
      notes: body.notes,
    });

    res.status(201).json({ success: true, data: { expense } });
  })
);

export default router;
