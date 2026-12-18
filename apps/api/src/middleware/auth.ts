import { NextFunction, Request, Response } from 'express';
import { evaluateGymAccess, evaluateMaintenanceMode } from '../lib/gym-access-store';
import { prisma } from '../lib/prisma';
import { findStaffByUserId, ModulePermission, PermissionModule } from '../lib/luxury-store';
import { getGymFeatureFlags } from '../lib/superadmin-store';
import { AppError } from '../utils/errors';
import { AccessTokenPayload, verifyAccessToken } from '../utils/jwt';

export type Role =
  | 'SUPER_ADMIN'
  | 'GYM_OWNER'
  | 'BRANCH_MANAGER'
  | 'RECEPTIONIST'
  | 'TRAINER'
  | 'ACCOUNTANT'
  | 'MEMBER';

export type Permission =
  | 'gym:manage'
  | 'branch:manage'
  | 'dashboard:view'
  | 'members:read'
  | 'members:write'
  | 'members:archive'
  | 'plans:read'
  | 'plans:write'
  | 'attendance:read'
  | 'attendance:write'
  | 'billing:read'
  | 'billing:write'
  | 'billing:refund'
  | 'portal:read';

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  SUPER_ADMIN: [
    'gym:manage',
    'branch:manage',
    'dashboard:view',
    'members:read',
    'members:write',
    'members:archive',
    'plans:read',
    'plans:write',
    'attendance:read',
    'attendance:write',
    'billing:read',
    'billing:write',
    'billing:refund',
    'portal:read',
  ],
  GYM_OWNER: [
    'gym:manage',
    'branch:manage',
    'dashboard:view',
    'members:read',
    'members:write',
    'members:archive',
    'plans:read',
    'plans:write',
    'attendance:read',
    'attendance:write',
    'billing:read',
    'billing:write',
    'billing:refund',
  ],
  BRANCH_MANAGER: [
    'branch:manage',
    'dashboard:view',
    'members:read',
    'members:write',
    'members:archive',
    'plans:read',
    'plans:write',
    'attendance:read',
    'attendance:write',
    'billing:read',
    'billing:write',
  ],
  RECEPTIONIST: [
    'dashboard:view',
    'members:read',
    'members:write',
    'plans:read',
    'attendance:read',
    'attendance:write',
    'billing:read',
    'billing:write',
  ],
  TRAINER: [
    'dashboard:view',
    'members:read',
    'plans:read',
    'attendance:read',
    'attendance:write',
  ],
  ACCOUNTANT: [
    'dashboard:view',
    'members:read',
    'plans:read',
    'billing:read',
    'billing:write',
    'billing:refund',
  ],
  MEMBER: ['portal:read', 'plans:read', 'attendance:read', 'billing:read'],
};

declare global {
  namespace Express {
    interface Request {
      user?: AccessTokenPayload;
      tenantGymId?: string;
    }
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError(401, 'UNAUTHORIZED', 'Missing or invalid authorization header');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError(401, 'UNAUTHORIZED', 'Missing bearer token');
  }

  try {
    const payload = verifyAccessToken(token);
    req.user = payload;
    next();
  } catch {
    throw new AppError(401, 'INVALID_TOKEN', 'Access token is invalid or expired');
  }
}

export function requireRole(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    }
    if (!allowedRoles.includes(req.user.role as Role)) {
      throw new AppError(403, 'FORBIDDEN', 'Insufficient role permissions');
    }
    next();
  };
}

const PERMISSION_TO_MODULE: Partial<
  Record<Permission, { module: PermissionModule; actions: Array<keyof ModulePermission> }>
> = {
  'gym:manage': { module: 'settings', actions: ['view', 'edit'] },
  'branch:manage': { module: 'settings', actions: ['view', 'edit'] },
  'dashboard:view': { module: 'dashboardMoney', actions: ['view'] },
  'members:read': { module: 'members', actions: ['view'] },
  'members:write': { module: 'members', actions: ['add', 'edit'] },
  'members:archive': { module: 'members', actions: ['delete'] },
  'plans:read': { module: 'plans', actions: ['view'] },
  'plans:write': { module: 'plans', actions: ['add', 'edit'] },
  'attendance:read': { module: 'members', actions: ['view'] },
  'attendance:write': { module: 'members', actions: ['edit'] },
  'billing:read': { module: 'payments', actions: ['view'] },
  'billing:write': { module: 'payments', actions: ['add', 'edit'] },
  'billing:refund': { module: 'payments', actions: ['edit', 'delete'] },
};

export function requireModulePermission(
  module: PermissionModule | 'biometric',
  action: keyof ModulePermission,
  fallbackRoles: Role[] = ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']
) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    }
    const role = req.user.role as Role;
    if (role === 'SUPER_ADMIN') {
      next();
      return;
    }
    if (role === 'MEMBER') {
      throw new AppError(403, 'FORBIDDEN', 'Insufficient role permissions');
    }

    if (req.user.gymId) {
      const featureFlags = getGymFeatureFlags(req.user.gymId);
      if (featureFlags.modules[module] === false) {
        throw new AppError(403, 'FEATURE_DISABLED', `Feature "${module}" is disabled for this gym`);
      }
    }

    if (role === 'GYM_OWNER') {
      next();
      return;
    }

    const staffAccess = req.user.gymId ? findStaffByUserId(req.user.gymId, req.user.sub) : undefined;
    if (staffAccess?.isActive === false) {
      throw new AppError(403, 'ACCOUNT_DISABLED', 'Your staff account has been deactivated');
    }
    const modPerms = (
      staffAccess?.permissions?.modules as Record<string, ModulePermission | undefined> | undefined
    )?.[module];
    if (staffAccess?.permissions?.modules && modPerms) {
      if (modPerms[action]) {
        next();
        return;
      }
      throw new AppError(403, 'FORBIDDEN', `Permission "${module}.${action}" is disabled by admin`);
    }
    if (staffAccess?.permissions?.modules && module !== 'biometric') {
      throw new AppError(403, 'FORBIDDEN', `Permission "${module}.${action}" is disabled by admin`);
    }

    if (!fallbackRoles.includes(role)) {
      throw new AppError(403, 'FORBIDDEN', 'Insufficient role permissions');
    }
    next();
  };
}

