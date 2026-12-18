import { Router } from 'express';
import { z } from 'zod';
import {
  buildRoleTemplate,
  createStaffRecord,
  findStaffById,
  generateSecurityCodeOnce,
  getSecurityCodeState,
  listStaff,
  listStaffSessions,
  logActivity,
  PERMISSION_MODULES,
  resetSecurityCode,
  revokeAllStaffSessions,
  StaffPermissionMatrix,
  updateStaffRecord,
} from '../lib/luxury-store';
import { prisma } from '../lib/prisma';
import { requireAuth, requireModulePermission, requireRole, requireTenant } from '../middleware/auth';
import { AppError, asyncHandler } from '../utils/errors';
import { hashPassword, verifyPassword } from '../utils/password';
import { getDecryptedUserPasswords, saveEncryptedUserPassword } from '../lib/password-vault';

const router = Router();
router.use(requireAuth, requireTenant);

const modulePermSchema = z.object({
  view: z.boolean(),
  add: z.boolean(),
  edit: z.boolean(),
  delete: z.boolean(),
  export: z.boolean(),
  restore: z.boolean(),
});

const restrictionsSchema = z.object({
  hidePhone: z.boolean().default(false),
  hideFinancials: z.boolean().default(false),
  hideDues: z.boolean().default(false),
  ownMembersOnly: z.boolean().default(false),
  maxDiscountPct: z.coerce.number().min(0).max(100).default(10),
});

const permissionMatrixSchema = z.object({
  modules: z.record(z.enum(PERMISSION_MODULES), modulePermSchema),
  restrictions: restrictionsSchema.default({
    hidePhone: false,
    hideFinancials: false,
    hideDues: false,
    ownMembersOnly: false,
    maxDiscountPct: 10,
  }),
});

const createStaffSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email().toLowerCase(),
  phone: z.string().min(6).max(20),
  password: z.string().min(6).max(128),
  role: z.enum(['BRANCH_MANAGER', 'RECEPTIONIST', 'TRAINER', 'ACCOUNTANT']).default('RECEPTIONIST'),
  templateName: z.enum(['Manager', 'Receptionist', 'Trainer', 'Custom']).optional(),
  permissions: permissionMatrixSchema.optional(),
});

const updateStaffSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().min(6).max(20).optional(),
  role: z.enum(['BRANCH_MANAGER', 'RECEPTIONIST', 'TRAINER', 'ACCOUNTANT']).optional(),
  templateName: z.enum(['Manager', 'Receptionist', 'Trainer', 'Custom']).optional(),
  isActive: z.boolean().optional(),
  permissions: permissionMatrixSchema.optional(),
});

const resetCodeSchema = z.object({
  adminPassword: z.string().min(1),
});

