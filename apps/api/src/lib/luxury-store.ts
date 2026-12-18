import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { addIstDays, getIstDayBounds } from '../utils/ist-date';
import { createExpense, getGymSettings, updateGymSettings } from './dashboard-store';
import { prisma } from './prisma';

const DEV_STATE_FILE = path.resolve(process.cwd(), '.dev-state.json');

function isDevPersistEnabled(): boolean {
  return (
    !process.env.VITEST &&
    process.env.NODE_ENV === 'development' &&
    process.env.DEV_IN_MEMORY_DB === 'true'
  );
}

function isDbMode(): boolean {
  return !process.env.VITEST && process.env.DEV_IN_MEMORY_DB !== 'true';
}

let dbLuxuryPersistTimer: NodeJS.Timeout | null = null;

function buildLuxuryPayload() {
  return {
    securityCodes: Array.from(securityCodeMap.entries()).map(([k, v]) => {
      const { plainCode: _omit, ...rest } = v;
      return [
        k,
        {
          ...rest,
          trustedDevices: Array.from(v.trustedDevices),
        },
      ];
    }),
    extendedSettings: Array.from(extendedSettingsMap.entries()),
    staffRecords: staffRecords.map((s) => ({
      ...s,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    })),
    spendCategories,
    spendEntries,
    activityLogs: activityLogs.slice(0, 500),
    recycleBin,
    memberOverrides: Array.from(memberOverrideMap.entries()),
  };
}

function applyLuxuryPayload(raw: any): void {
  if (!raw || typeof raw !== 'object') return;
  if (Array.isArray(raw?.securityCodes)) {
    for (const [k, v] of raw.securityCodes) {
      securityCodeMap.set(k, {
        ...v,
        generatedAt: v.generatedAt ? new Date(v.generatedAt) : null,
        trustedDevices: new Set(Array.isArray(v.trustedDevices) ? v.trustedDevices : []),
      });
    }
  }
  if (Array.isArray(raw?.extendedSettings)) {
    for (const [k, v] of raw.extendedSettings) {
      extendedSettingsMap.set(k, {
        ...v,
        updatedAt: v.updatedAt ? new Date(v.updatedAt) : new Date(),
      });
    }
  }
  if (Array.isArray(raw?.staffRecords)) {
    for (const s of raw.staffRecords) {
      const hydrated: StaffAccessRecord = {
        ...s,
        createdAt: s.createdAt ? new Date(s.createdAt) : new Date(),
        updatedAt: s.updatedAt ? new Date(s.updatedAt) : new Date(),
      };
      const idx = staffRecords.findIndex((existing) => existing.id === hydrated.id || existing.userId === hydrated.userId);
      if (idx >= 0) {
        staffRecords[idx] = hydrated;
      } else {
        staffRecords.push(hydrated);
      }
    }
  }
  if (Array.isArray(raw?.spendCategories)) {
    spendCategories.length = 0;
    for (const c of raw.spendCategories) {
      spendCategories.push({ ...c, createdAt: c.createdAt ? new Date(c.createdAt) : new Date() });
    }
  }
  if (Array.isArray(raw?.spendEntries)) {
    spendEntries.length = 0;
    for (const e of raw.spendEntries) {
      spendEntries.push({
        ...e,
        date: e.date ? new Date(e.date) : new Date(),
        createdAt: e.createdAt ? new Date(e.createdAt) : new Date(),
      });
    }
  }
  if (Array.isArray(raw?.activityLogs)) {
    activityLogs.length = 0;
    for (const a of raw.activityLogs) {
      activityLogs.push({ ...a, createdAt: a.createdAt ? new Date(a.createdAt) : new Date() });
    }
  }
  if (Array.isArray(raw?.recycleBin)) {
    recycleBin.length = 0;
    for (const r of raw.recycleBin) {
      recycleBin.push({
        ...r,
        deletedAt: r.deletedAt ? new Date(r.deletedAt) : new Date(),
        expiresAt: r.expiresAt ? new Date(r.expiresAt) : new Date(),
      });
    }
  }
  if (Array.isArray(raw?.memberOverrides)) {
    memberOverrideMap.clear();
    for (const [k, v] of raw.memberOverrides) {
      memberOverrideMap.set(k, {
        ...v,
        updatedAt: v.updatedAt ? new Date(v.updatedAt) : null,
      });
    }
  }
}

export function persistDevLuxuryState(): void {
  if (isDevPersistEnabled()) {
    try {
      fs.writeFileSync(DEV_STATE_FILE, JSON.stringify(buildLuxuryPayload()), 'utf8');
    } catch {
      // Ignore dev-state write errors
    }
  }
  if (isDbMode()) {
    if (dbLuxuryPersistTimer) clearTimeout(dbLuxuryPersistTimer);
    dbLuxuryPersistTimer = setTimeout(() => {
      const payload = JSON.parse(JSON.stringify(buildLuxuryPayload()));
      void prisma.systemSettingsStore
        .upsert({
          where: { key: 'store:luxury' },
          create: { key: 'store:luxury', valueJson: payload },
          update: { valueJson: payload },
        })
        .catch(() => {});
    }, 100);
  }
}

export async function flushLuxuryStorePersist(): Promise<void> {
  if (dbLuxuryPersistTimer) {
    clearTimeout(dbLuxuryPersistTimer);
    dbLuxuryPersistTimer = null;
  }
  if (isDbMode()) {
    const payload = JSON.parse(JSON.stringify(buildLuxuryPayload()));
    await prisma.systemSettingsStore.upsert({
      where: { key: 'store:luxury' },
      create: { key: 'store:luxury', valueJson: payload },
      update: { valueJson: payload },
    });
  }
}

