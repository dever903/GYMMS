import crypto from 'node:crypto';
import { prisma } from './prisma';

export const ADMIN_CONTACT_PHONE = '6398743132';
export const FREE_TRIAL_DAYS = 10;
export const MAX_SITES_PER_GYM_CODE = 3; // 1 live + up to 2 in Recycle Bin

function isDbMode(): boolean {
  return !process.env.VITEST && process.env.DEV_IN_MEMORY_DB !== 'true';
}

export interface GymAccessRecord {
  gymId: string;
  accessStatus: 'TRIAL' | 'ACTIVE_PLAN' | 'LOCKED';
  trialStartedAt: string;
  trialEndsAt: string;
  planName: string | null;
  planStartsAt: string | null;
  planEndsAt: string | null;
  unlockFrom: string | null;
  unlockUntil: string | null;
  isManuallyLocked: boolean;
  lockReason: string | null;
  maintenanceEnabled: boolean;
  maintenanceTarget: 'WEBSITE' | 'ADMIN' | 'BOTH';
  maintenanceFrom: string | null;
  maintenanceUntil: string | null;
  maintenanceMessage: string | null;
  updatedAt: string;
}

export interface GymAccessEvaluation {
  locked: boolean;
  reason: 'TRIAL_EXPIRED' | 'PLAN_EXPIRED' | 'MANUALLY_LOCKED' | null;
  message: string | null;
  daysRemaining: number;
  status: 'TRIAL' | 'ACTIVE_PLAN' | 'LOCKED' | 'EXPIRED';
  record: GymAccessRecord;
}

export interface WebsiteArchiveRecord {
  id: string;
  gymId: string;
  gymCode: string;
  templateId: string;
  snapshotJson: Record<string, unknown>;
  archivedAt: string;
}

const accessMap = new Map<string, GymAccessRecord>();
const archiveList: WebsiteArchiveRecord[] = [];

function toIso(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  return d instanceof Date ? d.toISOString() : new Date(d).toISOString();
}

function buildDefaultAccess(gymId: string, gymCreatedAt?: Date): GymAccessRecord {
  const start = gymCreatedAt ? new Date(gymCreatedAt) : new Date();
  const trialEnd = new Date(start.getTime() + FREE_TRIAL_DAYS * 24 * 60 * 60 * 1000);
  return {
    gymId,
    accessStatus: 'TRIAL',
    trialStartedAt: start.toISOString(),
    trialEndsAt: trialEnd.toISOString(),
    planName: '10-Day Free Trial',
    planStartsAt: null,
    planEndsAt: null,
    unlockFrom: null,
    unlockUntil: null,
    isManuallyLocked: false,
    lockReason: null,
    maintenanceEnabled: false,
    maintenanceTarget: 'WEBSITE',
    maintenanceFrom: null,
    maintenanceUntil: null,
    maintenanceMessage: null,
    updatedAt: new Date().toISOString(),
  };
}

function persistAccessToDb(rec: GymAccessRecord): void {
  if (!isDbMode()) return;
  void prisma.gymAccessControl
    .upsert({
      where: { gymId: rec.gymId },
      create: {
        gymId: rec.gymId,
        accessStatus: rec.accessStatus,
        trialStartedAt: new Date(rec.trialStartedAt),
        trialEndsAt: new Date(rec.trialEndsAt),
        planName: rec.planName,
        planStartsAt: rec.planStartsAt ? new Date(rec.planStartsAt) : null,
        planEndsAt: rec.planEndsAt ? new Date(rec.planEndsAt) : null,
        unlockFrom: rec.unlockFrom ? new Date(rec.unlockFrom) : null,
        unlockUntil: rec.unlockUntil ? new Date(rec.unlockUntil) : null,
        isManuallyLocked: rec.isManuallyLocked,
        lockReason: rec.lockReason,
        maintenanceEnabled: rec.maintenanceEnabled,
        maintenanceTarget: rec.maintenanceTarget,
        maintenanceFrom: rec.maintenanceFrom ? new Date(rec.maintenanceFrom) : null,
        maintenanceUntil: rec.maintenanceUntil ? new Date(rec.maintenanceUntil) : null,
        maintenanceMessage: rec.maintenanceMessage,
      },
      update: {
        accessStatus: rec.accessStatus,
        trialStartedAt: new Date(rec.trialStartedAt),
        trialEndsAt: new Date(rec.trialEndsAt),
        planName: rec.planName,
        planStartsAt: rec.planStartsAt ? new Date(rec.planStartsAt) : null,
        planEndsAt: rec.planEndsAt ? new Date(rec.planEndsAt) : null,
        unlockFrom: rec.unlockFrom ? new Date(rec.unlockFrom) : null,
        unlockUntil: rec.unlockUntil ? new Date(rec.unlockUntil) : null,
        isManuallyLocked: rec.isManuallyLocked,
        lockReason: rec.lockReason,
        maintenanceEnabled: rec.maintenanceEnabled,
        maintenanceTarget: rec.maintenanceTarget,
        maintenanceFrom: rec.maintenanceFrom ? new Date(rec.maintenanceFrom) : null,
        maintenanceUntil: rec.maintenanceUntil ? new Date(rec.maintenanceUntil) : null,
        maintenanceMessage: rec.maintenanceMessage,
      },
    })
    .catch((err) => {
      console.warn('[GymAccessStore] DB upsert failed:', err instanceof Error ? err.message : err);
    });
}