// GET /api/staff
router.get(
  '/',
  requireModulePermission('staffAccess', 'view', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    let staffList = listStaff(gymId);
    const dbUsers = await prisma.user.findMany({
      where: {
        gymId,
        role: { in: ['BRANCH_MANAGER', 'RECEPTIONIST', 'TRAINER', 'ACCOUNTANT'] },
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const knownUserIds = new Set(staffList.map((s) => s.userId));
    for (const u of dbUsers) {
      if (!knownUserIds.has(u.id)) {
        const defaultTemplate =
          u.role === 'BRANCH_MANAGER' ? 'Manager' : u.role === 'TRAINER' ? 'Trainer' : 'Receptionist';
        const created = createStaffRecord({
          userId: u.id,
          gymId,
          fullName: u.fullName,
          email: u.email,
          phone: u.phone ?? '',
          role: u.role as 'BRANCH_MANAGER' | 'RECEPTIONIST' | 'TRAINER' | 'ACCOUNTANT',
          templateName: defaultTemplate,
          isActive: u.isActive,
          permissions: buildRoleTemplate(defaultTemplate),
        });
        staffList = [created, ...staffList];
      }
    }

    const canSeePasswords = req.user!.role === 'GYM_OWNER' || req.user!.role === 'SUPER_ADMIN';
    const vaultMap = canSeePasswords
      ? await getDecryptedUserPasswords(staffList.map((s) => s.userId))
      : {};

    const staffWithPasswords = staffList.map((s) => ({
      ...s,
      ...(canSeePasswords ? { visiblePassword: vaultMap[s.userId] ?? null } : {}),
    }));

    res.json({
      success: true,
      data: {
        staff: staffWithPasswords,
        templates: {
          Manager: buildRoleTemplate('Manager'),
          Receptionist: buildRoleTemplate('Receptionist'),
          Trainer: buildRoleTemplate('Trainer'),
        },
        modules: PERMISSION_MODULES,
      },
    });
  })
);

// POST /api/staff
router.post(
  '/',
  requireModulePermission('staffAccess', 'add', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const body = createStaffSchema.parse(req.body);
    const isOwnerOrSuperAdmin = req.user!.role === 'GYM_OWNER' || req.user!.role === 'SUPER_ADMIN';
    if (!isOwnerOrSuperAdmin) {
      if (body.role === 'BRANCH_MANAGER') {
        throw new AppError(403, 'FORBIDDEN', 'Only Gym Owner or Super Admin can assign BRANCH_MANAGER role');
      }
      if (body.permissions !== undefined) {
        throw new AppError(403, 'FORBIDDEN', 'Only Gym Owner or Super Admin can assign custom permissions');
      }
    }

    const existing = await prisma.user.findUnique({ where: { email: body.email } });
    if (existing) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
    }

    const branch = await prisma.branch.findFirst({ where: { gymId, isMain: true } });
    const passwordHash = await hashPassword(body.password);

    const user = await prisma.user.create({
      data: {
        gymId,
        branchId: branch?.id ?? null,
        email: body.email,
        passwordHash,
        fullName: body.fullName,
        phone: body.phone,
        role: body.role,
        isEmailVerified: true,
        isActive: true,
      },
    });

    const defaultTemplate =
      body.templateName && body.templateName !== 'Custom'
        ? body.templateName
        : body.role === 'BRANCH_MANAGER'
          ? 'Manager'
          : body.role === 'TRAINER'
            ? 'Trainer'
            : 'Receptionist';

    const permissions: StaffPermissionMatrix =
      (body.permissions as StaffPermissionMatrix | undefined) ?? buildRoleTemplate(defaultTemplate);

    const staff = createStaffRecord({
      userId: user.id,
      gymId,
      fullName: body.fullName,
      email: body.email,
      phone: body.phone,
      role: body.role,
      templateName: body.permissions ? body.templateName ?? 'Custom' : defaultTemplate,
      isActive: true,
      permissions,
    });

    await saveEncryptedUserPassword(user.id, gymId, body.password, body.role);

    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'STAFF_CREATED',
      module: 'staff_access',
      entityType: 'Staff',
      entityId: staff.id,
      entityName: `${staff.fullName} (${staff.role})`,
      before: null,
      after: { email: staff.email, role: staff.role, template: staff.templateName },
      reason: null,
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Unknown').slice(0, 60),
      isSuspicious: false,
    });

    res.status(201).json({
      success: true,
      data: {
        staff: {
          ...staff,
          ...(isOwnerOrSuperAdmin ? { visiblePassword: body.password } : {}),
        },
      },
    });
  })
);

