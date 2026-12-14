import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { blindIndexGymCode, decryptGymCode, encryptGymCode } from './gym-code-crypto';

const SUPERADMIN_STATE_FILE = path.resolve(process.cwd(), '.dev-superadmin-state.json');

function isPersistEnabled(): boolean {
  return !process.env.VITEST && process.env.DEV_IN_MEMORY_DB === 'true';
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

const state: {
  superAdmins: SuperAdminRecord[];
  gymCodes: GymCodeEntry[];
  featureFlags: GymFeatureFlagRecord[];
  mailLogs: MailLogRecord[];
  auditLogs: SuperAdminAuditEntry[];
  platformSettings: PlatformSettings;
} = {
  superAdmins: [],
  gymCodes: [],
  featureFlags: [],
  mailLogs: [],
  auditLogs: [],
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
    if (raw?.platformSettings) state.platformSettings = { ...state.platformSettings, ...raw.platformSettings };
  } catch {
    // ignore
  }
}

hydrate();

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
  return rec;
}

export function updateSuperAdminRecord(id: string, patch: Partial<SuperAdminRecord>): SuperAdminRecord | null {
  const idx = state.superAdmins.findIndex((a) => a.id === id);
  if (idx === -1) return null;
  state.superAdmins[idx] = { ...state.superAdmins[idx], ...patch };
  persist();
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
  return entry;
}

export function listSuperAdminAuditLogs() {
  return state.auditLogs;
}

export function getOrCreateGymCodeEntry(gymId: string, existingPlain?: string | null, actorUserId = 'system'): GymCodeEntry {
  const existing = state.gymCodes.find((g) => g.gymId === gymId);
  if (existing) return existing;

  let code = existingPlain && /^\d{6}$/.test(existingPlain) ? existingPlain : String(crypto.randomInt(100000, 1000000));
  let hmac = blindIndexGymCode(code);
  while (state.gymCodes.some((g) => g.codeHmac === hmac)) {
    code = String(crypto.randomInt(100000, 1000000));
    hmac = blindIndexGymCode(code);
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
  return state.platformSettings;
}

export function purgeGymFromSuperadminStore(gymId: string): void {
  state.gymCodes = state.gymCodes.filter((g) => g.gymId !== gymId);
  state.featureFlags = state.featureFlags.filter((f) => f.gymId !== gymId);
  state.mailLogs = state.mailLogs.filter((m) => m.gymId !== gymId);
  persist();
}
