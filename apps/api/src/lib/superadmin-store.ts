import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { blindIndexGymCode, decryptGymCode, encryptGymCode } from './gym-code-crypto';
import { prisma } from './prisma';

const SUPERADMIN_STATE_FILE = path.resolve(process.cwd(), '.dev-superadmin-state.json');

function isPersistEnabled(): boolean {
  return !process.env.VITEST && process.env.DEV_IN_MEMORY_DB === 'true';
}

function isDbMode(): boolean {
  return !process.env.VITEST && process.env.DEV_IN_MEMORY_DB !== 'true';
}

export interface SuperAdminRecord {
  id: string;
  email: string;
  passwordHash: string;
  mustChangePassword: boolean;
  totpEnabled: boolean;
  totpSecret: string | null;
  recoveryCodeHashes: string[];
  failedAttempts: number;
  lockedUntil: string | null;
  ipAllowlist: string[];
  lastLoginAt: string | null;
  createdAt: string;
}

export interface GymCodeEntry {
  gymId: string;
  encryptedCode: string;
  codeHmac: string;
  generatedAt: string;
  generatedByUserId: string;
}

export interface GymFeatureFlagRecord {
  gymId: string;
  planTemplate: 'Basic' | 'Pro' | 'Premium' | 'Custom';
  modules: Record<string, boolean>;
  limits: {
    maxMembers: number;
    maxStaff: number;
    maxStorageMb: number;
    maxEmailsPerDay: number;
  };
  expiresAt: string | null;
  updatedAt: string;
}

export interface MailLogRecord {
  id: string;
  gymId: string | null;
  gymName: string | null;
  recipient: string;
  subject: string;
  type: 'OTP' | 'RECEIPT' | 'REMINDER' | 'PASSWORD_RESET' | 'ALERT';
  status: 'QUEUED' | 'SENT' | 'DELIVERED' | 'BOUNCED' | 'FAILED';
  providerMessageId: string | null;
  errorReason: string | null;
  triggerSource: string;
  sentAt: string;
}

export interface SuperAdminAuditEntry {
  id: string;
  actorId: string;
  actorEmail: string;
  action: string;
  targetGymId: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  ip: string;
  createdAt: string;
}

export interface PlatformSettings {
  neonPlanLimitGb: number;
  cloudinaryPlanLimitGb: number;
  storageWarningPct: number;
  mailDailyQuota: number;
  mailRetentionDays: number;
  mailPurgeCycleDays: number;
  lastMailPurgeAt: string | null;
  backupDailyRetention: number;
  backupMonthlyRetention: number;
  sessionTimeoutMinutes: number;
  enforce2FA: boolean;
  maintenanceMode: boolean;
}

export const ALL_FEATURE_MODULES = [
  'dashboardMoney',
  'dashboardMembers',
  'members',
  'plans',
  'payments',
  'spend',
  'enquiries',
  'trainers',
  'staffAccess',
  'activityLog',
  'recycleBin',
  'reports',
  'exports',
  'whatsappReminders',
  'receiptsPdf',
  'backupDownload',
  'customSpendCategories',
  'advancedAnalytics',
  'biometric',
  'websiteBuilder',
  'wbTemplates',
  'wbThemeColors',
  'wbHeroEditor',
  'wbStickersShapes',
  'wbAboutEditor',
  'wbMachinesEditor',
  'wbGalleryEditor',
  'wbContactTimings',
  'wbSeoDomain',
  'wbPublish',
] as const;

export interface PlatformProblemRecord {
  id: string;
  severity: 'critical' | 'high' | 'medium';
  category: 'backend' | 'database' | 'deploy' | 'email' | 'storage' | 'owner' | 'security';
  gymId: string | null;
  gymName: string | null;
  title: string;
  details: string;
  copyMessage: string;
  status: 'open' | 'resolved';
  occurrenceCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
}

export interface ImageAuditRecord {
  id: string;
  gymId: string;
  gymName: string;
  gymCode: string | null;
  action: 'added' | 'deleted';
  target: 'member' | 'machine' | 'gallery' | 'logo';
  label: string;
  imageUrl: string;
  createdAt: string;
}

