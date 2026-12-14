import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { recordProblem } from '../lib/superadmin-store';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request payload',
        details: err.errors.map((e) => ({
          path: e.path.join('.'),
          message: e.message,
        })),
      },
    });
    return;
  }

  // Prisma initialization / connection / missing-table errors
  if (typeof err === 'object' && err !== null) {
    const errObj = err as { name?: string; code?: string; message?: string; meta?: Record<string, unknown> };

    if (
      errObj.name === 'PrismaClientInitializationError' ||
      errObj.code === 'P1000' ||
      errObj.code === 'P1001' ||
      errObj.code === 'P1002' ||
      errObj.code === 'P1003'
    ) {
      recordProblem({
        severity: 'critical',
        category: 'database',
        title: `Database unavailable (${errObj.code || errObj.name || 'DB'})`,
        details: errObj.message || 'PostgreSQL connection failed',
      });
      res.status(503).json({
        success: false,
        error: {
          code: 'DATABASE_UNAVAILABLE',
          message:
            'Database is not connected. Set DATABASE_URL in .env to a running PostgreSQL instance and run migrations.',
        },
      });
      return;
    }

    if (errObj.code === 'P2021' || errObj.code === 'P2022') {
      recordProblem({
        severity: 'critical',
        category: 'database',
        title: `Database schema not migrated (${errObj.code})`,
        details: errObj.message || 'Missing tables or columns; run manual migration.',
      });
      res.status(503).json({
        success: false,
        error: {
          code: 'DATABASE_NOT_INITIALIZED',
          message:
            'Database schema is not initialized. Run npm run db:migrate and npm run db:seed.',
        },
      });
      return;
    }

    if (errObj.code === 'P2002') {
      res.status(409).json({
        success: false,
        error: {
          code: 'CONFLICT',
          message: 'A record with this unique value already exists',
          details: errObj.meta,
        },
      });
      return;
    }
    if (errObj.code === 'P2025') {
      res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Requested record was not found',
        },
      });
      return;
    }
  }

  console.error('[Unhandled Error]', err);
  recordProblem({
    severity: 'high',
    category: 'backend',
    gymId: (_req as { tenantGymId?: string }).tenantGymId ?? null,
    title: 'Unhandled API Error (500)',
    details: `${_req.method} ${_req.originalUrl}: ${err instanceof Error ? err.message : String(err)}`,
  });
  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
    },
  });
}