// PATCH /api/staff/:id/password
router.patch(
  '/:id/password',
  requireRole('SUPER_ADMIN', 'GYM_OWNER'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const { password } = z.object({ password: z.string().min(6).max(128) }).parse(req.body);
    const staffId = String(req.params.id);
    const current = findStaffById(gymId, staffId);
    const targetUserId = current?.userId ?? staffId;

    const user = await prisma.user.findFirst({
      where: {
        id: targetUserId,
        gymId,
        role: { in: ['BRANCH_MANAGER', 'RECEPTIONIST', 'TRAINER', 'ACCOUNTANT'] },
      },
    });
    if (!user) throw new AppError(404, 'STAFF_NOT_FOUND', 'Staff member not found');

    const passwordHash = await hashPassword(password);
    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
      prisma.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);

    await saveEncryptedUserPassword(user.id, gymId, password, user.role);

    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'STAFF_PASSWORD_UPDATED',
      module: 'staff_access',
      entityType: 'Staff',
      entityId: staffId,
      entityName: `${user.fullName} (${user.role})`,
      before: null,
      after: { email: user.email },
      reason: null,
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Unknown').slice(0, 60),
      isSuspicious: false,
    });

    res.json({ success: true, data: { updated: true, visiblePassword: password } });
  })
);

async function handleStaffUpdate(req: any, res: any) {
  const gymId = req.tenantGymId;
  if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

  const staffId = String(req.params.id);
  const current = findStaffById(gymId, staffId);
  if (!current) throw new AppError(404, 'STAFF_NOT_FOUND', 'Staff member not found');

  const body = updateStaffSchema.parse(req.body);
  const isOwnerOrSuperAdmin = req.user!.role === 'GYM_OWNER' || req.user!.role === 'SUPER_ADMIN';

  if (
    current.userId === req.user!.sub &&
    (body.role !== undefined || body.permissions !== undefined || body.templateName !== undefined)
  ) {
    throw new AppError(403, 'FORBIDDEN', 'You cannot modify your own role or permissions');
  }

  if (!isOwnerOrSuperAdmin) {
    if (current.role === 'BRANCH_MANAGER') {
      throw new AppError(403, 'FORBIDDEN', 'Only Gym Owner or Super Admin can modify a BRANCH_MANAGER account');
    }
    if (body.role === 'BRANCH_MANAGER') {
      throw new AppError(403, 'FORBIDDEN', 'Only Gym Owner or Super Admin can assign BRANCH_MANAGER role');
    }
    if (body.permissions !== undefined) {
      throw new AppError(403, 'FORBIDDEN', 'Only Gym Owner or Super Admin can assign custom permissions');
    }
  }

  if (body.isActive !== undefined || body.role !== undefined || body.fullName !== undefined) {
    await prisma.user.update({
      where: { id: current.userId },
      data: {
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        ...(body.role !== undefined ? { role: body.role } : {}),
        ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
      },
    });
  }

  if (body.isActive === false) {
    await prisma.refreshToken.updateMany({
      where: { userId: current.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    revokeAllStaffSessions(gymId, current.userId);
  }

  const updated = updateStaffRecord(gymId, staffId, {
    ...body,
    permissions: body.permissions as StaffPermissionMatrix | undefined,
  });

  logActivity({
    gymId,
    actorId: req.user!.sub,
    actorName: req.user!.email,
    actorRole: req.user!.role,
    action: 'STAFF_PERMISSIONS_UPDATED',
    module: 'staff_access',
    entityType: 'Staff',
    entityId: staffId,
    entityName: current.fullName,
    before: { role: current.role, isActive: current.isActive, restrictions: current.permissions.restrictions },
    after: {
      role: updated?.role,
      isActive: updated?.isActive,
      restrictions: updated?.permissions.restrictions,
    },
    reason: null,
    ip: req.ip ?? '127.0.0.1',
    device: String(req.headers['user-agent'] ?? 'Unknown').slice(0, 60),
    isSuspicious: false,
  });

  res.json({ success: true, data: { staff: updated } });
}

router.put('/:id', requireModulePermission('staffAccess', 'edit', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']), asyncHandler(handleStaffUpdate));
router.patch('/:id', requireModulePermission('staffAccess', 'edit', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']), asyncHandler(handleStaffUpdate));

// GET /api/staff/security-code
router.get(
  '/security-code',
  requireRole('SUPER_ADMIN', 'GYM_OWNER'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');
    const state = getSecurityCodeState(gymId);
    res.json({
      success: true,
      data: {
        generated: state.isGenerated,
        isGenerated: state.isGenerated,
        code: state.plainCode ?? null,
        revealedCode: state.plainCode ?? null,
        maskedCode:
          state.plainCode || (state.lastFourHint ? `****${state.lastFourHint}` : undefined),
        generatedAt: state.generatedAt,
        lastFourHint: state.lastFourHint,
        trustedDeviceCount: state.trustedDevices.size,
      },
    });
  })
);

// POST /api/staff/security-code/generate (8-digit lifetime fixed code, disabled after first generation)
router.post(
  '/security-code/generate',
  requireRole('SUPER_ADMIN', 'GYM_OWNER'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const result = generateSecurityCodeOnce(gymId);
    if (!result) {
      throw new AppError(
        409,
        'CODE_ALREADY_GENERATED',
        'Gym security code has already been generated. Use Reset with admin password to rotate it.'
      );
    }

    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'GYM_SECURITY_CODE_GENERATED',
      module: 'staff_access',
      entityType: 'SecurityCode',
      entityId: gymId,
      entityName: `****${result.state.lastFourHint}`,
      before: null,
      after: { lastFourHint: result.state.lastFourHint },
      reason: null,
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Unknown').slice(0, 60),
      isSuspicious: false,
    });

    res.status(201).json({
      success: true,
      data: {
        code: result.code,
        isGenerated: result.state.isGenerated,
        generatedAt: result.state.generatedAt,
        lastFourHint: result.state.lastFourHint,
      },
    });
  })
);

// POST /api/staff/security-code/reset (requires admin password verification)
router.post(
  '/security-code/reset',
  requireRole('SUPER_ADMIN', 'GYM_OWNER'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const { adminPassword } = resetCodeSchema.parse(req.body);
    const adminUser = await prisma.user.findUnique({ where: { id: req.user!.sub } });
    if (!adminUser || !(await verifyPassword(adminPassword, adminUser.passwordHash))) {
      throw new AppError(401, 'INVALID_PASSWORD', 'Admin password verification failed');
    }

    const result = resetSecurityCode(gymId);

    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'GYM_SECURITY_CODE_RESET',
      module: 'staff_access',
      entityType: 'SecurityCode',
      entityId: gymId,
      entityName: `****${result.state.lastFourHint}`,
      before: null,
      after: { lastFourHint: result.state.lastFourHint },
      reason: 'Admin verified reset',
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Unknown').slice(0, 60),
      isSuspicious: true,
    });

    res.json({
      success: true,
      data: {
        code: result.code,
        isGenerated: result.state.isGenerated,
        generatedAt: result.state.generatedAt,
        lastFourHint: result.state.lastFourHint,
      },
    });
  })
);