const state: {
  superAdmins: SuperAdminRecord[];
  gymCodes: GymCodeEntry[];
  featureFlags: GymFeatureFlagRecord[];
  mailLogs: MailLogRecord[];
  auditLogs: SuperAdminAuditEntry[];
  platformSettings: PlatformSettings;
  problems: PlatformProblemRecord[];
  imageEvents: ImageAuditRecord[];
} = {
  superAdmins: [],
  gymCodes: [],
  featureFlags: [],
  mailLogs: [],
  auditLogs: [],
  problems: [],
  imageEvents: [],
  platformSettings: {
    neonPlanLimitGb: 0.5,
    cloudinaryPlanLimitGb: 25,
    storageWarningPct: 80,
    mailDailyQuota: 300,
    mailRetentionDays: 10,
    mailPurgeCycleDays: 5,
    lastMailPurgeAt: null,
    backupDailyRetention: 30,
    backupMonthlyRetention: 12,
    sessionTimeoutMinutes: 60,
    enforce2FA: true,
    maintenanceMode: false,
  },
};

function persist(): void {
  if (!isPersistEnabled()) return;
  try {
    if (state.superAdmins.length === 0 && fs.existsSync(SUPERADMIN_STATE_FILE)) {
      const disk = JSON.parse(fs.readFileSync(SUPERADMIN_STATE_FILE, 'utf8'));
      if (Array.isArray(disk?.superAdmins) && disk.superAdmins.length > 0) {
        state.superAdmins = disk.superAdmins;
      }
    }
    fs.writeFileSync(SUPERADMIN_STATE_FILE, JSON.stringify(state), 'utf8');
  } catch {
    // ignore dev persistence error
  }
}

