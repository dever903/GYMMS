import fs from 'node:fs';
import path from 'node:path';
import { prisma } from './prisma';
import { getIstDateParts } from '../utils/ist-date';

export const BACKUPS_DIR = path.resolve(process.cwd(), '../../backups');
export const MAX_DAILY_BACKUPS = 10;

export type BackupReason = 'daily' | 'manual' | 'pre-migrate' | 'pre-restore';

export interface BackupFileInfo {
  filename: string;
  reason: string;
  sizeBytes: number;
  createdAt: string;
}

function ensureBackupsDir(): void {
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }
}

export function enforceDailyFifoRetention(
  maxFiles = MAX_DAILY_BACKUPS,
  dir = BACKUPS_DIR
): string[] {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const dailyFiles = fs
    .readdirSync(dir)
    .filter((f) => /^gym-daily-\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort(); // chronological YYYY-MM-DD ascending (oldest first)

  const deleted: string[] = [];
  while (dailyFiles.length > maxFiles) {
    const oldest = dailyFiles.shift();
    if (oldest) {
      fs.unlinkSync(path.join(dir, oldest));
      deleted.push(oldest);
    }
  }
  return deleted;
}

export async function collectFullSnapshot(gymId?: string): Promise<Record<string, unknown>> {
  const gymWhere = gymId ? { id: gymId } : undefined;
  const tenantWhere = gymId ? { gymId } : undefined;
  const [gyms, branches, users, members, plans, memberships, invoices, payments, auditLogs] =
    await Promise.all([
      prisma.gym.findMany(gymWhere ? { where: gymWhere } : undefined),
      prisma.branch.findMany(tenantWhere ? { where: tenantWhere } : undefined),
      prisma.user.findMany({
        ...(tenantWhere ? { where: tenantWhere } : {}),
        select: {
          id: true,
          gymId: true,
          branchId: true,
          email: true,
          fullName: true,
          phone: true,
          role: true,
          isActive: true,
          isEmailVerified: true,
          createdAt: true,
          updatedAt: true,
          lastLoginAt: true,
        },
      }),
      prisma.member.findMany(tenantWhere ? { where: tenantWhere } : undefined),
      prisma.membershipPlan.findMany(tenantWhere ? { where: tenantWhere } : undefined),
      prisma.memberMembership.findMany(tenantWhere ? { where: tenantWhere } : undefined),
      prisma.invoice.findMany(tenantWhere ? { where: tenantWhere } : undefined),
      prisma.payment.findMany(tenantWhere ? { where: tenantWhere } : undefined),
      prisma.auditLog.findMany({
        ...(tenantWhere ? { where: tenantWhere } : {}),
        orderBy: { createdAt: 'desc' },
        take: 1000,
      }),
    ]);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    databaseMode: process.env.DEV_IN_MEMORY_DB === 'true' ? 'dev-memory' : 'postgresql',
    tables: {
      gyms,
      branches,
      users,
      members,
      plans,
      memberships,
      invoices,
      payments,
      auditLogs,
    },
  };
}

export async function createBackupSnapshot(
  reason: BackupReason = 'manual'
): Promise<{ filename: string; filePath: string; prunedDailyFiles: string[]; createdAt: string }> {
  ensureBackupsDir();
  const now = new Date();
  const snapshot = await collectFullSnapshot();
  const payload = JSON.stringify({ ...snapshot, reason }, null, 2);

  let filename: string;
  if (reason === 'daily') {
    const ist = getIstDateParts(now);
    const yyyy = ist.year;
    const mm = String(ist.month).padStart(2, '0');
    const dd = String(ist.day).padStart(2, '0');
    filename = `gym-daily-${yyyy}-${mm}-${dd}.json`;
  } else {
    const stamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
    filename = `gym-backup-${stamp}-${reason}.json`;
  }

  const filePath = path.join(BACKUPS_DIR, filename);
  fs.writeFileSync(filePath, payload, 'utf8');

  const prunedDailyFiles = reason === 'daily' ? enforceDailyFifoRetention(MAX_DAILY_BACKUPS) : [];
  return {
    filename,
    filePath,
    prunedDailyFiles,
    createdAt: now.toISOString(),
  };
}

export function listBackups(): { backups: BackupFileInfo[]; lastBackupAt: string | null } {
  ensureBackupsDir();
  const files = fs
    .readdirSync(BACKUPS_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((filename) => {
      const fullPath = path.join(BACKUPS_DIR, filename);
      const stat = fs.statSync(fullPath);
      const reason = filename.startsWith('gym-daily-')
        ? 'daily'
        : filename.includes('-pre-migrate')
          ? 'pre-migrate'
          : filename.includes('-pre-restore')
            ? 'pre-restore'
            : 'manual';
      return {
        filename,
        reason,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return {
    backups: files,
    lastBackupAt: files[0]?.createdAt ?? null,
  };
}

export function resolveSafeBackupPath(filename: string): string | null {
  if (!/^[a-zA-Z0-9._-]+\.json$/.test(filename)) return null;
  const baseDir = path.resolve(BACKUPS_DIR);
  const fullPath = path.resolve(baseDir, filename);
  const rel = path.relative(baseDir, fullPath);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  if (!fs.existsSync(fullPath)) return null;
  return fullPath;
}

let dailySchedulerTimer: NodeJS.Timeout | null = null;
let lastBackupIstDateKey: string | null = null;

export function getCurrentIstHourMinute(now: Date = new Date()): {
  hour: number;
  minute: number;
  dateKey: string;
} {
  const ist = new Date(now.getTime() + 330 * 60 * 1000);
  const yyyy = ist.getUTCFullYear();
  const mm = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(ist.getUTCDate()).padStart(2, '0');
  return {
    hour: ist.getUTCHours(),
    minute: ist.getUTCMinutes(),
    dateKey: `${yyyy}-${mm}-${dd}`,
  };
}

export function startDailyBackupScheduler(): void {
  if (process.env.VITEST || dailySchedulerTimer) return;

  const runDaily = () => {
    createBackupSnapshot('daily').catch((err) => {
      console.error('[GYM OS Backup] Daily backup error:', err);
    });
  };

  // Run automatic daily backup at 23:50 (11:50 PM IST)
  dailySchedulerTimer = setInterval(() => {
    const { hour, minute, dateKey } = getCurrentIstHourMinute(new Date());
    if (hour === 23 && minute === 50 && lastBackupIstDateKey !== dateKey) {
      lastBackupIstDateKey = dateKey;
      runDaily();
    }
  }, 60 * 1000);
  dailySchedulerTimer.unref();
}