// GET /api/staff/:id/sessions
router.get(
  '/:id/sessions',
  requireRole('SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const staff = findStaffById(gymId, String(req.params.id));
    if (!staff) throw new AppError(404, 'STAFF_NOT_FOUND', 'Staff member not found');

    const sessions = listStaffSessions(gymId, staff.userId);
    res.json({ success: true, data: { sessions } });
  })
);

// POST /api/staff/:id/force-logout
router.post(
  '/:id/force-logout',
  requireRole('SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER'),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId;
    if (!gymId) throw new AppError(400, 'TENANT_REQUIRED', 'gymId is required');

    const staff = findStaffById(gymId, String(req.params.id));
    if (!staff) throw new AppError(404, 'STAFF_NOT_FOUND', 'Staff member not found');

    await prisma.refreshToken.updateMany({
      where: { userId: staff.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    const revokedSessions = revokeAllStaffSessions(gymId, staff.userId);

    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'STAFF_FORCE_LOGOUT',
      module: 'staff_access',
      entityType: 'Staff',
      entityId: staff.id,
      entityName: staff.fullName,
      before: null,
      after: { revokedSessions },
      reason: 'Forced logout by admin',
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Unknown').slice(0, 60),
      isSuspicious: true,
    });

    res.json({ success: true, data: { loggedOut: true, revokedSessions } });
  })
);

export default router;
