import crypto from 'node:crypto';
import { InvoiceStatus, PaymentMethod, Prisma } from '@prisma/client';
import { Request, Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireModulePermission, requirePermission, requireTenant } from '../middleware/auth';
import { recordAuditLog } from '../utils/audit';
import { getExtendedSettings, logActivity, moveToRecycleBin } from '../lib/luxury-store';
import { AppError, asyncHandler } from '../utils/errors';
import { getMemberScopeId } from '../utils/memberScope';
import { addDays } from '../utils/membership';
import { getIstDayBounds, parseIstDateNoon } from '../utils/ist-date';
import {
  createRazorpayOrder,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../utils/razorpay';

const router = Router();

const createInvoiceSchema = z.object({
  memberId: z.string().min(1),
  membershipId: z.string().optional().nullable(),
  subtotal: z.coerce.number().positive(),
  discount: z.coerce.number().min(0).default(0),
  gstRate: z.coerce.number().min(0).max(100).default(18),
  dueDate: z.string().optional(),
  notes: z.string().max(500).optional().nullable(),
});

const recordPaymentSchema = z.object({
  invoiceId: z.string().min(1),
  amount: z.coerce.number().positive(),
  method: z.nativeEnum(PaymentMethod),
  isAdvance: z.boolean().default(false),
  paidAt: z.string().optional(),
  referenceNumber: z.string().max(120).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

const acceptPaymentSchema = z.object({
  mode: z.enum(['existing', 'new']).default('existing'),
  memberId: z.string().optional(),
  memberCode: z.string().trim().min(1).max(40).optional(),
  invoiceId: z.string().optional(),
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().min(6).max(20).optional(),
  email: z.string().email().optional().or(z.literal('')),
  photoUrl: z.string().max(5_000_000).optional().nullable(),
  relation: z.string().max(80).optional().nullable(),
  trainerId: z.string().optional().nullable(),
  planId: z.string().optional().nullable(),
  planStartDate: z.string().optional(),
  planEndDate: z.string().optional(),
  paymentStatus: z.enum(['PAID', 'UNPAID']).default('PAID'),
  subtotal: z.coerce.number().nonnegative().optional(),
  amount: z.coerce.number().nonnegative().default(0),
  discount: z.coerce.number().min(0).default(0),
  gstRate: z.coerce.number().min(0).max(100).default(0),
  method: z.nativeEnum(PaymentMethod).default('UPI'),
  paidAt: z.string().optional(),
  referenceNumber: z.string().max(120).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

const refundSchema = z.object({
  amount: z.coerce.number().positive(),
  reason: z.string().max(300).optional(),
});

const razorpayOrderSchema = z.object({
  invoiceId: z.string().min(1),
});

const razorpayVerifySchema = z.object({
  invoiceId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
});

// Public Razorpay Webhook (HMAC-SHA256 verified, never trusts client)
router.post(
  '/razorpay/webhook',
  asyncHandler(async (req: Request & { rawBody?: Buffer }, res) => {
    const signature = String(req.headers['x-razorpay-signature'] ?? '');
    const rawBody = req.rawBody ?? JSON.stringify(req.body);

    if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
      throw new AppError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Invalid Razorpay webhook signature');
    }

    const event = req.body as {
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            amount?: number;
            notes?: { invoiceId?: string; gymId?: string };
          };
        };
      };
    };

    if (event.event === 'payment.captured') {
      const entity = event.payload?.payment?.entity;
      const invoiceId = entity?.notes?.invoiceId;
      const paymentId = entity?.id;
      const orderId = entity?.order_id;
      const amountInr = entity?.amount ? entity.amount / 100 : 0;

      if (invoiceId && paymentId && amountInr > 0) {
        const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } });
        if (invoice) {
          const existingPayment = await prisma.payment.findUnique({
            where: { razorpayPaymentId: paymentId },
          });
          if (!existingPayment) {
            await prisma.$transaction(async (tx) => {
              await tx.payment.create({
                data: {
                  gymId: invoice.gymId,
                  branchId: invoice.branchId,
                  memberId: invoice.memberId,
                  invoiceId: invoice.id,
                  amount: amountInr,
                  method: 'ONLINE',
                  status: 'COMPLETED',
                  razorpayOrderId: orderId ?? null,
                  razorpayPaymentId: paymentId,
                },
              });
              const newPaid = Number(invoice.paidAmount) + amountInr;
              const newDue = Math.max(0, Number(invoice.totalAmount) - newPaid);
              await tx.invoice.update({
                where: { id: invoice.id },
                data: {
                  paidAmount: newPaid,
                  dueAmount: newDue,
                  status: newDue <= 0 ? 'PAID' : 'PARTIALLY_PAID',
                },
              });
            });
          }
        }
      }
    }

    res.json({ success: true, received: true });
  })
);

// All other billing routes require auth & tenant isolation
router.use(requireAuth, requireTenant);