export async function hydrateGymAccessFromDb(): Promise<void> {
  if (!isDbMode()) return;
  try {
    const [controls, archives] = await Promise.all([
      prisma.gymAccessControl.findMany(),
      prisma.websiteArchive.findMany({ orderBy: { archivedAt: 'desc' } }),
    ]);
    for (const c of controls) {
      accessMap.set(c.gymId, {
        gymId: c.gymId,
        accessStatus: (c.accessStatus as GymAccessRecord['accessStatus']) || 'TRIAL',
        trialStartedAt: c.trialStartedAt.toISOString(),
        trialEndsAt: c.trialEndsAt.toISOString(),
        planName: c.planName ?? null,
        planStartsAt: toIso(c.planStartsAt),
        planEndsAt: toIso(c.planEndsAt),
        unlockFrom: toIso(c.unlockFrom),
        unlockUntil: toIso(c.unlockUntil),
        isManuallyLocked: c.isManuallyLocked,
        lockReason: c.lockReason ?? null,
        maintenanceEnabled: c.maintenanceEnabled,
        maintenanceTarget: (c.maintenanceTarget as 'WEBSITE' | 'ADMIN' | 'BOTH') || 'WEBSITE',
        maintenanceFrom: toIso(c.maintenanceFrom),
        maintenanceUntil: toIso(c.maintenanceUntil),
        maintenanceMessage: c.maintenanceMessage ?? null,
        updatedAt: c.updatedAt.toISOString(),
      });
    }
    archiveList.length = 0;
    for (const a of archives) {
      archiveList.push({
        id: a.id,
        gymId: a.gymId,
        gymCode: a.gymCode,
        templateId: a.templateId,
        snapshotJson: (a.snapshotJson as Record<string, unknown>) || {},
        archivedAt: a.archivedAt.toISOString(),
      });
    }
  } catch (err) {
    console.warn('[GymAccessStore] DB hydration skipped/failed:', err instanceof Error ? err.message : err);
  }
}

export function getOrCreateGymAccess(gymId: string, gymCreatedAt?: Date): GymAccessRecord {
  let rec = accessMap.get(gymId);
  if (!rec) {
    rec = buildDefaultAccess(gymId, gymCreatedAt);
    accessMap.set(gymId, rec);
    persistAccessToDb(rec);
  }
  return rec;
}

export function updateGymAccess(
  gymId: string,
  patch: Partial<Omit<GymAccessRecord, 'gymId' | 'updatedAt'>>,
  gymCreatedAt?: Date
): GymAccessRecord {
  const current = getOrCreateGymAccess(gymId, gymCreatedAt);
  const next: GymAccessRecord = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  accessMap.set(gymId, next);
  persistAccessToDb(next);
  return next;
}

export function evaluateGymAccess(gymId: string, gymCreatedAt?: Date): GymAccessEvaluation {
  const rec = getOrCreateGymAccess(gymId, gymCreatedAt);
  const now = Date.now();

  if (rec.isManuallyLocked || rec.accessStatus === 'LOCKED') {
    return {
      locked: true,
      reason: 'MANUALLY_LOCKED',
      message:
        rec.lockReason?.trim() ||
        `Your gym dashboard is locked by Admin. Contact ${ADMIN_CONTACT_PHONE} to unlock.`,
      daysRemaining: 0,
      status: 'LOCKED',
      record: rec,
    };
  }

  // Custom unlock window overrides expiry when active
  if (rec.unlockFrom || rec.unlockUntil) {
    const fromMs = rec.unlockFrom ? new Date(rec.unlockFrom).getTime() : 0;
    const untilMs = rec.unlockUntil ? new Date(rec.unlockUntil).getTime() : Number.POSITIVE_INFINITY;
    if (Number.isNaN(fromMs) || Number.isNaN(untilMs)) {
      return {
        locked: true,
        reason: rec.accessStatus === 'ACTIVE_PLAN' ? 'PLAN_EXPIRED' : 'TRIAL_EXPIRED',
        message: `Your gym access window is invalid. Contact Admin at ${ADMIN_CONTACT_PHONE}.`,
        daysRemaining: 0,
        status: 'EXPIRED',
        record: rec,
      };
    }
    if (now >= fromMs && now <= untilMs) {
      const daysRemaining = Number.isFinite(untilMs)
        ? Math.max(0, Math.ceil((untilMs - now) / (24 * 60 * 60 * 1000)))
        : 30;
      return {
        locked: false,
        reason: null,
        message: null,
        daysRemaining,
        status: rec.accessStatus === 'ACTIVE_PLAN' ? 'ACTIVE_PLAN' : 'TRIAL',
        record: rec,
      };
    }
    if (now > untilMs) {
      return {
        locked: true,
        reason: rec.accessStatus === 'ACTIVE_PLAN' ? 'PLAN_EXPIRED' : 'TRIAL_EXPIRED',
        message:
          rec.accessStatus === 'ACTIVE_PLAN'
            ? `Your gym plan has expired. Contact Admin at ${ADMIN_CONTACT_PHONE} to renew.`
            : `Your 10-day Free Trial has expired. Contact Admin at ${ADMIN_CONTACT_PHONE} to activate your plan.`,
        daysRemaining: 0,
        status: 'EXPIRED',
        record: rec,
      };
    }
  }

  if (rec.accessStatus === 'ACTIVE_PLAN' && rec.planEndsAt) {
    const startMs = rec.planStartsAt ? new Date(rec.planStartsAt).getTime() : 0;
    const endMs = new Date(rec.planEndsAt).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || now < startMs || now > endMs) {
      return {
        locked: true,
        reason: 'PLAN_EXPIRED',
        message: `Your gym plan has expired. Contact Admin at ${ADMIN_CONTACT_PHONE} to renew.`,
        daysRemaining: 0,
        status: 'EXPIRED',
        record: rec,
      };
    }
    return {
      locked: false,
      reason: null,
      message: null,
      daysRemaining: Math.max(0, Math.ceil((endMs - now) / (24 * 60 * 60 * 1000))),
      status: 'ACTIVE_PLAN',
      record: rec,
    };
  }

  // Default 10-day Free Trial
  const trialEndMs = new Date(rec.trialEndsAt).getTime();
  if (Number.isNaN(trialEndMs) || now > trialEndMs) {
    return {
      locked: true,
      reason: 'TRIAL_EXPIRED',
      message: `Your 10-day Free Trial has expired. Contact Admin at ${ADMIN_CONTACT_PHONE} to activate your plan.`,
      daysRemaining: 0,
      status: 'EXPIRED',
      record: rec,
    };
  }

  return {
    locked: false,
    reason: null,
    message: null,
    daysRemaining: Math.max(0, Math.ceil((trialEndMs - now) / (24 * 60 * 60 * 1000))),
    status: 'TRIAL',
    record: rec,
  };
}