function hydrate(): void {
  if (!isPersistEnabled()) return;
  try {
    if (!fs.existsSync(SUPERADMIN_STATE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(SUPERADMIN_STATE_FILE, 'utf8'));
    if (Array.isArray(raw?.superAdmins)) state.superAdmins = raw.superAdmins;
    if (Array.isArray(raw?.gymCodes)) state.gymCodes = raw.gymCodes;
    if (Array.isArray(raw?.featureFlags)) state.featureFlags = raw.featureFlags;
    if (Array.isArray(raw?.mailLogs)) state.mailLogs = raw.mailLogs;
    if (Array.isArray(raw?.auditLogs)) state.auditLogs = raw.auditLogs;
    if (Array.isArray(raw?.problems)) state.problems = raw.problems;
    if (Array.isArray(raw?.imageEvents)) state.imageEvents = raw.imageEvents;
    if (raw?.platformSettings) state.platformSettings = { ...state.platformSettings, ...raw.platformSettings };
  } catch {
    // ignore
  }
}

hydrate();

export async function hydrateSuperadminFromDb(): Promise<void> {
  if (!isDbMode()) return;
  try {
    const [admins, codes, flags, audits, platformRow, eventsRow] = await Promise.all([
      prisma.superAdmin.findMany(),
      prisma.gymCodeRecord.findMany(),
      prisma.gymFeatureFlag.findMany(),
      prisma.superAdminAuditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 500 }),
      prisma.systemSettingsStore.findUnique({ where: { key: 'platform' } }),
      prisma.systemSettingsStore.findUnique({ where: { key: 'store:superadmin-events' } }),
    ]);
    if (platformRow?.valueJson && typeof platformRow.valueJson === 'object') {
      state.platformSettings = {
        ...state.platformSettings,
        ...(platformRow.valueJson as Partial<PlatformSettings>),
      };
    }
    if (eventsRow?.valueJson && typeof eventsRow.valueJson === 'object') {
      const ev = eventsRow.valueJson as { problems?: PlatformProblemRecord[]; imageEvents?: ImageAuditRecord[] };
      if (Array.isArray(ev.problems)) state.problems = ev.problems;
      if (Array.isArray(ev.imageEvents)) state.imageEvents = ev.imageEvents;
    }
    if (admins.length > 0) {
      state.superAdmins = admins.map((a) => ({
        id: a.id,
        email: a.email,
        passwordHash: a.passwordHash,
        mustChangePassword: a.mustChangePassword,
        totpEnabled: a.totpEnabled,
        totpSecret: a.totpSecret,
        recoveryCodeHashes: [],
        failedAttempts: a.failedAttempts,
        lockedUntil: a.lockedUntil ? a.lockedUntil.toISOString() : null,
        ipAllowlist: [],
        lastLoginAt: a.lastLoginAt ? a.lastLoginAt.toISOString() : null,
        createdAt: a.createdAt.toISOString(),
      }));
    }
    if (codes.length > 0) {
      state.gymCodes = codes.map((c) => ({
        gymId: c.gymId,
        encryptedCode: c.encryptedCode,
        codeHmac: c.codeHmac,
        generatedByUserId: 'system',
        generatedAt: c.generatedAt.toISOString(),
        revealedCount: 0,
        lastRevealedAt: null,
      }));
    }
    if (flags.length > 0) {
      state.featureFlags = flags.map((f) => ({
        gymId: f.gymId,
        planTemplate: (f.planTemplate as GymFeatureFlagRecord['planTemplate']) || 'Premium',
        modules: (f.modulesJson as Record<string, boolean>) || {},
        limits: (f.limitsJson as GymFeatureFlagRecord['limits']) || {
          maxMembers: 5000,
          maxStaff: 50,
          maxTrainers: 50,
          storageQuotaMb: 2048,
        },
        expiresAt: f.expiresAt ? f.expiresAt.toISOString() : null,
        updatedAt: f.updatedAt.toISOString(),
      }));
    }
    if (audits.length > 0) {
      state.auditLogs = audits.map((l) => ({
        id: l.id,
        actorId: l.actorId,
        actorEmail: l.actorEmail,
        action: l.action,
        targetGymId: l.targetGymId,
        before: (l.beforeJson as Record<string, unknown> | null) ?? null,
        after: (l.afterJson as Record<string, unknown> | null) ?? null,
        ip: l.ip,
        createdAt: l.createdAt.toISOString(),
      }));
    }
  } catch (err) {
    console.warn('[SuperAdminStore] DB hydration skipped/failed:', err instanceof Error ? err.message : err);
  }
}

export function findSuperAdminByEmail(email: string): SuperAdminRecord | undefined {
  if (state.superAdmins.length === 0) hydrate();
  return state.superAdmins.find((a) => a.email.toLowerCase() === email.toLowerCase());
}

export function findSuperAdminById(id: string): SuperAdminRecord | undefined {
  if (state.superAdmins.length === 0) hydrate();
  return state.superAdmins.find((a) => a.id === id);
}

export function countSuperAdmins(): number {
  if (state.superAdmins.length === 0) hydrate();
  return state.superAdmins.length;
}

export function createSuperAdminRecord(input: {
  email: string;
  passwordHash: string;
  mustChangePassword?: boolean;
}): SuperAdminRecord {
  const rec: SuperAdminRecord = {
    id: `sa_${crypto.randomBytes(6).toString('hex')}`,
    email: input.email.toLowerCase(),
    passwordHash: input.passwordHash,
    mustChangePassword: input.mustChangePassword ?? true,
    totpEnabled: false,
    totpSecret: null,
    recoveryCodeHashes: [],
    failedAttempts: 0,
    lockedUntil: null,
    ipAllowlist: [],
    lastLoginAt: null,
    createdAt: new Date().toISOString(),
  };
  state.superAdmins.push(rec);
  persist();
  if (isDbMode()) {
    void prisma.superAdmin
      .create({
        data: {
          id: rec.id,
          email: rec.email,
          passwordHash: rec.passwordHash,
          mustChangePassword: rec.mustChangePassword,
          totpEnabled: rec.totpEnabled,
          totpSecret: rec.totpSecret,
          failedAttempts: rec.failedAttempts,
        },
      })
      .catch(() => {});
  }
  return rec;
}