function hydrateDevLuxuryState(): void {
  if (!isDevPersistEnabled()) return;
  try {
    if (!fs.existsSync(DEV_STATE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(DEV_STATE_FILE, 'utf8'));
    applyLuxuryPayload(raw);
  } catch {
    // Ignore corrupt dev-state file
  }
}

export async function hydrateLuxuryStoreFromDb(): Promise<void> {
  if (!isDbMode()) return;
  try {
    const row = await prisma.systemSettingsStore.findUnique({ where: { key: 'store:luxury' } });
    if (row?.valueJson) {
      applyLuxuryPayload(row.valueJson);
    }
  } catch (err) {
    console.warn('[LuxuryStore] DB hydration skipped/failed:', err instanceof Error ? err.message : err);
  }
}

const DEFAULT_GYM_ID = 'dev_gym_ironpulse';

// =============================================================================
// 1. Spend Categories & Spend Entries
// =============================================================================
export interface SpendCategory {
  id: string;
  gymId: string;
  name: string;
  icon: string;
  color: string;
  monthlyBudget: number;
  enabled: boolean;
  isDeleted: boolean;
  createdAt: Date;
}

export interface SpendEntry {
  id: string;
  gymId: string;
  categoryId: string;
  categoryName: string;
  amount: number;
  date: Date;
  paymentMode: string;
  vendor: string | null;
  notes: string;
  referenceId: string | null;
  isDeleted: boolean;
  createdAt: Date;
}

const spendCategories: SpendCategory[] = [];
const spendEntries: SpendEntry[] = [];

// =============================================================================
// 2. Staff & Granular Permission Matrix + 8-digit Gym Security Code + Sessions
// =============================================================================
export const PERMISSION_MODULES = [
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
  'settings',
] as const;

export type PermissionModule = (typeof PERMISSION_MODULES)[number];

export interface ModulePermission {
  view: boolean;
  add: boolean;
  edit: boolean;
  delete: boolean;
  export: boolean;
  restore: boolean;
}

export interface StaffRestrictions {
  hidePhone: boolean;
  hideFinancials: boolean;
  hideDues: boolean;
  ownMembersOnly: boolean;
  maxDiscountPct: number;
}

export interface StaffPermissionMatrix {
  modules: Record<PermissionModule, ModulePermission>;
  restrictions: StaffRestrictions;
}

export interface StaffAccessRecord {
  id: string;
  userId: string;
  gymId: string;
  fullName: string;
  email: string;
  phone: string;
  role: 'BRANCH_MANAGER' | 'RECEPTIONIST' | 'TRAINER' | 'ACCOUNTANT';
  templateName: 'Manager' | 'Receptionist' | 'Trainer' | 'Custom';
  isActive: boolean;
  permissions: StaffPermissionMatrix;
  createdAt: Date;
  updatedAt: Date;
}

export interface GymSecurityCodeState {
  gymId: string;
  codeHash: string | null;
  plainCode?: string | null;
  lastFourHint: string | null;
  isGenerated: boolean;
  generatedAt: Date | null;
  trustedDevices: Set<string>;
}

export interface StaffSessionRecord {
  id: string;
  userId: string;
  gymId: string;
  device: string;
  ip: string;
  createdAt: Date;
  lastActiveAt: Date;
  revokedAt: Date | null;
}

const staffRecords: StaffAccessRecord[] = [];
const securityCodeMap = new Map<string, GymSecurityCodeState>();
const staffSessions: StaffSessionRecord[] = [];

// =============================================================================
// 3. Immutable Activity Log
// =============================================================================
export interface ActivityLogEntry {
  id: string;
  gymId: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  module: string;
  entityType: string;
  entityId: string;
  entityName: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  reason: string | null;
  ip: string;
  device: string;
  isSuspicious: boolean;
  createdAt: Date;
}

const activityLogs: ActivityLogEntry[] = [];

// =============================================================================
// 4. Recycle Bin
// =============================================================================
export type RecycleEntityType =
  | 'member'
  | 'payment'
  | 'spend'
  | 'enquiry'
  | 'plan'
  | 'trainer'
  | 'staff';

export interface RecycleBinItem {
  id: string;
  gymId: string;
  entityType: RecycleEntityType;
  entityId: string;
  title: string;
  subtitle: string;
  payload: Record<string, unknown>;
  deletedBy: string;
  deletedAt: Date;
  expiresAt: Date;
}

const recycleBin: RecycleBinItem[] = [];

// =============================================================================
// 5. Configurable Alert Windows & Member Status Overrides
// =============================================================================
export interface AlertWindowRule {
  enabled: boolean;
  days: number;
}

export interface ExtendedDashboardSettings {
  gymId: string;
  alertWindows: {
    expiringSoon: AlertWindowRule;
    recentlyExpired: AlertWindowRule;
    pendingDue: AlertWindowRule;
    enquiryFollowUp: AlertWindowRule;
  };
  recycleBinRetentionDays: number;
  showMaintenanceAlerts: boolean;
  autoWhatsappBeforeExpiry: boolean;
  autoWhatsappOnExpiry: boolean;
  autoWhatsappDues: boolean;
  dailyDigestEmailEnabled: boolean;
  dailyDigestTime?: string;
  ownerDigestEmail: string | null;
  gstEnabled?: boolean;
  whatsappReminderTemplate?: string;
  logoUrl?: string | null;
  updatedAt: Date;
}

const extendedSettingsMap = new Map<string, ExtendedDashboardSettings>();

export interface MemberStatusOverride {
  isManualOverride: boolean;
  manualOverrideReason: string | null;
  manualStatus: 'ACTIVE' | 'INACTIVE' | 'FROZEN' | null;
  updatedAt: Date;
  updatedBy: string | null;
}

const memberOverrideMap = new Map<string, MemberStatusOverride>();

// =============================================================================
// Permission Template Helpers
// =============================================================================
function makeFullPerm(): ModulePermission {
  return { view: true, add: true, edit: true, delete: true, export: true, restore: true };
}
function makeReadOnlyPerm(): ModulePermission {
  return { view: true, add: false, edit: false, delete: false, export: false, restore: false };
}
function makeNonePerm(): ModulePermission {
  return { view: false, add: false, edit: false, delete: false, export: false, restore: false };
}

export function buildRoleTemplate(template: 'Manager' | 'Receptionist' | 'Trainer'): StaffPermissionMatrix {
  if (template === 'Manager') {
    return {
      modules: {
        dashboardMoney: makeFullPerm(),
        dashboardMembers: makeFullPerm(),
        members: makeFullPerm(),
        plans: makeFullPerm(),
        payments: makeFullPerm(),
        spend: { view: true, add: true, edit: true, delete: false, export: true, restore: false },
        enquiries: makeFullPerm(),
        trainers: makeFullPerm(),
        staffAccess: makeReadOnlyPerm(),
        activityLog: makeReadOnlyPerm(),
        recycleBin: { view: true, add: false, edit: false, delete: false, export: false, restore: true },
        settings: { view: true, add: false, edit: true, delete: false, export: false, restore: false },
      },
      restrictions: {
        hidePhone: false,
        hideFinancials: false,
        hideDues: false,
        ownMembersOnly: false,
        maxDiscountPct: 25,
      },
    };
  }

  if (template === 'Receptionist') {
    return {
      modules: {
        dashboardMoney: makeReadOnlyPerm(),
        dashboardMembers: makeReadOnlyPerm(),
        members: { view: true, add: true, edit: true, delete: false, export: false, restore: false },
        plans: makeReadOnlyPerm(),
        payments: { view: true, add: true, edit: false, delete: false, export: false, restore: false },
        spend: { view: true, add: true, edit: false, delete: false, export: false, restore: false },
        enquiries: { view: true, add: true, edit: true, delete: false, export: false, restore: false },
        trainers: makeReadOnlyPerm(),
        staffAccess: makeNonePerm(),
        activityLog: makeNonePerm(),
        recycleBin: makeNonePerm(),
        settings: makeNonePerm(),
      },
      restrictions: {
        hidePhone: false,
        hideFinancials: false,
        hideDues: false,
        ownMembersOnly: false,
        maxDiscountPct: 10,
      },
    };
  }

  // Trainer
  return {
    modules: {
      dashboardMoney: makeNonePerm(),
      dashboardMembers: makeReadOnlyPerm(),
      members: makeReadOnlyPerm(),
      plans: makeReadOnlyPerm(),
      payments: makeNonePerm(),
      spend: makeNonePerm(),
      enquiries: makeNonePerm(),
      trainers: makeReadOnlyPerm(),
      staffAccess: makeNonePerm(),
      activityLog: makeNonePerm(),
      recycleBin: makeNonePerm(),
      settings: makeNonePerm(),
    },
    restrictions: {
      hidePhone: true,
      hideFinancials: true,
      hideDues: true,
      ownMembersOnly: true,
      maxDiscountPct: 0,
    },
  };
}

// =============================================================================
// Seed Luxury Store
// =============================================================================
function seedLuxuryStore() {
  if (spendCategories.length > 0) return;

  const now = new Date();
  const ago = (d: number) => addIstDays(now, -d);

  const defaultCats: Array<Omit<SpendCategory, 'id' | 'gymId' | 'isDeleted' | 'createdAt'>> = [
    { name: 'Equipment', icon: 'Dumbbell', color: '#ffc8dd', monthlyBudget: 0, enabled: true },
    { name: 'Training', icon: 'Award', color: '#10B981', monthlyBudget: 0, enabled: true },
    { name: 'Trainer Salary', icon: 'Dumbbell', color: '#3985FF', monthlyBudget: 0, enabled: true },
    { name: 'Staff Salary', icon: 'Users', color: '#F59E0B', monthlyBudget: 0, enabled: true },
    { name: 'Rent', icon: 'Building2', color: '#EC4899', monthlyBudget: 80000, enabled: true },
    { name: 'Electricity', icon: 'Zap', color: '#06B6D4', monthlyBudget: 20000, enabled: true },
    { name: 'Maintenance', icon: 'Wrench', color: '#F97316', monthlyBudget: 15000, enabled: true },
    { name: 'Marketing', icon: 'Megaphone', color: '#8B5CF6', monthlyBudget: 20000, enabled: true },
    { name: 'Supplements', icon: 'Package', color: '#14B8A6', monthlyBudget: 15000, enabled: true },
    { name: 'Cleaning & Hygiene', icon: 'Sparkles', color: '#38BDF8', monthlyBudget: 8000, enabled: true },
    { name: 'Software & Wi-Fi', icon: 'Wifi', color: '#A78BFA', monthlyBudget: 5000, enabled: true },
    { name: 'Water & Pantry', icon: 'Droplets', color: '#60A5FA', monthlyBudget: 5000, enabled: true },
    { name: 'Misc', icon: 'Package', color: '#8996AD', monthlyBudget: 10000, enabled: true },
  ];

  defaultCats.forEach((c, idx) => {
    spendCategories.push({
      id: `scat_${idx + 1}`,
      gymId: DEFAULT_GYM_ID,
      ...c,
      isDeleted: false,
      createdAt: ago(90),
    });
  });

  const seededSpends: Array<{
    catIdx: number;
    amount: number;
    daysAgo: number;
    mode: string;
    vendor: string;
    notes: string;
  }> = [
    { catIdx: 3, amount: 65000, daysAgo: 5, mode: 'BANK_TRANSFER', vendor: 'Indiranagar Properties', notes: 'Monthly facility rent' },
    { catIdx: 2, amount: 35000, daysAgo: 3, mode: 'BANK_TRANSFER', vendor: 'Siddharth Singh', notes: 'Trainer salary payout' },
    { catIdx: 2, amount: 28000, daysAgo: 3, mode: 'UPI', vendor: 'Riya Chatterjee', notes: 'Trainer salary payout' },
    { catIdx: 2, amount: 15000, daysAgo: 3, mode: 'BANK_TRANSFER', vendor: 'Deepak Nair', notes: 'PT commission payout' },
    { catIdx: 4, amount: 14500, daysAgo: 2, mode: 'UPI', vendor: 'BESCOM', notes: 'Electricity & AC bill' },
    { catIdx: 5, amount: 6500, daysAgo: 1, mode: 'CASH', vendor: 'FitFix Services', notes: 'Treadmill belt & cable servicing' },
    { catIdx: 0, amount: 18500, daysAgo: 12, mode: 'CARD', vendor: 'Decathlon Pro', notes: 'Olympic plates & kettlebells' },
    { catIdx: 6, amount: 8500, daysAgo: 8, mode: 'CARD', vendor: 'Meta Ads', notes: 'December lead gen campaign' },
    { catIdx: 1, amount: 4500, daysAgo: 14, mode: 'UPI', vendor: 'ACE Workshop', notes: 'Coach mobility certification' },
    { catIdx: 7, amount: 2800, daysAgo: 4, mode: 'CASH', vendor: 'Local Supply', notes: 'Sanitizers & microfiber towels' },
  ];

  seededSpends.forEach((s, idx) => {
    const cat = spendCategories[s.catIdx];
    spendEntries.push({
      id: `sp_${idx + 1}`,
      gymId: DEFAULT_GYM_ID,
      categoryId: cat.id,
      categoryName: cat.name,
      amount: s.amount,
      date: ago(s.daysAgo),
      paymentMode: s.mode,
      vendor: s.vendor,
      notes: s.notes,
      referenceId: null,
      isDeleted: false,
      createdAt: ago(s.daysAgo),
    });
  });

  // 3 Staff Accounts matching dev-memory-db users
  staffRecords.push(
    {
      id: 'stf_manager',
      userId: 'dev_user_manager',
      gymId: DEFAULT_GYM_ID,
      fullName: 'Karan Kapoor',
      email: 'manager@ironpulse.local',
      phone: '+91-9876543212',
      role: 'BRANCH_MANAGER',
      templateName: 'Manager',
      isActive: true,
      permissions: buildRoleTemplate('Manager'),
      createdAt: ago(80),
      updatedAt: now,
    },
    {
      id: 'stf_reception',
      userId: 'dev_user_reception',
      gymId: DEFAULT_GYM_ID,
      fullName: 'Meera Iyer',
      email: 'reception@ironpulse.local',
      phone: '+91-9876543213',
      role: 'RECEPTIONIST',
      templateName: 'Receptionist',
      isActive: true,
      permissions: buildRoleTemplate('Receptionist'),
      createdAt: ago(75),
      updatedAt: now,
    },
    {
      id: 'stf_trainer',
      userId: 'dev_user_trainer',
      gymId: DEFAULT_GYM_ID,
      fullName: 'Siddharth Singh',
      email: 'trainer@ironpulse.local',
      phone: '+91-9876543214',
      role: 'TRAINER',
      templateName: 'Trainer',
      isActive: true,
      permissions: buildRoleTemplate('Trainer'),
      createdAt: ago(70),
      updatedAt: now,
    }
  );

  // Sample Staff Sessions
  staffSessions.push(
    {
      id: 'sess_1',
      userId: 'dev_user_manager',
      gymId: DEFAULT_GYM_ID,
      device: 'Chrome 131 · Windows 11',
      ip: '103.21.58.14',
      createdAt: ago(2),
      lastActiveAt: ago(0),
      revokedAt: null,
    },
    {
      id: 'sess_2',
      userId: 'dev_user_reception',
      gymId: DEFAULT_GYM_ID,
      device: 'Edge 131 · Reception Desk PC',
      ip: '103.21.58.15',
      createdAt: ago(1),
      lastActiveAt: ago(0),
      revokedAt: null,
    }
  );

  // Sample Activity Logs (including 1 suspicious high-discount/delete highlight)
  activityLogs.push(
    {
      id: 'act_1',
      gymId: DEFAULT_GYM_ID,
      actorId: 'dev_user_rahul_owner',
      actorName: 'Rahul Sharma',
      actorRole: 'GYM_OWNER',
      action: 'MEMBER_CREATED',
      module: 'members',
      entityType: 'Member',
      entityId: 'dev_mem_08',
      entityName: 'Ishaan Malhotra (GYM-0008)',
      before: null,
      after: { plan: 'Quarterly Transform', paidAmount: 7670 },
      reason: null,
      ip: '103.21.58.10',
      device: 'Chrome · macOS',
      isSuspicious: false,
      createdAt: ago(0),
    },
    {
      id: 'act_2',
      gymId: DEFAULT_GYM_ID,
      actorId: 'dev_user_manager',
      actorName: 'Karan Kapoor',
      actorRole: 'BRANCH_MANAGER',
      action: 'MEMBERSHIP_ADJUSTED',
      module: 'members',
      entityType: 'Member',
      entityId: 'dev_mem_rohan',
      entityName: 'Rohan Verma (GYM-0003)',
      before: { discount: 0, dueAmount: 6600 },
      after: { discount: 2000, dueAmount: 8600 },
      reason: 'Annual corporate tie-up discount applied',
      ip: '103.21.58.14',
      device: 'Chrome · Windows 11',
      isSuspicious: true,
      createdAt: ago(0),
    },
    {
      id: 'act_3',
      gymId: DEFAULT_GYM_ID,
      actorId: 'dev_user_reception',
      actorName: 'Meera Iyer',
      actorRole: 'RECEPTIONIST',
      action: 'PAYMENT_RECORDED',
      module: 'payments',
      entityType: 'Invoice',
      entityId: 'dev_inv_9',
      entityName: 'Divya Krishnan (INV-2026-0009)',
      before: { paidAmount: 0, dueAmount: 2950 },
      after: { paidAmount: 1500, dueAmount: 1450 },
      reason: null,
      ip: '103.21.58.15',
      device: 'Edge · Reception Desk PC',
      isSuspicious: false,
      createdAt: ago(0),
    }
  );

  // Sample Recycle Bin item
  recycleBin.push({
    id: 'rbin_1',
    gymId: DEFAULT_GYM_ID,
    entityType: 'enquiry',
    entityId: 'enq_archived_sample',
    title: 'Test Walk-in Duplicate',
    subtitle: '+91-9800001122 · Walk-in enquiry',
    payload: {
      fullName: 'Test Walk-in Duplicate',
      phone: '+91-9800001122',
      source: 'WALK_IN',
      status: 'LOST',
    },
    deletedBy: 'Karan Kapoor',
    deletedAt: ago(2),
    expiresAt: addIstDays(now, 28),
  });
}

seedLuxuryStore();

// =============================================================================
// Spend Functions
// =============================================================================
export function listSpendCategories(gymId: string, includeDisabled = true): SpendCategory[] {
  return spendCategories.filter(
    (c) => c.gymId === gymId && !c.isDeleted && (includeDisabled || c.enabled)
  );
}

export function createSpendCategory(
  gymId: string,
  data: { name: string; icon?: string; color?: string; monthlyBudget?: number; enabled?: boolean }
): SpendCategory {
  const cat: SpendCategory = {
    id: `scat_${crypto.randomBytes(5).toString('hex')}`,
    gymId,
    name: data.name,
    icon: data.icon ?? 'Package',
    color: data.color ?? '#3985FF',
    monthlyBudget: data.monthlyBudget ?? 10000,
    enabled: data.enabled ?? true,
    isDeleted: false,
    createdAt: new Date(),
  };
  spendCategories.push(cat);
  persistDevLuxuryState();
  return cat;
}

export function updateSpendCategory(
  gymId: string,
  id: string,
  patch: Partial<Omit<SpendCategory, 'id' | 'gymId' | 'createdAt'>>
): SpendCategory | null {
  const idx = spendCategories.findIndex((c) => c.id === id && c.gymId === gymId && !c.isDeleted);
  if (idx === -1) return null;
  spendCategories[idx] = { ...spendCategories[idx], ...patch };
  persistDevLuxuryState();
  return spendCategories[idx];
}

export function softDeleteSpendCategory(gymId: string, id: string, deletedBy: string): RecycleBinItem | null {
  const idx = spendCategories.findIndex((c) => c.id === id && c.gymId === gymId && !c.isDeleted);
  if (idx === -1) return null;
  const cat = spendCategories[idx];
  cat.isDeleted = true;
  return moveToRecycleBin(gymId, {
    entityType: 'spend',
    entityId: cat.id,
    title: `Category: ${cat.name}`,
    subtitle: `Budget ₹${cat.monthlyBudget.toLocaleString('en-IN')}`,
    payload: { kind: 'category', ...cat },
    deletedBy,
  });
}

export function listSpendEntries(
  gymId: string,
  from?: Date,
  to?: Date,
  categoryId?: string
): SpendEntry[] {
  return spendEntries
    .filter((s) => {
      if (s.gymId !== gymId || s.isDeleted) return false;
      if (from && s.date.getTime() < from.getTime()) return false;
      if (to && s.date.getTime() > to.getTime()) return false;
      if (categoryId && s.categoryId !== categoryId) return false;
      return true;
    })
    .sort((a, b) => b.date.getTime() - a.date.getTime());
}

export function createSpendEntry(
  gymId: string,
  data: {
    categoryId: string;
    amount: number;
    date?: Date;
    paymentMode?: string;
    vendor?: string | null;
    notes?: string;
    referenceId?: string | null;
  }
): SpendEntry {
  const cat = spendCategories.find((c) => c.id === data.categoryId && c.gymId === gymId && !c.isDeleted) ??
    spendCategories.find((c) => c.gymId === gymId && c.name === 'Misc') ??
    spendCategories[0];

  const entry: SpendEntry = {
    id: `sp_${crypto.randomBytes(5).toString('hex')}`,
    gymId,
    categoryId: cat?.id ?? data.categoryId,
    categoryName: cat?.name ?? 'Misc',
    amount: data.amount,
    date: data.date ?? new Date(),
    paymentMode: data.paymentMode ?? 'UPI',
    vendor: data.vendor ?? null,
    notes: data.notes ?? '',
    referenceId: data.referenceId ?? null,
    isDeleted: false,
    createdAt: new Date(),
  };
  spendEntries.unshift(entry);
  persistDevLuxuryState();
  // Keep legacy expenses store in sync
  createExpense(gymId, {
    category: entry.categoryName,
    amount: entry.amount,
    date: entry.date,
    notes: entry.notes,
    referenceId: entry.id,
  });
  return entry;
}

export function updateSpendEntry(
  gymId: string,
  id: string,
  patch: Partial<Omit<SpendEntry, 'id' | 'gymId' | 'createdAt'>>
): SpendEntry | null {
  const idx = spendEntries.findIndex((s) => s.id === id && s.gymId === gymId && !s.isDeleted);
  if (idx === -1) return null;
  if (patch.categoryId) {
    const cat = spendCategories.find((c) => c.id === patch.categoryId && c.gymId === gymId);
    if (cat) patch.categoryName = cat.name;
  }
  spendEntries[idx] = { ...spendEntries[idx], ...patch };
  persistDevLuxuryState();
  return spendEntries[idx];
}

export function softDeleteSpendEntry(gymId: string, id: string, deletedBy: string): RecycleBinItem | null {
  const idx = spendEntries.findIndex((s) => s.id === id && s.gymId === gymId && !s.isDeleted);
  if (idx === -1) return null;
  const entry = spendEntries[idx];
  entry.isDeleted = true;
  return moveToRecycleBin(gymId, {
    entityType: 'spend',
    entityId: entry.id,
    title: `${entry.categoryName} · ₹${entry.amount.toLocaleString('en-IN')}`,
    subtitle: entry.notes || entry.vendor || entry.paymentMode,
    payload: { kind: 'entry', ...entry },
    deletedBy,
  });
}

// =============================================================================
// Staff, Permissions, Security Code & Sessions
// =============================================================================
export function listStaff(gymId: string): StaffAccessRecord[] {
  return staffRecords
    .filter((s) => s.gymId === gymId)
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
}

export function findStaffById(gymId: string, id: string): StaffAccessRecord | undefined {
  return staffRecords.find((s) => s.id === id && s.gymId === gymId);
}

export function findStaffByUserId(gymId: string, userId: string): StaffAccessRecord | undefined {
  return staffRecords.find((s) => s.userId === userId && s.gymId === gymId);
}

export function createStaffRecord(data: Omit<StaffAccessRecord, 'id' | 'createdAt' | 'updatedAt'>): StaffAccessRecord {
  const now = new Date();
  const record: StaffAccessRecord = {
    id: `stf_${crypto.randomBytes(5).toString('hex')}`,
    ...data,
    createdAt: now,
    updatedAt: now,
  };
  staffRecords.push(record);
  persistDevLuxuryState();
  return record;
}

export function updateStaffRecord(
  gymId: string,
  id: string,
  patch: Partial<Omit<StaffAccessRecord, 'id' | 'gymId' | 'createdAt' | 'updatedAt'>>
): StaffAccessRecord | null {
  const idx = staffRecords.findIndex((s) => s.id === id && s.gymId === gymId);
  if (idx === -1) return null;
  staffRecords[idx] = { ...staffRecords[idx], ...patch, updatedAt: new Date() };
  persistDevLuxuryState();
  return staffRecords[idx];
}

function hashSecurityCode(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

export function getSecurityCodeState(gymId: string): GymSecurityCodeState {
  let state = securityCodeMap.get(gymId);
  if (!state) {
    state = {
      gymId,
      codeHash: null,
      lastFourHint: null,
      isGenerated: false,
      generatedAt: null,
      trustedDevices: new Set<string>(),
    };
    securityCodeMap.set(gymId, state);
  }
  return state;
}

export function generateSecurityCodeOnce(gymId: string): { code: string; state: GymSecurityCodeState } | null {
  const state = getSecurityCodeState(gymId);
  if (state.isGenerated && state.codeHash) {
    return null; // Already generated — caller should return 409 unless reset
  }
  const code = String(crypto.randomInt(10000000, 100000000));
  state.codeHash = hashSecurityCode(code);
  state.plainCode = code;
  state.lastFourHint = code.slice(-4);
  state.isGenerated = true;
  state.generatedAt = new Date();
  persistDevLuxuryState();
  return { code, state };
}

export function resetSecurityCode(gymId: string): { code: string; state: GymSecurityCodeState } {
  const state = getSecurityCodeState(gymId);
  const code = String(crypto.randomInt(10000000, 100000000));
  state.codeHash = hashSecurityCode(code);
  state.plainCode = code;
  state.lastFourHint = code.slice(-4);
  state.isGenerated = true;
  state.generatedAt = new Date();
  state.trustedDevices.clear();
  persistDevLuxuryState();
  return { code, state };
}

export function verifyGymSecurityCode(gymId: string, code: string, deviceId?: string): boolean {
  const state = getSecurityCodeState(gymId);
  if (!state.isGenerated || !state.codeHash) {
    return false;
  }
  const actual = Buffer.from(hashSecurityCode(code.trim()), 'hex');
  const expected = Buffer.from(state.codeHash, 'hex');
  if (actual.length !== expected.length) return false;
  const ok = crypto.timingSafeEqual(actual, expected);
  if (ok && deviceId) {
    state.trustedDevices.add(deviceId);
  }
  return ok;
}

export function isDeviceTrusted(gymId: string, deviceId?: string): boolean {
  const state = getSecurityCodeState(gymId);
  if (!state.isGenerated) return true; // Code not enabled yet
  if (!deviceId) return false;
  return state.trustedDevices.has(deviceId);
}

export function recordStaffSession(
  gymId: string,
  userId: string,
  device: string,
  ip: string
): StaffSessionRecord {
  const now = new Date();
  const sess: StaffSessionRecord = {
    id: `sess_${crypto.randomBytes(5).toString('hex')}`,
    userId,
    gymId,
    device,
    ip,
    createdAt: now,
    lastActiveAt: now,
    revokedAt: null,
  };
  staffSessions.unshift(sess);
  return sess;
}

export function listStaffSessions(gymId: string, userId: string): StaffSessionRecord[] {
  return staffSessions.filter((s) => s.gymId === gymId && s.userId === userId);
}

export function revokeAllStaffSessions(gymId: string, userId: string): number {
  let count = 0;
  const now = new Date();
  for (const s of staffSessions) {
    if (s.gymId === gymId && s.userId === userId && !s.revokedAt) {
      s.revokedAt = now;
      count++;
    }
  }
  return count;
}

// =============================================================================
// Activity Log
// =============================================================================
export function logActivity(input: Omit<ActivityLogEntry, 'id' | 'createdAt'>): ActivityLogEntry {
  const entry: ActivityLogEntry = {
    id: `act_${crypto.randomBytes(6).toString('hex')}`,
    ...input,
    createdAt: new Date(),
  };
  activityLogs.unshift(entry);
  if (activityLogs.length > 2000) {
    activityLogs.length = 2000;
  }
  persistDevLuxuryState();
  return entry;
}

export function listActivityLogs(
  gymId: string,
  filters: {
    module?: string;
    actorId?: string;
    action?: string;
    suspiciousOnly?: boolean;
    from?: Date;
    to?: Date;
    search?: string;
  } = {}
) {
  const now = new Date();
  const todayBounds = getIstDayBounds(now);

  const filtered = activityLogs.filter((l) => {
    if (l.gymId !== gymId) return false;
    if (filters.module && l.module !== filters.module) return false;
    if (filters.actorId && l.actorId !== filters.actorId) return false;
    if (filters.action && l.action !== filters.action) return false;
    if (filters.suspiciousOnly && !l.isSuspicious) return false;
    if (filters.from && l.createdAt.getTime() < filters.from.getTime()) return false;
    if (filters.to && l.createdAt.getTime() > filters.to.getTime()) return false;
    if (filters.search) {
      const q = filters.search.toLowerCase();
      const hit =
        l.actorName.toLowerCase().includes(q) ||
        l.entityName.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        (l.reason && l.reason.toLowerCase().includes(q));
      if (!hit) return false;
    }
    return true;
  });

  const todayLogs = activityLogs.filter(
    (l) => l.gymId === gymId && l.createdAt >= todayBounds.start && l.createdAt <= todayBounds.end
  );

  return {
    logs: filtered,
    todaySummary: {
      totalToday: todayLogs.length,
      suspiciousToday: todayLogs.filter((l) => l.isSuspicious).length,
      uniqueActorsToday: new Set(todayLogs.map((l) => l.actorId)).size,
    },
  };
}

// =============================================================================
// Recycle Bin
// =============================================================================
export function moveToRecycleBin(
  gymId: string,
  data: {
    entityType: RecycleEntityType;
    entityId: string;
    title: string;
    subtitle: string;
    payload: Record<string, unknown>;
    deletedBy: string;
  }
): RecycleBinItem {
  const now = new Date();
  // Enforce 10-day FIFO: purge items older than 10 days (oldest first)
  for (let i = recycleBin.length - 1; i >= 0; i--) {
    if (recycleBin[i].expiresAt.getTime() <= now.getTime()) {
      recycleBin.splice(i, 1);
    }
  }
  const item: RecycleBinItem = {
    id: `rbin_${crypto.randomBytes(6).toString('hex')}`,
    gymId,
    ...data,
    deletedAt: now,
    expiresAt: addIstDays(now, 10),
  };
  recycleBin.unshift(item);
  persistDevLuxuryState();
  return item;
}

export function listRecycleBin(gymId: string, entityType?: RecycleEntityType): RecycleBinItem[] {
  const now = new Date();
  let pruned = false;
  for (let i = recycleBin.length - 1; i >= 0; i--) {
    if (recycleBin[i].expiresAt.getTime() <= now.getTime()) {
      recycleBin.splice(i, 1);
      pruned = true;
    }
  }
  if (pruned) persistDevLuxuryState();
  return recycleBin.filter(
    (r) =>
      r.gymId === gymId &&
      (!entityType || r.entityType === entityType)
  );
}

export function popRecycleItem(gymId: string, id: string): RecycleBinItem | null {
  const idx = recycleBin.findIndex((r) => r.id === id && r.gymId === gymId);
  if (idx === -1) return null;
  const [item] = recycleBin.splice(idx, 1);
  persistDevLuxuryState();
  return item;
}

export function restoreSpendFromRecycle(item: RecycleBinItem): boolean {
  const kind = item.payload.kind;
  if (kind === 'category') {
    const cat = spendCategories.find((c) => c.id === item.entityId && c.gymId === item.gymId);
    if (cat) {
      cat.isDeleted = false;
      return true;
    }
  } else {
    const entry = spendEntries.find((s) => s.id === item.entityId && s.gymId === item.gymId);
    if (entry) {
      entry.isDeleted = false;
      return true;
    }
  }
  return false;
}

// =============================================================================
// Extended Alert Windows & Member Status Overrides
// =============================================================================
export function computeStaggeredDigestTime(gymIndex: number): string {
  // Starts at 23:30 IST and increments +1 min per gym, wrapping clockwise past midnight (23:59 -> 00:00, 00:01...)
  const startMinutes = 23 * 60 + 30;
  const totalMinutes = (startMinutes + Math.max(0, Math.floor(gymIndex))) % (24 * 60);
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const mm = String(totalMinutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getExtendedSettings(gymId: string): ExtendedDashboardSettings {
  const existing = extendedSettingsMap.get(gymId);
  const base = getGymSettings(gymId);
  if (existing) {
    return existing;
  }
  const created: ExtendedDashboardSettings = {
    gymId,
    alertWindows: {
      expiringSoon: { enabled: true, days: base.expiringSoonDays },
      recentlyExpired: { enabled: true, days: 7 },
      pendingDue: { enabled: true, days: 7 },
      enquiryFollowUp: { enabled: true, days: 1 },
    },
    recycleBinRetentionDays: 30,
    showMaintenanceAlerts: base.showMaintenanceAlerts,
    autoWhatsappBeforeExpiry: base.autoWhatsappBeforeExpiry,
    autoWhatsappOnExpiry: base.autoWhatsappOnExpiry,
    autoWhatsappDues: base.autoWhatsappDues,
    dailyDigestEmailEnabled: true,
    dailyDigestTime: computeStaggeredDigestTime(extendedSettingsMap.size),
    ownerDigestEmail: null,
    gstEnabled: true,
    whatsappReminderTemplate:
      'Hello {memberName}, your {planName} membership at {gymName} expired {daysExpired} day(s) ago. Pending due: {pendingDue}. Please renew or complete your payment at the reception. Thank you!',
    updatedAt: new Date(),
  };
  extendedSettingsMap.set(gymId, created);
  return created;
}

export function updateExtendedSettings(
  gymId: string,
  patch: Partial<{
    alertWindows: Partial<ExtendedDashboardSettings['alertWindows']>;
    recycleBinRetentionDays: number;
    expiringSoonDays: number;
    expiredLookbackDays: number;
    showMaintenanceAlerts: boolean;
    autoWhatsappBeforeExpiry: boolean;
    autoWhatsappOnExpiry: boolean;
    autoWhatsappDues: boolean;
    dailyDigestEmailEnabled: boolean;
    dailyDigestTime: string;
    ownerDigestEmail: string | null;
    gstEnabled: boolean;
    whatsappReminderTemplate: string;
    logoUrl: string | null;
  }>
): ExtendedDashboardSettings {
  const current = getExtendedSettings(gymId);
  const nextWindows = {
    expiringSoon: {
      ...current.alertWindows.expiringSoon,
      ...(patch.alertWindows?.expiringSoon ?? {}),
      ...(patch.expiringSoonDays !== undefined ? { days: patch.expiringSoonDays } : {}),
    },
    recentlyExpired: {
      ...current.alertWindows.recentlyExpired,
      ...(patch.alertWindows?.recentlyExpired ?? {}),
      ...(patch.expiredLookbackDays !== undefined ? { days: patch.expiredLookbackDays } : {}),
    },
    pendingDue: {
      ...current.alertWindows.pendingDue,
      ...(patch.alertWindows?.pendingDue ?? {}),
    },
    enquiryFollowUp: {
      ...current.alertWindows.enquiryFollowUp,
      ...(patch.alertWindows?.enquiryFollowUp ?? {}),
    },
  };

  updateGymSettings(gymId, {
    expiringSoonDays: nextWindows.expiringSoon.days,
    expiredLookbackDays: nextWindows.recentlyExpired.days,
    showMaintenanceAlerts: patch.showMaintenanceAlerts ?? current.showMaintenanceAlerts,
    autoWhatsappBeforeExpiry: patch.autoWhatsappBeforeExpiry ?? current.autoWhatsappBeforeExpiry,
    autoWhatsappOnExpiry: patch.autoWhatsappOnExpiry ?? current.autoWhatsappOnExpiry,
    autoWhatsappDues: patch.autoWhatsappDues ?? current.autoWhatsappDues,
  });

  const updated: ExtendedDashboardSettings = {
    ...current,
    alertWindows: nextWindows,
    recycleBinRetentionDays: patch.recycleBinRetentionDays ?? current.recycleBinRetentionDays,
    showMaintenanceAlerts: patch.showMaintenanceAlerts ?? current.showMaintenanceAlerts,
    autoWhatsappBeforeExpiry: patch.autoWhatsappBeforeExpiry ?? current.autoWhatsappBeforeExpiry,
    autoWhatsappOnExpiry: patch.autoWhatsappOnExpiry ?? current.autoWhatsappOnExpiry,
    autoWhatsappDues: patch.autoWhatsappDues ?? current.autoWhatsappDues,
    dailyDigestEmailEnabled: patch.dailyDigestEmailEnabled ?? current.dailyDigestEmailEnabled,
    dailyDigestTime: patch.dailyDigestTime ?? current.dailyDigestTime,
    ownerDigestEmail: patch.ownerDigestEmail !== undefined ? patch.ownerDigestEmail : current.ownerDigestEmail,
    gstEnabled: patch.gstEnabled ?? current.gstEnabled,
    whatsappReminderTemplate: patch.whatsappReminderTemplate ?? current.whatsappReminderTemplate,
    logoUrl: patch.logoUrl !== undefined ? patch.logoUrl : (current as { logoUrl?: string | null }).logoUrl ?? null,
    updatedAt: new Date(),
  };
  extendedSettingsMap.set(gymId, updated);
  persistDevLuxuryState();
  return updated;
}

export function setMemberOverride(
  memberId: string,
  data: {
    manualStatus: 'ACTIVE' | 'INACTIVE' | 'FROZEN';
    reason: string;
    updatedBy: string;
  }
): MemberStatusOverride {
  const override: MemberStatusOverride = {
    isManualOverride: true,
    manualOverrideReason: data.reason,
    manualStatus: data.manualStatus,
    updatedAt: new Date(),
    updatedBy: data.updatedBy,
  };
  memberOverrideMap.set(memberId, override);
  persistDevLuxuryState();
  return override;
}

export function clearMemberOverride(memberId: string): MemberStatusOverride {
  const cleared: MemberStatusOverride = {
    isManualOverride: false,
    manualOverrideReason: null,
    manualStatus: null,
    updatedAt: new Date(),
    updatedBy: null,
  };
  memberOverrideMap.set(memberId, cleared);
  persistDevLuxuryState();
  return cleared;
}

export function getMemberOverride(memberId: string): MemberStatusOverride {
  return (
    memberOverrideMap.get(memberId) ?? {
      isManualOverride: false,
      manualOverrideReason: null,
      manualStatus: null,
      updatedAt: new Date(0),
      updatedBy: null,
    }
  );
}

export function purgeGymFromLuxuryStore(gymId: string): void {
  const filterInPlace = <T extends { gymId: string }>(arr: T[]) => {
    for (let i = arr.length - 1; i >= 0; i--) {
      if (arr[i].gymId === gymId) arr.splice(i, 1);
    }
  };
  filterInPlace(spendCategories);
  filterInPlace(spendEntries);
  filterInPlace(staffRecords);
  filterInPlace(staffSessions);
  filterInPlace(activityLogs);
  filterInPlace(recycleBin);
  securityCodeMap.delete(gymId);
  extendedSettingsMap.delete(gymId);
  persistDevLuxuryState();
}

hydrateDevLuxuryState();