export function evaluateMaintenanceMode(gymId: string): {
  inMaintenance: boolean;
  target: 'WEBSITE' | 'ADMIN' | 'BOTH';
  from: string | null;
  until: string | null;
  message: string | null;
} {
  const rec = accessMap.get(gymId);
  if (!rec || !rec.maintenanceEnabled) {
    return { inMaintenance: false, target: 'WEBSITE', from: null, until: null, message: null };
  }
  const now = Date.now();
  const fromMs = rec.maintenanceFrom ? new Date(rec.maintenanceFrom).getTime() : 0;
  const untilMs = rec.maintenanceUntil ? new Date(rec.maintenanceUntil).getTime() : Number.POSITIVE_INFINITY;
  const inWindow = now >= fromMs && now <= untilMs;
  return {
    inMaintenance: inWindow,
    target: rec.maintenanceTarget || 'WEBSITE',
    from: rec.maintenanceFrom,
    until: rec.maintenanceUntil,
    message: rec.maintenanceMessage,
  };
}

export function listWebsiteArchives(gymCode?: string): WebsiteArchiveRecord[] {
  return gymCode
    ? archiveList.filter((a) => a.gymCode === gymCode)
    : [...archiveList];
}

export function countArchivedWebsitesForCode(gymCode: string): number {
  return archiveList.filter((a) => a.gymCode === gymCode).length;
}

export function archiveWebsiteSnapshot(input: {
  gymId: string;
  gymCode: string;
  templateId: string;
  snapshotJson: Record<string, unknown>;
}): WebsiteArchiveRecord {
  const rec: WebsiteArchiveRecord = {
    id: `warch_${crypto.randomBytes(6).toString('hex')}`,
    gymId: input.gymId,
    gymCode: input.gymCode,
    templateId: input.templateId,
    snapshotJson: input.snapshotJson,
    archivedAt: new Date().toISOString(),
  };
  archiveList.unshift(rec);
  if (isDbMode()) {
    void prisma.websiteArchive
      .create({
        data: {
          id: rec.id,
          gymId: rec.gymId,
          gymCode: rec.gymCode,
          templateId: rec.templateId,
          snapshotJson: rec.snapshotJson as any,
          archivedAt: new Date(rec.archivedAt),
        },
      })
      .catch(() => {});
  }
  return rec;
}

export function deleteWebsiteArchive(id: string): boolean {
  const idx = archiveList.findIndex((a) => a.id === id);
  if (idx === -1) return false;
  archiveList.splice(idx, 1);
  if (isDbMode()) {
    void prisma.websiteArchive.deleteMany({ where: { id } }).catch(() => {});
  }
  return true;
}

export function purgeGymAccessData(gymId: string): void {
  accessMap.delete(gymId);
  for (let i = archiveList.length - 1; i >= 0; i--) {
    if (archiveList[i].gymId === gymId) archiveList.splice(i, 1);
  }
  if (isDbMode()) {
    void prisma.gymAccessControl.deleteMany({ where: { gymId } }).catch(() => {});
    void prisma.websiteArchive.deleteMany({ where: { gymId } }).catch(() => {});
  }
}