export async function createSuperAdminRecordDb(input: {
  email: string;
  passwordHash: string;
  mustChangePassword?: boolean;
}): Promise<SuperAdminRecord> {
  const rec = createSuperAdminRecord(input);
  if (isDbMode()) {
    await prisma.superAdmin.upsert({
      where: { email: rec.email },
      update: {
        passwordHash: rec.passwordHash,
        mustChangePassword: rec.mustChangePassword,
      },
      create: {
        id: rec.id,
        email: rec.email,
        passwordHash: rec.passwordHash,
        mustChangePassword: rec.mustChangePassword,
        totpEnabled: rec.totpEnabled,
        totpSecret: rec.totpSecret,
        failedAttempts: rec.failedAttempts,
      },
    });
  }
  return rec;
}

export function updateSuperAdminRecord(id: string, patch: Partial<SuperAdminRecord>): SuperAdminRecord | null {
  const idx = state.superAdmins.findIndex((a) => a.id === id);
  if (idx === -1) return null;
  state.superAdmins[idx] = { ...state.superAdmins[idx], ...patch };
  persist();
  if (isDbMode()) {
    const cur = state.superAdmins[idx];
    void prisma.superAdmin
      .update({
        where: { id: cur.id },
        data: {
          passwordHash: cur.passwordHash,
          mustChangePassword: cur.mustChangePassword,
          totpEnabled: cur.totpEnabled,
          totpSecret: cur.totpSecret,
          failedAttempts: cur.failedAttempts,
          lockedUntil: cur.lockedUntil ? new Date(cur.lockedUntil) : null,
          lastLoginAt: cur.lastLoginAt ? new Date(cur.lastLoginAt) : null,
        },
      })
      .catch(() => {});
  }
  return state.superAdmins[idx];
}

export function recordSuperAdminAudit(input: Omit<SuperAdminAuditEntry, 'id' | 'createdAt'>): SuperAdminAuditEntry {
  const entry: SuperAdminAuditEntry = {
    id: `sa_aud_${crypto.randomBytes(6).toString('hex')}`,
    ...input,
    createdAt: new Date().toISOString(),
  };
  state.auditLogs.unshift(entry);
  if (state.auditLogs.length > 2000) state.auditLogs.length = 2000;
  persist();
  if (isDbMode()) {
    void prisma.superAdminAuditLog
      .create({
        data: {
          id: entry.id,
          actorId: entry.actorId,
          actorEmail: entry.actorEmail,
          action: entry.action,
          targetGymId: entry.targetGymId,
          beforeJson: (entry.before ?? undefined) as object | undefined,
          afterJson: (entry.after ?? undefined) as object | undefined,
          ip: entry.ip,
        },
      })
      .catch(() => {});
  }
  return entry;
}

export function listSuperAdminAuditLogs() {
  return state.auditLogs;
}

export function getOrCreateGymCodeEntry(gymId: string, existingPlain?: string | null, actorUserId = 'system'): GymCodeEntry {
  const existing = state.gymCodes.find((g) => g.gymId === gymId);
  if (existing) {
    if (existingPlain && /^\d{6}$/.test(existingPlain)) {
      const currentPlain = (() => {
        try { return decryptGymCode(existing.encryptedCode); } catch { return null; }
      })();
      if (currentPlain === existingPlain) return existing;
      existing.encryptedCode = encryptGymCode(existingPlain);
      existing.codeHmac = blindIndexGymCode(existingPlain);
      persist();
      if (isDbMode()) {
        void prisma.gymCodeRecord
          .upsert({
            where: { gymId },
            create: { gymId, encryptedCode: existing.encryptedCode, codeHmac: existing.codeHmac },
            update: { encryptedCode: existing.encryptedCode, codeHmac: existing.codeHmac },
          })
          .catch(() => {});
      }
    }
    return existing;
  }

  let code = existingPlain && /^\d{6}$/.test(existingPlain) ? existingPlain : String(crypto.randomInt(100000, 1000000));
  let hmac = blindIndexGymCode(code);
  if (!(existingPlain && /^\d{6}$/.test(existingPlain))) {
    while (state.gymCodes.some((g) => g.codeHmac === hmac)) {
      code = String(crypto.randomInt(100000, 1000000));
      hmac = blindIndexGymCode(code);
    }
  }
  const entry: GymCodeEntry = {
    gymId,
    encryptedCode: encryptGymCode(code),
    codeHmac: hmac,
    generatedAt: new Date().toISOString(),
    generatedByUserId: actorUserId,
  };
  state.gymCodes.push(entry);
  persist();
  if (isDbMode()) {
    void prisma.gymCodeRecord
      .upsert({
        where: { gymId },
        create: { gymId, encryptedCode: entry.encryptedCode, codeHmac: entry.codeHmac },
        update: { encryptedCode: entry.encryptedCode, codeHmac: entry.codeHmac },
      })
      .catch(() => {});
  }
  return entry;
}