// GET /api/billing/invoices
router.get(
  '/invoices',
  requirePermission('billing:read'),
  asyncHandler(async (req, res) => {
    const memberScopeId = await getMemberScopeId(req);
    const gymId = req.tenantGymId;
    const statusParam = typeof req.query.status === 'string' ? req.query.status : '';
    const memberId = memberScopeId ?? (typeof req.query.memberId === 'string' ? req.query.memberId : '');
    const pendingOnly = req.query.pendingOnly === 'true';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

    const where: Prisma.InvoiceWhereInput = {
      ...(gymId ? { gymId } : {}),
      ...(memberId ? { memberId } : {}),
    };

    if (pendingOnly) {
      where.dueAmount = { gt: 0 };
      where.status = { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] };
    } else if (statusParam && statusParam in InvoiceStatus) {
      where.status = statusParam as InvoiceStatus;
    }

    const [total, invoices, allActiveAgg, pendingDueAgg] = await Promise.all([
      prisma.invoice.count({ where }),
      prisma.invoice.findMany({
        where,
        orderBy: { issuedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          member: { select: { id: true, fullName: true, memberCode: true, phone: true } },
          payments: { orderBy: { paidAt: 'desc' } },
        },
      }),
      prisma.invoice.aggregate({
        where: {
          ...(gymId ? { gymId } : {}),
          ...(memberId ? { memberId } : {}),
          status: { notIn: ['CANCELLED', 'REFUNDED'] },
        },
        _sum: { totalAmount: true, paidAmount: true },
      }),
      prisma.invoice.aggregate({
        where: {
          ...(gymId ? { gymId } : {}),
          ...(memberId ? { memberId } : {}),
          status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] },
        },
        _sum: { dueAmount: true },
      }),
    ]);

    res.json({
      success: true,
      data: {
        invoices,
        summary: {
          totalPendingDue: Number(pendingDueAgg._sum.dueAmount ?? 0),
          totalBilled: Number(allActiveAgg._sum.totalAmount ?? 0),
          totalCollected: Number(allActiveAgg._sum.paidAmount ?? 0),
        },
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

// POST /api/billing/invoices
router.post(
  '/invoices',
  requirePermission('billing:write'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const body = createInvoiceSchema.parse(req.body);
    const member = await prisma.member.findFirst({
      where: { id: body.memberId, gymId },
    });
    if (!member) throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found');

    const discount = Math.min(body.subtotal, body.discount);
    const taxable = Math.max(0, body.subtotal - discount);
    const gstAmount = Number(((taxable * body.gstRate) / 100).toFixed(2));
    const totalAmount = Number((taxable + gstAmount).toFixed(2));
    const invoiceNumber = `INV-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const invoice = await prisma.invoice.create({
      data: {
        gymId,
        branchId: member.branchId,
        memberId: member.id,
        membershipId: body.membershipId ?? null,
        invoiceNumber,
        subtotal: body.subtotal,
        discount,
        gstRate: body.gstRate,
        gstAmount,
        totalAmount,
        paidAmount: 0,
        dueAmount: totalAmount,
        status: 'ISSUED',
        dueDate: body.dueDate ? new Date(body.dueDate) : addDays(new Date(), 7),
        notes: body.notes ?? null,
      },
      include: {
        member: { select: { id: true, fullName: true, memberCode: true } },
      },
    });

    res.status(201).json({ success: true, data: { invoice } });
  })
);

// GET /api/billing/invoices/:id
router.get(
  '/invoices/:id',
  requirePermission('billing:read'),
  asyncHandler(async (req, res) => {
    const memberScopeId = await getMemberScopeId(req);
    const gymId = req.tenantGymId;
    const invoiceId = String(req.params.id);

    const invoice = await prisma.invoice.findFirst({
      where: {
        id: invoiceId,
        ...(gymId ? { gymId } : {}),
        ...(memberScopeId ? { memberId: memberScopeId } : {}),
      },
      include: {
        member: true,
        branch: true,
        payments: { orderBy: { paidAt: 'desc' } },
      },
    });

    if (!invoice) throw new AppError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
    res.json({ success: true, data: { invoice } });
  })
);

// Helper for recording a payment against an invoice (used by POST /payments and POST /invoices/:id/payments)
async function handleRecordInvoicePayment(
  req: Request,
  invoiceId: string,
  body: {
    amount: number;
    method: PaymentMethod;
    isAdvance?: boolean;
    referenceNumber?: string | null;
    paidAt?: string;
    notes?: string | null;
  }
) {
  const gymId = req.tenantGymId;
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, ...(gymId ? { gymId } : {}) },
  });
  if (!invoice) throw new AppError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');

  if (invoice.status === 'CANCELLED' || invoice.status === 'REFUNDED') {
    throw new AppError(400, 'INVALID_INVOICE_STATUS', 'Cannot record payment for cancelled/refunded invoice');
  }

  const todayStart = getIstDayBounds(new Date()).start;

  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.create({
      data: {
        gymId: invoice.gymId,
        branchId: invoice.branchId,
        memberId: invoice.memberId,
        invoiceId: invoice.id,
        amount: body.amount,
        method: body.method,
        status: 'COMPLETED',
        isAdvance: Boolean(body.isAdvance),
        referenceNumber: body.referenceNumber ?? null,
        recordedByUserId: req.user!.sub,
        paidAt: body.paidAt ? new Date(body.paidAt) : new Date(),
        notes: body.notes ?? null,
      },
    });

    const newPaidAmount = Number((Number(invoice.paidAmount) + body.amount).toFixed(2));
    const newDueAmount = Math.max(0, Number((Number(invoice.totalAmount) - newPaidAmount).toFixed(2)));
    const newStatus: InvoiceStatus = newDueAmount <= 0 ? 'PAID' : 'PARTIALLY_PAID';

    const updatedInvoice = await tx.invoice.update({
      where: { id: invoice.id },
      data: {
        paidAmount: newPaidAmount,
        dueAmount: newDueAmount,
        status: newStatus,
      },
    });

    // When complete fee is cleared (dueAmount <= 0), activate linked membership & member if endDate >= todayStart
    if (newDueAmount <= 0) {
      if (invoice.membershipId) {
        const ms = await tx.memberMembership.findFirst({
          where: { id: invoice.membershipId, gymId: invoice.gymId },
        });
        if (ms && new Date(ms.endDate).getTime() >= todayStart.getTime()) {
          await tx.memberMembership.update({
            where: { id: ms.id },
            data: { status: 'ACTIVE' },
          });
        }
      }

      const remainingUnpaid = await tx.invoice.count({
        where: {
          memberId: invoice.memberId,
          gymId: invoice.gymId,
          dueAmount: { gt: 0 },
          status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] },
        },
      });
      if (remainingUnpaid === 0) {
        await tx.member.update({
          where: { id: invoice.memberId },
          data: { status: 'ACTIVE' },
        });
      }
    }

    await recordAuditLog(
      {
        gymId: invoice.gymId,
        branchId: invoice.branchId,
        actorUserId: req.user!.sub,
        action: 'PAYMENT_RECORDED',
        entityType: 'Invoice',
        entityId: invoice.id,
        metadata: { paymentId: payment.id, amount: body.amount, method: body.method, newDueAmount },
        ipAddress: req.ip,
      },
      tx
    );

    return { payment, invoice: updatedInvoice };
  });
}

// POST /api/billing/payments (Full, Partial, or Advance payment)
router.post(
  '/payments',
  requirePermission('billing:write'),
  asyncHandler(async (req, res) => {
    const body = recordPaymentSchema.parse(req.body);
    const result = await handleRecordInvoicePayment(req, body.invoiceId, body);
    res.status(201).json({ success: true, data: result });
  })
);

// POST /api/billing/invoices/:id/payments (Pay due on specific invoice)
router.post(
  '/invoices/:id/payments',
  requirePermission('billing:write'),
  asyncHandler(async (req, res) => {
    const invoicePaymentSchema = recordPaymentSchema.omit({ invoiceId: true });
    const body = invoicePaymentSchema.parse(req.body);
    const result = await handleRecordInvoicePayment(req, String(req.params.id), body);
    res.status(201).json({ success: true, data: result });
  })
);

// PUT /api/billing/payments/:id (Edit payment & recalculate invoice dues/status)
router.put(
  '/payments/:id',
  requireModulePermission('payments', 'edit', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'ACCOUNTANT']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const paymentId = String(req.params.id);
    const editSchema = z.object({
      amount: z.coerce.number().positive(),
      method: z.nativeEnum(PaymentMethod),
      paidAt: z.string().optional(),
      referenceNumber: z.string().max(120).optional().nullable(),
      notes: z.string().max(500).optional().nullable(),
    });
    const body = editSchema.parse(req.body);

    const existing = await prisma.payment.findFirst({
      where: { id: paymentId, gymId },
      include: { invoice: true },
    });
    if (!existing) throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');

    const result = await prisma.$transaction(async (tx) => {
      const updatedPayment = await tx.payment.update({
        where: { id: paymentId },
        data: {
          amount: body.amount,
          method: body.method,
          ...(body.paidAt ? { paidAt: new Date(body.paidAt) } : {}),
          referenceNumber: body.referenceNumber ?? null,
          notes: body.notes ?? null,
        },
      });

      const allPayments = await tx.payment.findMany({
        where: { invoiceId: existing.invoiceId, status: 'COMPLETED' },
      });
      const totalPaid = Number(
        allPayments.reduce((s, p) => s + Number(p.amount) - Number(p.refundedAmount ?? 0), 0).toFixed(2)
      );
      const totalAmount = Number(existing.invoice.totalAmount);
      const dueAmount = Math.max(0, Number((totalAmount - totalPaid).toFixed(2)));
      const status: InvoiceStatus =
        dueAmount <= 0 ? 'PAID' : totalPaid > 0 ? 'PARTIALLY_PAID' : 'ISSUED';

      const updatedInvoice = await tx.invoice.update({
        where: { id: existing.invoiceId },
        data: { paidAmount: totalPaid, dueAmount, status },
      });

      return { payment: updatedPayment, invoice: updatedInvoice };
    });

    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'PAYMENT_EDITED',
      module: 'payments',
      entityType: 'Payment',
      entityId: paymentId,
      entityName: `${existing.invoice.invoiceNumber} · ₹${body.amount}`,
      before: { amount: Number(existing.amount), method: existing.method },
      after: { amount: body.amount, method: body.method },
      reason: body.notes ?? null,
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Web').slice(0, 60),
      isSuspicious: false,
    });

    res.json({ success: true, data: result });
  })
);

// DELETE /api/billing/payments/:id (Soft-delete payment -> Recycle Bin + recalculate invoice)
router.delete(
  '/payments/:id',
  requireModulePermission('payments', 'delete', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const paymentId = String(req.params.id);
    const existing = await prisma.payment.findFirst({
      where: { id: paymentId, gymId },
      include: { invoice: true, member: true },
    });
    if (!existing) throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');

    const updatedInvoice = await prisma.$transaction(async (tx) => {
      await tx.payment.delete({ where: { id: paymentId } });
      const remaining = await tx.payment.findMany({
        where: { invoiceId: existing.invoiceId, status: 'COMPLETED' },
      });
      const totalPaid = Number(
        remaining.reduce((s, p) => s + Number(p.amount) - Number(p.refundedAmount ?? 0), 0).toFixed(2)
      );
      const totalAmount = Number(existing.invoice.totalAmount);
      const dueAmount = Math.max(0, Number((totalAmount - totalPaid).toFixed(2)));
      const status: InvoiceStatus =
        dueAmount <= 0 ? 'PAID' : totalPaid > 0 ? 'PARTIALLY_PAID' : 'ISSUED';

      return tx.invoice.update({
        where: { id: existing.invoiceId },
        data: { paidAmount: totalPaid, dueAmount, status },
      });
    });

    moveToRecycleBin(gymId, {
      entityType: 'payment',
      entityId: existing.id,
      title: `${existing.member?.fullName || 'Member'} · ₹${Number(existing.amount)}`,
      subtitle: `${existing.invoice.invoiceNumber} · ${existing.method}`,
      payload: {
        invoiceId: existing.invoiceId,
        memberId: existing.memberId,
        amount: Number(existing.amount),
        method: existing.method,
        paidAt: existing.paidAt,
      },
      deletedBy: req.user!.email,
    });

    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'PAYMENT_DELETED',
      module: 'payments',
      entityType: 'Payment',
      entityId: existing.id,
      entityName: `${existing.member?.fullName || 'Member'} · ₹${Number(existing.amount)}`,
      before: { amount: Number(existing.amount), method: existing.method },
      after: null,
      reason: 'Deleted from payments',
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Web').slice(0, 60),
      isSuspicious: true,
    });

    res.json({ success: true, data: { deleted: true, invoice: updatedInvoice } });
  })
);

// DELETE /api/billing/invoices/:id (Soft-delete invoice & its payments -> Recycle Bin)
router.delete(
  '/invoices/:id',
  requireModulePermission('payments', 'delete', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const invoiceId = String(req.params.id);
    const existing = await prisma.invoice.findFirst({
      where: { id: invoiceId, gymId },
      include: { member: true, payments: true },
    });
    if (!existing) throw new AppError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');

    await prisma.$transaction(async (tx) => {
      for (const p of existing.payments) {
        await tx.payment.delete({ where: { id: p.id } });
      }
      await tx.invoice.delete({ where: { id: invoiceId } });

      if (existing.membershipId) {
        await tx.memberMembership.update({
          where: { id: existing.membershipId },
          data: { status: 'CANCELLED' },
        });
        const remainingActive = await tx.memberMembership.count({
          where: {
            memberId: existing.memberId,
            gymId,
            status: 'ACTIVE',
            endDate: { gte: new Date() },
          },
        });
        if (remainingActive === 0) {
          await tx.member.update({
            where: { id: existing.memberId },
            data: { status: 'EXPIRED' },
          });
        }
      }
    });

    moveToRecycleBin(gymId, {
      entityType: 'payment',
      entityId: existing.id,
      title: `${existing.member?.fullName || 'Member'} · ${existing.invoiceNumber}`,
      subtitle: `Total ₹${Number(existing.totalAmount)} · Paid ₹${Number(existing.paidAmount)}`,
      payload: {
        invoiceNumber: existing.invoiceNumber,
        memberId: existing.memberId,
        totalAmount: Number(existing.totalAmount),
        paidAmount: Number(existing.paidAmount),
      },
      deletedBy: req.user!.email,
    });

    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'INVOICE_DELETED',
      module: 'payments',
      entityType: 'Invoice',
      entityId: existing.id,
      entityName: `${existing.member?.fullName || 'Member'} · ${existing.invoiceNumber}`,
      before: { totalAmount: Number(existing.totalAmount), paidAmount: Number(existing.paidAmount) },
      after: null,
      reason: 'Deleted from payments tab',
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Web').slice(0, 60),
      isSuspicious: true,
    });

    res.json({ success: true, data: { deleted: true } });
  })
);

// POST /api/billing/accept-payment (Manual payment for existing or new/walk-in member)
router.post(
  '/accept-payment',
  requirePermission('billing:write'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const body = acceptPaymentSchema.parse(req.body);
    const paidAtDate = body.paidAt ? new Date(body.paidAt) : new Date();
    if (Number.isNaN(paidAtDate.getTime())) {
      throw new AppError(400, 'INVALID_DATE', 'Invalid payment date/time');
    }

    const result = await prisma.$transaction(async (tx) => {
      let member = null as Awaited<ReturnType<typeof tx.member.findFirst>>;

      if (body.mode === 'existing') {
        if (!body.memberId) {
          throw new AppError(400, 'MEMBER_REQUIRED', 'Please select an existing member');
        }
        member = await tx.member.findFirst({
          where: { id: body.memberId, gymId },
        });
        if (!member) {
          throw new AppError(404, 'MEMBER_NOT_FOUND', 'Selected member not found');
        }
      } else {
        if (!body.fullName || !body.phone) {
          throw new AppError(400, 'DETAILS_REQUIRED', 'Name and mobile number are required for a new member');
        }
        const digits = body.phone.replace(/\D/g, '').replace(/^0+/, '');
        if (digits.length !== 10) {
          throw new AppError(400, 'INVALID_PHONE', 'Please enter a valid 10-digit mobile number');
        }
        const last10 = digits;
        const gymMembers = await tx.member.findMany({
          where: { gymId, status: { not: 'ARCHIVED' } },
        });
        const matched = gymMembers.find((m) => {
          const mDigits = (m.phone || '').replace(/\D/g, '');
          const mLast10 = mDigits.length >= 10 ? mDigits.slice(-10) : mDigits;
          return mLast10 === last10;
        });

        const relationClean = body.relation?.trim() || '';
        if (matched && relationClean.length < 2) {
          throw new AppError(
            409,
            'DUPLICATE_PHONE',
            `A member with mobile number ${body.phone} already exists (${matched.fullName}, ${matched.memberCode}). Enter relation to share this number.`,
            {
              existingMember: {
                id: matched.id,
                fullName: matched.fullName,
                memberCode: matched.memberCode,
                phone: matched.phone,
              },
            }
          );
        }

        const mainBranch =
          (await tx.branch.findFirst({ where: { gymId, isMain: true } })) ??
          (await tx.branch.findFirst({ where: { gymId } }));
        if (!mainBranch) {
          throw new AppError(400, 'BRANCH_REQUIRED', 'No branch configured for this gym');
        }
        const memberCode =
          body.memberCode?.trim() || `GYM-${String(gymMembers.length + 1).padStart(4, '0')}`;
        member = await tx.member.create({
          data: {
            gymId,
            branchId: mainBranch.id,
            memberCode,
            qrToken: `QR-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
            fullName: body.fullName.trim(),
            phone: body.phone.trim(),
            email: body.email?.trim() || null,
            photoUrl: body.photoUrl || null,
            status: 'ACTIVE',
            joinedAt: paidAtDate,
            notes: relationClean ? `Shared phone relation: ${relationClean}${body.notes ? ` · ${body.notes}` : ''}` : body.notes ?? null,
          },
        });
      }

      if (body.invoiceId) {
        const existingInv = await tx.invoice.findFirst({
          where: { id: body.invoiceId, gymId },
        });
        if (!existingInv) {
          throw new AppError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
        }
        const payment = await tx.payment.create({
          data: {
            gymId,
            branchId: existingInv.branchId,
            memberId: member.id,
            invoiceId: existingInv.id,
            amount: body.amount,
            method: body.method,
            status: 'COMPLETED',
            isAdvance: false,
            referenceNumber: body.referenceNumber ?? null,
            recordedByUserId: req.user!.sub,
            paidAt: paidAtDate,
            notes: body.notes ?? null,
          },
        });
        const newPaidAmount = Number((Number(existingInv.paidAmount) + body.amount).toFixed(2));
        const newDueAmount = Math.max(0, Number((Number(existingInv.totalAmount) - newPaidAmount).toFixed(2)));
        const invoice = await tx.invoice.update({
          where: { id: existingInv.id },
          data: {
            paidAmount: newPaidAmount,
            dueAmount: newDueAmount,
            status: newDueAmount <= 0 ? 'PAID' : 'PARTIALLY_PAID',
          },
        });
        return { member, invoice, payment };
      }

      if (!body.planId) {
        throw new AppError(400, 'PLAN_REQUIRED', 'Please select a membership plan');
      }

      let planPrice = 0;
      let selectedPlan: Awaited<ReturnType<typeof tx.membershipPlan.findFirst>> = null;
      selectedPlan = await tx.membershipPlan.findFirst({ where: { id: body.planId, gymId } });
      if (!selectedPlan) {
        throw new AppError(404, 'PLAN_NOT_FOUND', 'Selected membership plan not found');
      }
      planPrice = Number(selectedPlan.price);

      const extSettings = getExtendedSettings(gymId);
      const effectiveGstRate = extSettings.gstEnabled === false ? 0 : (body.gstRate || 0);
      const rawSubtotal =
        body.subtotal && body.subtotal > 0
          ? body.subtotal
          : planPrice > 0
            ? planPrice
            : body.amount;
      const discount = Math.min(rawSubtotal, Math.max(0, body.discount || 0));
      const subtotal = rawSubtotal;
      const taxable = Math.max(0, subtotal - discount);
      const gstAmount = Number(((taxable * effectiveGstRate) / 100).toFixed(2));
      const totalAmount = Number((taxable + gstAmount).toFixed(2));
      const paidAmount = Math.max(0, Number(body.amount || 0));
      const isPaid = paidAmount > 0;
      const dueAmount = Math.max(0, Number((totalAmount - paidAmount).toFixed(2)));
      const invoiceNumber = `INV-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

      let membershipId: string | null = null;
      const isCompleteFeePaid = isPaid && dueAmount <= 0;
      if (selectedPlan) {
        const mStart = body.planStartDate ? parseIstDateNoon(body.planStartDate) : paidAtDate;
        const mEnd = body.planEndDate
          ? parseIstDateNoon(body.planEndDate)
          : addDays(mStart, selectedPlan.durationDays);
        if (isCompleteFeePaid) {
          await tx.memberMembership.updateMany({
            where: { memberId: member.id, gymId, status: 'ACTIVE' },
            data: { status: 'EXPIRED' },
          });
        }
        const createdMem = await tx.memberMembership.create({
          data: {
            gymId,
            branchId: member.branchId,
            memberId: member.id,
            planId: selectedPlan.id,
            priceAtPurchase: planPrice,
            startDate: mStart,
            endDate: mEnd,
            status: isCompleteFeePaid ? 'ACTIVE' : 'PENDING',
          },
        });
        membershipId = createdMem.id;
      }

      if (isCompleteFeePaid && member.status !== 'ACTIVE') {
        await tx.member.update({
          where: { id: member.id },
          data: { status: 'ACTIVE' },
        });
      } else if (!isCompleteFeePaid && dueAmount > 0 && member.status !== 'FROZEN') {
        await tx.member.update({
          where: { id: member.id },
          data: { status: 'EXPIRED' },
        });
      }

      const invoice = await tx.invoice.create({
        data: {
          gymId,
          branchId: member.branchId,
          memberId: member.id,
          membershipId,
          invoiceNumber,
          subtotal,
          discount,
          gstRate: effectiveGstRate,
          gstAmount,
          totalAmount,
          paidAmount,
          dueAmount,
          status: dueAmount <= 0 && isPaid ? 'PAID' : paidAmount > 0 ? 'PARTIALLY_PAID' : 'ISSUED',
          issuedAt: paidAtDate,
          dueDate: addDays(paidAtDate, 7),
          notes: body.notes ?? null,
        },
      });

      const payment = isPaid
        ? await tx.payment.create({
            data: {
              gymId,
              branchId: member.branchId,
              memberId: member.id,
              invoiceId: invoice.id,
              amount: paidAmount,
              method: body.method,
              status: 'COMPLETED',
              isAdvance: false,
              referenceNumber: body.referenceNumber ?? null,
              recordedByUserId: req.user!.sub,
              paidAt: paidAtDate,
              notes: body.notes ?? null,
            },
          })
        : null;

      return { member, invoice, payment };
    });

    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: body.paymentStatus === 'UNPAID' ? 'INVOICE_CREATED_UNPAID' : 'PAYMENT_ACCEPTED',
      module: 'payments',
      entityType: 'Payment',
      entityId: result.payment?.id ?? result.invoice.id,
      entityName: `${result.member.fullName} · ₹${result.payment ? Number(result.payment.amount) : Number(result.invoice.totalAmount)} (${body.paymentStatus})`,
      before: null,
      after: {
        memberId: result.member.id,
        invoiceNumber: result.invoice.invoiceNumber,
        amount: result.payment ? Number(result.payment.amount) : 0,
        dueAmount: Number(result.invoice.dueAmount),
        method: body.method,
        paidAt: paidAtDate.toISOString(),
      },
      reason: body.notes ?? null,
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Web').slice(0, 60),
      isSuspicious: false,
    });

    res.status(201).json({ success: true, data: result });
  })
);

// PUT /api/billing/payments/:id (Edit payment & recalculate invoice dues/status)
router.put(
  '/payments/:id',
  requireModulePermission('payments', 'edit', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER', 'ACCOUNTANT']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const paymentId = String(req.params.id);
    const editSchema = z.object({
      amount: z.coerce.number().positive(),
      method: z.nativeEnum(PaymentMethod),
      paidAt: z.string().optional(),
      referenceNumber: z.string().max(120).optional().nullable(),
      notes: z.string().max(500).optional().nullable(),
    });
    const body = editSchema.parse(req.body);

    const existing = await prisma.payment.findFirst({
      where: { id: paymentId, gymId },
      include: { invoice: true },
    });
    if (!existing) throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');

    const result = await prisma.$transaction(async (tx) => {
      const updatedPayment = await tx.payment.update({
        where: { id: paymentId },
        data: {
          amount: body.amount,
          method: body.method,
          ...(body.paidAt ? { paidAt: new Date(body.paidAt) } : {}),
          referenceNumber: body.referenceNumber ?? null,
          notes: body.notes ?? null,
        },
      });

      const allPayments = await tx.payment.findMany({
        where: { invoiceId: existing.invoiceId, status: 'COMPLETED' },
      });
      const totalPaid = Number(
        allPayments.reduce((s, p) => s + Number(p.amount) - Number(p.refundedAmount ?? 0), 0).toFixed(2)
      );
      const totalAmount = Number(existing.invoice.totalAmount);
      const dueAmount = Math.max(0, Number((totalAmount - totalPaid).toFixed(2)));
      const status: InvoiceStatus =
        dueAmount <= 0 ? 'PAID' : totalPaid > 0 ? 'PARTIALLY_PAID' : 'ISSUED';

      const updatedInvoice = await tx.invoice.update({
        where: { id: existing.invoiceId },
        data: { paidAmount: totalPaid, dueAmount, status },
      });

      return { payment: updatedPayment, invoice: updatedInvoice };
    });

    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'PAYMENT_EDITED',
      module: 'payments',
      entityType: 'Payment',
      entityId: paymentId,
      entityName: `${existing.invoice.invoiceNumber} · ₹${body.amount}`,
      before: { amount: Number(existing.amount), method: existing.method },
      after: { amount: body.amount, method: body.method },
      reason: body.notes ?? null,
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Web').slice(0, 60),
      isSuspicious: false,
    });

    res.json({ success: true, data: result });
  })
);

// DELETE /api/billing/payments/:id (Soft-delete payment -> Recycle Bin + recalculate invoice)
router.delete(
  '/payments/:id',
  requireModulePermission('payments', 'delete', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const paymentId = String(req.params.id);
    const existing = await prisma.payment.findFirst({
      where: { id: paymentId, gymId },
      include: { invoice: true, member: true },
    });
    if (!existing) throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');

    const updatedInvoice = await prisma.$transaction(async (tx) => {
      await tx.payment.delete({ where: { id: paymentId } });
      const remaining = await tx.payment.findMany({
        where: { invoiceId: existing.invoiceId, status: 'COMPLETED' },
      });
      const totalPaid = Number(
        remaining.reduce((s, p) => s + Number(p.amount) - Number(p.refundedAmount ?? 0), 0).toFixed(2)
      );
      const totalAmount = Number(existing.invoice.totalAmount);
      const dueAmount = Math.max(0, Number((totalAmount - totalPaid).toFixed(2)));
      const status: InvoiceStatus =
        dueAmount <= 0 ? 'PAID' : totalPaid > 0 ? 'PARTIALLY_PAID' : 'ISSUED';

      return tx.invoice.update({
        where: { id: existing.invoiceId },
        data: { paidAmount: totalPaid, dueAmount, status },
      });
    });

    moveToRecycleBin(gymId, {
      entityType: 'payment',
      entityId: existing.id,
      title: `${existing.member?.fullName || 'Member'} · ₹${Number(existing.amount)}`,
      subtitle: `${existing.invoice.invoiceNumber} · ${existing.method}`,
      payload: {
        invoiceId: existing.invoiceId,
        memberId: existing.memberId,
        amount: Number(existing.amount),
        method: existing.method,
        paidAt: existing.paidAt,
      },
      deletedBy: req.user!.email,
    });

    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'PAYMENT_DELETED',
      module: 'payments',
      entityType: 'Payment',
      entityId: existing.id,
      entityName: `${existing.member?.fullName || 'Member'} · ₹${Number(existing.amount)}`,
      before: { amount: Number(existing.amount), method: existing.method },
      after: null,
      reason: 'Deleted from payments',
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Web').slice(0, 60),
      isSuspicious: true,
    });

    res.json({ success: true, data: { deleted: true, invoice: updatedInvoice } });
  })
);

// DELETE /api/billing/invoices/:id (Soft-delete invoice & its payments -> Recycle Bin)
router.delete(
  '/invoices/:id',
  requireModulePermission('payments', 'delete', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const invoiceId = String(req.params.id);
    const existing = await prisma.invoice.findFirst({
      where: { id: invoiceId, gymId },
      include: { member: true, payments: true },
    });
    if (!existing) throw new AppError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');

    await prisma.$transaction(async (tx) => {
      for (const p of existing.payments) {
        await tx.payment.delete({ where: { id: p.id } });
      }
      await tx.invoice.delete({ where: { id: invoiceId } });

      if (existing.membershipId) {
        await tx.memberMembership.update({
          where: { id: existing.membershipId },
          data: { status: 'CANCELLED' },
        });
        const remainingActive = await tx.memberMembership.count({
          where: {
            memberId: existing.memberId,
            gymId,
            status: 'ACTIVE',
            endDate: { gte: new Date() },
          },
        });
        if (remainingActive === 0) {
          await tx.member.update({
            where: { id: existing.memberId },
            data: { status: 'EXPIRED' },
          });
        }
      }
    });

    moveToRecycleBin(gymId, {
      entityType: 'payment',
      entityId: existing.id,
      title: `${existing.member?.fullName || 'Member'} · ${existing.invoiceNumber}`,
      subtitle: `Total ₹${Number(existing.totalAmount)} · Paid ₹${Number(existing.paidAmount)}`,
      payload: {
        invoiceNumber: existing.invoiceNumber,
        memberId: existing.memberId,
        totalAmount: Number(existing.totalAmount),
        paidAmount: Number(existing.paidAmount),
      },
      deletedBy: req.user!.email,
    });

    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'INVOICE_DELETED',
      module: 'payments',
      entityType: 'Invoice',
      entityId: existing.id,
      entityName: `${existing.member?.fullName || 'Member'} · ${existing.invoiceNumber}`,
      before: { totalAmount: Number(existing.totalAmount), paidAmount: Number(existing.paidAmount) },
      after: null,
      reason: 'Deleted from payments tab',
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Web').slice(0, 60),
      isSuspicious: true,
    });

    res.json({ success: true, data: { deleted: true } });
  })
);

// POST /api/billing/payments/:id/refund
router.post(
  '/payments/:id/refund',
  requirePermission('billing:refund'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    const paymentId = String(req.params.id);
    const { amount, reason } = refundSchema.parse(req.body);

    const payment = await prisma.payment.findFirst({
      where: { id: paymentId, ...(gymId ? { gymId } : {}) },
      include: { invoice: true },
    });
    if (!payment) throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');

    const refundable = Number(payment.amount) - Number(payment.refundedAmount);
    if (amount > refundable) {
      throw new AppError(400, 'REFUND_EXCEEDS_PAYMENT', `Maximum refundable amount is ${refundable}`);
    }

    const result = await prisma.$transaction(async (tx) => {
      const newRefunded = Number((Number(payment.refundedAmount) + amount).toFixed(2));
      const fullyRefunded = newRefunded >= Number(payment.amount);

      const updatedPayment = await tx.payment.update({
        where: { id: payment.id },
        data: {
          refundedAmount: newRefunded,
          status: fullyRefunded ? 'REFUNDED' : payment.status,
          notes: reason ? `${payment.notes ? payment.notes + ' | ' : ''}Refund: ${reason}` : payment.notes,
        },
      });

      const invPaid = Math.max(0, Number((Number(payment.invoice.paidAmount) - amount).toFixed(2)));
      const invDue = Math.max(0, Number((Number(payment.invoice.totalAmount) - invPaid).toFixed(2)));
      const invStatus: InvoiceStatus =
        invPaid === 0 && fullyRefunded ? 'REFUNDED' : invDue > 0 ? 'PARTIALLY_PAID' : 'PAID';

      const updatedInvoice = await tx.invoice.update({
        where: { id: payment.invoiceId },
        data: {
          paidAmount: invPaid,
          dueAmount: invDue,
          status: invStatus,
        },
      });

      await recordAuditLog(
        {
          gymId: payment.gymId,
          branchId: payment.branchId,
          actorUserId: req.user!.sub,
          action: 'PAYMENT_REFUNDED',
          entityType: 'Payment',
          entityId: payment.id,
          metadata: { amount, reason, invoiceId: payment.invoiceId },
          ipAddress: req.ip,
        },
        tx
      );

      return { payment: updatedPayment, invoice: updatedInvoice };
    });

    res.json({ success: true, data: result });
  })
);

// DELETE /api/billing/payments/:id (Soft-delete payment -> Recycle Bin + recalculate invoice)
router.delete(
  '/payments/:id',
  requireModulePermission('payments', 'delete', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const paymentId = String(req.params.id);
    const existing = await prisma.payment.findFirst({
      where: { id: paymentId, gymId },
      include: { invoice: true, member: true },
    });
    if (!existing) throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');

    const updatedInvoice = await prisma.$transaction(async (tx) => {
      await tx.payment.delete({ where: { id: paymentId } });
      const remaining = await tx.payment.findMany({
        where: { invoiceId: existing.invoiceId, status: 'COMPLETED' },
      });
      const totalPaid = Number(
        remaining.reduce((s, p) => s + Number(p.amount) - Number(p.refundedAmount ?? 0), 0).toFixed(2)
      );
      const totalAmount = Number(existing.invoice.totalAmount);
      const dueAmount = Math.max(0, Number((totalAmount - totalPaid).toFixed(2)));
      const status: InvoiceStatus =
        dueAmount <= 0 ? 'PAID' : totalPaid > 0 ? 'PARTIALLY_PAID' : 'ISSUED';

      return tx.invoice.update({
        where: { id: existing.invoiceId },
        data: { paidAmount: totalPaid, dueAmount, status },
      });
    });

    moveToRecycleBin(gymId, {
      entityType: 'payment',
      entityId: existing.id,
      title: `${existing.member?.fullName || 'Member'} · ₹${Number(existing.amount)}`,
      subtitle: `${existing.invoice.invoiceNumber} · ${existing.method}`,
      payload: {
        invoiceId: existing.invoiceId,
        memberId: existing.memberId,
        amount: Number(existing.amount),
        method: existing.method,
        paidAt: existing.paidAt,
      },
      deletedBy: req.user!.email,
    });

    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'PAYMENT_DELETED',
      module: 'payments',
      entityType: 'Payment',
      entityId: existing.id,
      entityName: `${existing.member?.fullName || 'Member'} · ₹${Number(existing.amount)}`,
      before: { amount: Number(existing.amount), method: existing.method },
      after: null,
      reason: 'Deleted from payments',
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Web').slice(0, 60),
      isSuspicious: true,
    });

    res.json({ success: true, data: { deleted: true, invoice: updatedInvoice } });
  })
);

// DELETE /api/billing/invoices/:id (Soft-delete invoice & its payments -> Recycle Bin)
router.delete(
  '/invoices/:id',
  requireModulePermission('payments', 'delete', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const invoiceId = String(req.params.id);
    const existing = await prisma.invoice.findFirst({
      where: { id: invoiceId, gymId },
      include: { member: true, payments: true },
    });
    if (!existing) throw new AppError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');

    await prisma.$transaction(async (tx) => {
      for (const p of existing.payments) {
        await tx.payment.delete({ where: { id: p.id } });
      }
      await tx.invoice.delete({ where: { id: invoiceId } });

      if (existing.membershipId) {
        await tx.memberMembership.update({
          where: { id: existing.membershipId },
          data: { status: 'CANCELLED' },
        });
        const remainingActive = await tx.memberMembership.count({
          where: {
            memberId: existing.memberId,
            gymId,
            status: 'ACTIVE',
            endDate: { gte: new Date() },
          },
        });
        if (remainingActive === 0) {
          await tx.member.update({
            where: { id: existing.memberId },
            data: { status: 'EXPIRED' },
          });
        }
      }
    });

    moveToRecycleBin(gymId, {
      entityType: 'payment',
      entityId: existing.id,
      title: `${existing.member?.fullName || 'Member'} · ${existing.invoiceNumber}`,
      subtitle: `Total ₹${Number(existing.totalAmount)} · Paid ₹${Number(existing.paidAmount)}`,
      payload: {
        invoiceNumber: existing.invoiceNumber,
        memberId: existing.memberId,
        totalAmount: Number(existing.totalAmount),
        paidAmount: Number(existing.paidAmount),
      },
      deletedBy: req.user!.email,
    });

    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'INVOICE_DELETED',
      module: 'payments',
      entityType: 'Invoice',
      entityId: existing.id,
      entityName: `${existing.member?.fullName || 'Member'} · ${existing.invoiceNumber}`,
      before: { totalAmount: Number(existing.totalAmount), paidAmount: Number(existing.paidAmount) },
      after: null,
      reason: 'Deleted from payments tab',
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Web').slice(0, 60),
      isSuspicious: true,
    });

    res.json({ success: true, data: { deleted: true } });
  })
);

// POST /api/billing/razorpay/order
router.post(
  '/razorpay/order',
  requirePermission('billing:write'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    const { invoiceId } = razorpayOrderSchema.parse(req.body);

    const invoice = await prisma.invoice.findFirst({
      where: { id: invoiceId, ...(gymId ? { gymId } : {}) },
    });
    if (!invoice) throw new AppError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');

    const due = Number(invoice.dueAmount);
    if (due <= 0) {
      throw new AppError(400, 'INVOICE_ALREADY_PAID', 'Invoice has no pending balance');
    }

    const order = await createRazorpayOrder(due, invoice.invoiceNumber);
    res.json({ success: true, data: { order, invoiceId: invoice.id } });
  })
);

// POST /api/billing/razorpay/verify (server-side HMAC verification of checkout callback)
router.post(
  '/razorpay/verify',
  requirePermission('billing:write'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    const body = razorpayVerifySchema.parse(req.body);

    const isValid = verifyRazorpayPaymentSignature(
      body.razorpayOrderId,
      body.razorpayPaymentId,
      body.razorpaySignature
    );

    if (!isValid) {
      throw new AppError(401, 'INVALID_RAZORPAY_SIGNATURE', 'Razorpay payment signature verification failed');
    }

    const existingPayment = await prisma.payment.findUnique({
      where: { razorpayPaymentId: body.razorpayPaymentId },
    });
    const invoice = await prisma.invoice.findFirst({
      where: { id: body.invoiceId, ...(gymId ? { gymId } : {}) },
    });
    if (!invoice) throw new AppError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');

    if (existingPayment) {
      res.json({ success: true, data: { payment: existingPayment, invoice, idempotent: true } });
      return;
    }

    const amount = Number(invoice.dueAmount);
    if (amount <= 0 || invoice.status === 'PAID') {
      throw new AppError(400, 'INVOICE_ALREADY_PAID', 'Invoice has no pending balance');
    }
    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.create({
        data: {
          gymId: invoice.gymId,
          branchId: invoice.branchId,
          memberId: invoice.memberId,
          invoiceId: invoice.id,
          amount,
          method: 'ONLINE',
          status: 'COMPLETED',
          razorpayOrderId: body.razorpayOrderId,
          razorpayPaymentId: body.razorpayPaymentId,
          recordedByUserId: req.user!.sub,
        },
      });

      const updatedInvoice = await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          paidAmount: Number(invoice.paidAmount) + amount,
          dueAmount: 0,
          status: 'PAID',
        },
      });

      return { payment, invoice: updatedInvoice };
    });

    res.json({ success: true, data: result });
  })
);

// DELETE /api/billing/payments/:id (Soft-delete payment -> Recycle Bin + recalculate invoice)
router.delete(
  '/payments/:id',
  requireModulePermission('payments', 'delete', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const paymentId = String(req.params.id);
    const existing = await prisma.payment.findFirst({
      where: { id: paymentId, gymId },
      include: { invoice: true, member: true },
    });
    if (!existing) throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');

    const updatedInvoice = await prisma.$transaction(async (tx) => {
      await tx.payment.delete({ where: { id: paymentId } });
      const remaining = await tx.payment.findMany({
        where: { invoiceId: existing.invoiceId, status: 'COMPLETED' },
      });
      const totalPaid = Number(
        remaining.reduce((s, p) => s + Number(p.amount) - Number(p.refundedAmount ?? 0), 0).toFixed(2)
      );
      const totalAmount = Number(existing.invoice.totalAmount);
      const dueAmount = Math.max(0, Number((totalAmount - totalPaid).toFixed(2)));
      const status: InvoiceStatus =
        dueAmount <= 0 ? 'PAID' : totalPaid > 0 ? 'PARTIALLY_PAID' : 'ISSUED';

      return tx.invoice.update({
        where: { id: existing.invoiceId },
        data: { paidAmount: totalPaid, dueAmount, status },
      });
    });

    moveToRecycleBin(gymId, {
      entityType: 'payment',
      entityId: existing.id,
      title: `${existing.member?.fullName || 'Member'} · ₹${Number(existing.amount)}`,
      subtitle: `${existing.invoice.invoiceNumber} · ${existing.method}`,
      payload: {
        invoiceId: existing.invoiceId,
        memberId: existing.memberId,
        amount: Number(existing.amount),
        method: existing.method,
        paidAt: existing.paidAt,
      },
      deletedBy: req.user!.email,
    });

    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'PAYMENT_DELETED',
      module: 'payments',
      entityType: 'Payment',
      entityId: existing.id,
      entityName: `${existing.member?.fullName || 'Member'} · ₹${Number(existing.amount)}`,
      before: { amount: Number(existing.amount), method: existing.method },
      after: null,
      reason: 'Deleted from payments',
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Web').slice(0, 60),
      isSuspicious: true,
    });

    res.json({ success: true, data: { deleted: true, invoice: updatedInvoice } });
  })
);

// DELETE /api/billing/invoices/:id (Soft-delete invoice & its payments -> Recycle Bin)
router.delete(
  '/invoices/:id',
  requireModulePermission('payments', 'delete', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const invoiceId = String(req.params.id);
    const existing = await prisma.invoice.findFirst({
      where: { id: invoiceId, gymId },
      include: { member: true, payments: true },
    });
    if (!existing) throw new AppError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');

    await prisma.$transaction(async (tx) => {
      for (const p of existing.payments) {
        await tx.payment.delete({ where: { id: p.id } });
      }
      await tx.invoice.delete({ where: { id: invoiceId } });

      if (existing.membershipId) {
        await tx.memberMembership.update({
          where: { id: existing.membershipId },
          data: { status: 'CANCELLED' },
        });
        const remainingActive = await tx.memberMembership.count({
          where: {
            memberId: existing.memberId,
            gymId,
            status: 'ACTIVE',
            endDate: { gte: new Date() },
          },
        });
        if (remainingActive === 0) {
          await tx.member.update({
            where: { id: existing.memberId },
            data: { status: 'EXPIRED' },
          });
        }
      }
    });

    moveToRecycleBin(gymId, {
      entityType: 'payment',
      entityId: existing.id,
      title: `${existing.member?.fullName || 'Member'} · ${existing.invoiceNumber}`,
      subtitle: `Total ₹${Number(existing.totalAmount)} · Paid ₹${Number(existing.paidAmount)}`,
      payload: {
        invoiceNumber: existing.invoiceNumber,
        memberId: existing.memberId,
        totalAmount: Number(existing.totalAmount),
        paidAmount: Number(existing.paidAmount),
      },
      deletedBy: req.user!.email,
    });

    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'INVOICE_DELETED',
      module: 'payments',
      entityType: 'Invoice',
      entityId: existing.id,
      entityName: `${existing.member?.fullName || 'Member'} · ${existing.invoiceNumber}`,
      before: { totalAmount: Number(existing.totalAmount), paidAmount: Number(existing.paidAmount) },
      after: null,
      reason: 'Deleted from payments tab',
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Web').slice(0, 60),
      isSuspicious: true,
    });

    res.json({ success: true, data: { deleted: true } });
  })
);

export default router;