export function requirePermission(...requiredPermissions: Permission[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    }
    const role = req.user.role as Role;
    if (role !== 'SUPER_ADMIN' && req.user.gymId) {
      const featureFlags = getGymFeatureFlags(req.user.gymId);
      for (const p of requiredPermissions) {
        if (p === 'dashboard:view') {
          if (
            featureFlags.modules.dashboardMoney === false &&
            featureFlags.modules.dashboardMembers === false
          ) {
            throw new AppError(403, 'FEATURE_DISABLED', 'Dashboard feature is disabled for this gym');
          }
          continue;
        }
        const mapping = PERMISSION_TO_MODULE[p];
        if (mapping && featureFlags.modules[mapping.module] === false) {
          throw new AppError(
            403,
            'FEATURE_DISABLED',
            `Feature "${mapping.module}" is disabled for this gym`
          );
        }
      }
    }

    const isStaffRole = ['BRANCH_MANAGER', 'RECEPTIONIST', 'TRAINER', 'ACCOUNTANT'].includes(role);
    const staffAccess =
      isStaffRole && req.user.gymId ? findStaffByUserId(req.user.gymId, req.user.sub) : undefined;
    if (staffAccess?.isActive === false) {
      throw new AppError(403, 'ACCOUNT_DISABLED', 'Your staff account has been deactivated');
    }

    if (staffAccess?.permissions?.modules) {
      const modules = staffAccess.permissions.modules;
      const hasAll = requiredPermissions.every((p) => {
        if (p === 'dashboard:view') {
          return Boolean(modules.dashboardMoney?.view || modules.dashboardMembers?.view);
        }
        const mapping = PERMISSION_TO_MODULE[p];
        if (!mapping) {
          return (ROLE_PERMISSIONS[role] ?? []).includes(p);
        }
        const modPerms = modules[mapping.module];
        if (!modPerms) return false;
        return mapping.actions.some((act) => Boolean(modPerms[act]));
      });
      if (!hasAll) {
        throw new AppError(403, 'FORBIDDEN', 'Missing required permission');
      }
      next();
      return;
    }

    const perms = ROLE_PERMISSIONS[role] ?? [];
    const hasAll = requiredPermissions.every((p) => perms.includes(p));
    if (!hasAll) {
      throw new AppError(403, 'FORBIDDEN', 'Missing required permission');
    }
    next();
  };
}

/**
 * Enforces multi-tenant isolation by extracting gymId strictly from the verified JWT.
 * Never trusts client-supplied gymId in body/query/params for non-SUPER_ADMIN users.
 */
export function requireTenant(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  }

  if (req.user.role === 'SUPER_ADMIN') {
    // Super Admin can optionally scope via query/header or default to first active gym
    const scopedGymId =
      (typeof req.query.gymId === 'string' && req.query.gymId) ||
      (typeof req.headers['x-gym-id'] === 'string' && req.headers['x-gym-id']) ||
      req.user.gymId;

    if (scopedGymId) {
      req.tenantGymId = scopedGymId;
      next();
      return;
    }

    prisma.gym
      .findFirst({ select: { id: true }, orderBy: { createdAt: 'asc' } })
      .then((firstGym) => {
        if (firstGym) req.tenantGymId = firstGym.id;
        next();
      })
      .catch(next);
    return;
  }

  if (!req.user.gymId) {
    throw new AppError(403, 'TENANT_REQUIRED', 'User is not associated with a gym tenant');
  }

  const gymId = req.user.gymId;
  const userId = req.user.sub;
  Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { isActive: true } }),
    prisma.gym.findUnique({ where: { id: gymId }, select: { status: true, createdAt: true } }),
  ])
    .then(([dbUser, gym]) => {
      if (!dbUser || !dbUser.isActive) {
        return next(new AppError(403, 'ACCOUNT_DISABLED', 'Your account has been deactivated'));
      }
      if (!gym) {
        return next(new AppError(404, 'GYM_NOT_FOUND', 'Gym tenant not found'));
      }
      if (gym.status === 'SUSPENDED') {
        return next(
          new AppError(
            403,
            'GYM_SUSPENDED',
            'Your gym account has been suspended. Contact Admin at 6398743132.'
          )
        );
      }
      const maint = evaluateMaintenanceMode(gymId);
      if (maint.inMaintenance && (maint.target === 'ADMIN' || maint.target === 'BOTH')) {
        return next(
          new AppError(
            403,
            'ADMIN_MAINTENANCE',
            maint.message ||
              'Admin panel is currently undergoing scheduled maintenance. Please check back shortly.'
          )
        );
      }
      const access = evaluateGymAccess(gymId, gym.createdAt);
      if (access.locked) {
        return next(
          new AppError(
            403,
            access.reason || 'GYM_LOCKED',
            access.message || 'Your gym account is locked.'
          )
        );
      }
      req.tenantGymId = gymId;
      next();
    })
    .catch(next);
}