export function revealGymCodeForSuperAdmin(gymId: string): string | null {
  const entry = state.gymCodes.find((g) => g.gymId === gymId);
  if (!entry) return null;
  return decryptGymCode(entry.encryptedCode);
}

export function findGymIdByPlainCode(plainCode: string): string | null {
  if (!/^\d{6}$/.test(plainCode.trim())) return null;
  const hmac = blindIndexGymCode(plainCode.trim());
  return state.gymCodes.find((g) => g.codeHmac === hmac)?.gymId ?? null;
}

export function buildFeatureTemplate(template: 'Basic' | 'Pro' | 'Premium'): GymFeatureFlagRecord['modules'] {
  const out: Record<string, boolean> = {};
  for (const mod of ALL_FEATURE_MODULES) {
    if (template === 'Basic') {
      out[mod] = ['dashboardMoney', 'dashboardMembers', 'members', 'plans', 'payments'].includes(mod);
    } else if (template === 'Pro') {
      out[mod] = !['advancedAnalytics', 'customSpendCategories'].includes(mod);
    } else {
      out[mod] = true;
    }
  }
  return out;
}

export function getGymFeatureFlags(gymId: string): GymFeatureFlagRecord {
  const existing = state.featureFlags.find((f) => f.gymId === gymId);
  if (existing) return existing;
  const created: GymFeatureFlagRecord = {
    gymId,
    planTemplate: 'Premium',
    modules: buildFeatureTemplate('Premium'),
    limits: { maxMembers: 1500, maxStaff: 25, maxStorageMb: 2048, maxEmailsPerDay: 100 },
    expiresAt: null,
    updatedAt: new Date().toISOString(),
  };
  state.featureFlags.push(created);
  persist();
  return created;
}

export function updateGymFeatureFlags(
  gymId: string,
  patch: Partial<Omit<GymFeatureFlagRecord, 'gymId' | 'updatedAt'>>
): GymFeatureFlagRecord {
  const current = getGymFeatureFlags(gymId);
  const updated: GymFeatureFlagRecord = {
    ...current,
    ...patch,
    modules: patch.modules ? { ...current.modules, ...patch.modules } : current.modules,
    limits: patch.limits ? { ...current.limits, ...patch.limits } : current.limits,
    updatedAt: new Date().toISOString(),
  };
  const idx = state.featureFlags.findIndex((f) => f.gymId === gymId);
  if (idx >= 0) state.featureFlags[idx] = updated;
  else state.featureFlags.push(updated);
  persist();
  if (isDbMode()) {
    void prisma.gymFeatureFlag
      .upsert({
        where: { gymId },
        create: {
          gymId,
          planTemplate: updated.planTemplate,
          modulesJson: updated.modules as any,
          limitsJson: updated.limits as any,
          expiresAt: updated.expiresAt ? new Date(updated.expiresAt) : null,
        },
        update: {
          planTemplate: updated.planTemplate,
          modulesJson: updated.modules as any,
          limitsJson: updated.limits as any,
          expiresAt: updated.expiresAt ? new Date(updated.expiresAt) : null,
        },
      })
      .catch((err) => {
        console.warn('[SuperAdminStore] Failed to persist feature flags:', err instanceof Error ? err.message : err);
      });
  }
  return updated;
}

