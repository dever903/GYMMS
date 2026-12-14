import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { AppError } from '../utils/errors';
import { findSuperAdminById } from '../lib/superadmin-store';

export interface SuperAdminTokenPayload {
  sub: string;
  email: string;
  aud: 'superadmin';
  reauthAt?: number;
}

function getSuperAdminSecret(): string {
  const secret = process.env.SUPERADMIN_JWT_SECRET || (process.env.JWT_ACCESS_SECRET ? `${process.env.JWT_ACCESS_SECRET}-superadmin-ns` : '');
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('SUPERADMIN_JWT_SECRET must be configured in production');
    }
    return 'dev-secret-superadmin-ns';
  }
  return secret;
}

export function signSuperAdminToken(payload: Omit<SuperAdminTokenPayload, 'aud'>): string {
  return jwt.sign({ ...payload, aud: 'superadmin' }, getSuperAdminSecret(), {
    expiresIn: '2h',
  });
}

export function verifySuperAdminToken(token: string): SuperAdminTokenPayload {
  const decoded = jwt.verify(token, getSuperAdminSecret(), {
    audience: 'superadmin',
  }) as SuperAdminTokenPayload;
  if (decoded.aud !== 'superadmin') {
    throw new Error('Invalid superadmin audience');
  }
  return decoded;
}

declare global {
  namespace Express {
    interface Request {
      superAdmin?: SuperAdminTokenPayload;
    }
  }
}

export function requireSuperAdmin(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError(401, 'UNAUTHORIZED', 'Super Admin bearer token required');
  }
  const token = authHeader.slice(7).trim();
  try {
    const payload = verifySuperAdminToken(token);
    const admin = findSuperAdminById(payload.sub);
    if (!admin) {
      throw new AppError(401, 'UNAUTHORIZED', 'Super Admin account not found');
    }
    req.superAdmin = payload;
    next();
  } catch {
    throw new AppError(401, 'INVALID_TOKEN', 'Invalid or expired Super Admin token');
  }
}

export function requireRecentReauth(maxAgeMinutes = 10) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.superAdmin?.reauthAt) {
      throw new AppError(403, 'REAUTH_REQUIRED', 'Recent password + 2FA re-authentication required');
    }
    const ageMs = Date.now() - req.superAdmin.reauthAt;
    if (ageMs > maxAgeMinutes * 60 * 1000) {
      throw new AppError(403, 'REAUTH_EXPIRED', 'Re-authentication expired. Please verify password + 2FA again.');
    }
    next();
  };
}