export function recordMailLog(input: Omit<MailLogRecord, 'id' | 'sentAt'>): MailLogRecord {
  const rec: MailLogRecord = {
    id: `mail_${crypto.randomBytes(6).toString('hex')}`,
    ...input,
    sentAt: new Date().toISOString(),
  };
  state.mailLogs.unshift(rec);
  persist();
  if (isDbMode()) {
    void prisma.mailLog
      .create({
        data: {
          id: rec.id,
          gymId: rec.gymId,
          recipient: rec.recipient,
          subject: rec.subject,
          type: rec.type,
          status: rec.status,
          providerMessageId: rec.providerMessageId,
          errorReason: rec.errorReason,
          sentAt: new Date(rec.sentAt),
        },
      })
      .catch(() => {});
  }
  return rec;
}

export function listMailLogs(): MailLogRecord[] {
  return state.mailLogs;
}

export function purgeExpiredMailLogs(retentionDays?: number): { deletedCount: number; retentionDays: number } {
  const days = retentionDays ?? state.platformSettings.mailRetentionDays;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const before = state.mailLogs.length;
  state.mailLogs = state.mailLogs.filter((m) => new Date(m.sentAt).getTime() >= cutoff);
  const deletedCount = before - state.mailLogs.length;
  state.platformSettings.lastMailPurgeAt = new Date().toISOString();
  persist();
  return { deletedCount, retentionDays: days };
}

export function getPlatformSettings(): PlatformSettings {
  return state.platformSettings;
}

export function updatePlatformSettings(patch: Partial<PlatformSettings>): PlatformSettings {
  state.platformSettings = { ...state.platformSettings, ...patch };
  persist();
  if (isDbMode()) {
    void prisma.systemSettingsStore
      .upsert({
        where: { key: 'platform' },
        create: { key: 'platform', valueJson: state.platformSettings as any },
        update: { valueJson: state.platformSettings as any },
      })
      .catch((err) => {
        console.warn('[SuperAdminStore] Failed to persist platform settings:', err instanceof Error ? err.message : err);
      });
  }
  return state.platformSettings;
}

function persistSuperadminEventsToDb(): void {
  if (!isDbMode()) return;
  void prisma.systemSettingsStore
    .upsert({
      where: { key: 'store:superadmin-events' },
      create: {
        key: 'store:superadmin-events',
        valueJson: { problems: state.problems.slice(0, 200), imageEvents: state.imageEvents.slice(0, 500) } as any,
      },
      update: {
        valueJson: { problems: state.problems.slice(0, 200), imageEvents: state.imageEvents.slice(0, 500) } as any,
      },
    })
    .catch(() => {});
}

export function purgeGymFromSuperadminStore(gymId: string): void {
  state.gymCodes = state.gymCodes.filter((g) => g.gymId !== gymId);
  state.featureFlags = state.featureFlags.filter((f) => f.gymId !== gymId);
  state.mailLogs = state.mailLogs.filter((m) => m.gymId !== gymId);
  state.imageEvents = state.imageEvents.filter((e) => e.gymId !== gymId);
  persist();
  persistSuperadminEventsToDb();
}

export function recordProblem(input: {
  severity: PlatformProblemRecord['severity'];
  category: PlatformProblemRecord['category'];
  gymId?: string | null;
  gymName?: string | null;
  title: string;
  details: string;
  copyMessage?: string;
}): PlatformProblemRecord {
  const now = new Date().toISOString();
  const gymId = input.gymId ?? null;
  const existing = state.problems.find(
    (p) => p.status === 'open' && p.category === input.category && p.title === input.title && p.gymId === gymId
  );
  if (existing) {
    existing.occurrenceCount += 1;
    existing.lastSeenAt = now;
    existing.details = input.details || existing.details;
    if (input.copyMessage) existing.copyMessage = input.copyMessage;
    persist();
    return existing;
  }
  const gymLabel = input.gymName || (gymId ? `Gym (${gymId})` : 'Platform / Server');
  const defaultCopy =
    input.copyMessage ||
    `[${input.severity.toUpperCase()} · ${input.category.toUpperCase()}] ${input.title}\nScope: ${gymLabel}\nDetails: ${input.details}\nTime: ${now}`;
  const rec: PlatformProblemRecord = {
    id: `prob_${crypto.randomBytes(6).toString('hex')}`,
    severity: input.severity,
    category: input.category,
    gymId,
    gymName: input.gymName ?? null,
    title: input.title,
    details: input.details,
    copyMessage: defaultCopy,
    status: 'open',
    occurrenceCount: 1,
    firstSeenAt: now,
    lastSeenAt: now,
    resolvedAt: null,
    resolvedBy: null,
  };
  state.problems.unshift(rec);
  if (state.problems.length > 500) state.problems.length = 500;
  persist();
  return rec;
}

export function listProblems(status: 'open' | 'resolved' | 'all' = 'all'): PlatformProblemRecord[] {
  // Check live deploy/config health (never auto-closes runtime errors; only flags active missing prod configs)
  if (process.env.NODE_ENV === 'production') {
    if (process.env.DEV_IN_MEMORY_DB === 'true') {
      recordProblem({
        severity: 'critical',
        category: 'deploy',
        title: 'DEV_IN_MEMORY_DB is enabled in production',
        details: 'Data will not persist across restarts. Set DEV_IN_MEMORY_DB=false and configure DATABASE_URL.',
      });
    }
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      recordProblem({
        severity: 'high',
        category: 'storage',
        title: 'Cloudinary credentials missing in production',
        details: 'Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET to prevent base64 storage.',
      });
    }
    if (!process.env.BREVO_API_KEY) {
      recordProblem({
        severity: 'high',
        category: 'email',
        title: 'BREVO_API_KEY missing in production',
        details: 'Daily digest reports and OTP verification emails cannot be sent via Brevo without BREVO_API_KEY.',
      });
    }
  }
  const items = status === 'all' ? state.problems : state.problems.filter((p) => p.status === status);
  return [...items].sort((a, b) => new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime());
}

export function resolveProblem(id: string, actorEmail: string): PlatformProblemRecord | null {
  const item = state.problems.find((p) => p.id === id);
  if (!item) return null;
  item.status = 'resolved';
  item.resolvedAt = new Date().toISOString();
  item.resolvedBy = actorEmail;
  persist();
  return item;
}

export function reopenProblem(id: string): PlatformProblemRecord | null {
  const item = state.problems.find((p) => p.id === id);
  if (!item) return null;
  item.status = 'open';
  item.resolvedAt = null;
  item.resolvedBy = null;
  persist();
  return item;
}

export function recordImageEvent(input: Omit<ImageAuditRecord, 'id' | 'createdAt'>): ImageAuditRecord {
  const rec: ImageAuditRecord = {
    id: `img_${crypto.randomBytes(6).toString('hex')}`,
    ...input,
    createdAt: new Date().toISOString(),
  };
  state.imageEvents.unshift(rec);
  if (state.imageEvents.length > 2000) state.imageEvents.length = 2000;
  persist();
  return rec;
}

export function listImageEvents(filter?: { gymId?: string; from?: string; to?: string }): ImageAuditRecord[] {
  const fromMs = filter?.from ? new Date(`${filter.from}T00:00:00.000+05:30`).getTime() : null;
  const toMs = filter?.to ? new Date(`${filter.to}T23:59:59.999+05:30`).getTime() : null;
  return state.imageEvents.filter((ev) => {
    if (filter?.gymId && ev.gymId !== filter.gymId) return false;
    const ms = new Date(ev.createdAt).getTime();
    if (fromMs !== null && Number.isFinite(fromMs) && ms < fromMs) return false;
    if (toMs !== null && Number.isFinite(toMs) && ms > toMs) return false;
    return true;
  });
}
