import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { addIstDays } from '../utils/ist-date';
import { prisma } from './prisma';

const DEV_DASHBOARD_FILE = path.resolve(process.cwd(), '.dev-dashboard-state.json');

function isDevDashboardPersistEnabled(): boolean {
  return (
    !process.env.VITEST &&
    process.env.NODE_ENV === 'development' &&
    process.env.DEV_IN_MEMORY_DB === 'true'
  );
}

function isDbMode(): boolean {
  return !process.env.VITEST && process.env.DEV_IN_MEMORY_DB !== 'true';
}

export type EnquirySource = 'WALK_IN' | 'INSTAGRAM' | 'REFERRAL' | 'CALL' | 'WEBSITE';
export type EnquiryStatus = 'NEW' | 'FOLLOW_UP' | 'CONVERTED' | 'LOST';

export interface EnquiryRecord {
  id: string;
  gymId: string;
  fullName: string;
  phone: string;
  email: string | null;
  source: EnquirySource;
  status: EnquiryStatus;
  interestedPlan: string | null;
  followUpDate: Date | null;
  notes: string | null;
  assignedTo: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DashboardSettings {
  gymId: string;
  expiringSoonDays: number;
  expiredLookbackDays: number;
  inactiveDays: number;
  showMaintenanceAlerts: boolean;
  autoWhatsappBeforeExpiry: boolean;
  autoWhatsappOnExpiry: boolean;
  autoWhatsappDues: boolean;
  updatedAt: Date;
}

export interface TrainerPayout {
  id: string;
  amount: number;
  paidAt: Date;
  mode: string;
  note: string | null;
}

export interface TrainerRecord {
  id: string;
  gymId: string;
  fullName: string;
  phone: string;
  email: string | null;
  gender: 'MALE' | 'FEMALE' | 'OTHER';
  photoUrl: string | null;
  specialization: string;
  experienceYears: number;
  joiningDate: Date;
  salaryType: 'FIXED' | 'PER_MEMBER';
  salaryAmount: number;
  idProofUrl: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  notes: string | null;
  payouts: TrainerPayout[];
  createdAt: Date;
  updatedAt: Date;
}

export interface ExpenseRecord {
  id: string;
  gymId: string;
  category: string;
  amount: number;
  date: Date;
  notes: string;
  referenceId?: string | null;
}

export interface MaintenanceAlert {
  id: string;
  gymId: string;
  title: string;
  category: 'EQUIPMENT' | 'STOCK' | 'FACILITY';
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  dueDate: Date;
  status: 'OPEN' | 'RESOLVED';
}

export interface StaffAnnouncement {
  id: string;
  gymId: string;
  title: string;
  message: string;
  priority: 'INFO' | 'WARNING' | 'URGENT';
  authorName: string;
  createdAt: Date;
}

export interface RenewalRecord {
  id: string;
  gymId: string;
  memberId: string;
  membershipId: string;
  planId: string;
  planName: string;
  startDate: Date;
  endDate: Date;
  amountPaid: number;
  discount: number;
  paymentMode: string;
  notes: string | null;
  createdAt: Date;
  createdBy: string | null;
}

export interface MemberExtras {
  trainerId: string | null;
  emergencyContactRelation: string | null;
}

const DEFAULT_GYM_ID = 'dev_gym_ironpulse';

const settingsMap = new Map<string, DashboardSettings>();
const enquiries: EnquiryRecord[] = [];
const trainers: TrainerRecord[] = [];
const expenses: ExpenseRecord[] = [];
const maintenanceAlerts: MaintenanceAlert[] = [];
const announcements: StaffAnnouncement[] = [];
const renewals: RenewalRecord[] = [];
const memberExtrasMap = new Map<string, MemberExtras>();

function seedOperationalStore() {
  if (enquiries.length > 0) return;

  const now = new Date();
  const ago = (d: number) => addIstDays(now, -d);
  const ahead = (d: number) => addIstDays(now, d);

  settingsMap.set(DEFAULT_GYM_ID, {
    gymId: DEFAULT_GYM_ID,
    expiringSoonDays: 7,
    expiredLookbackDays: 7,
    inactiveDays: 14,
    showMaintenanceAlerts: true,
    autoWhatsappBeforeExpiry: true,
    autoWhatsappOnExpiry: true,
    autoWhatsappDues: false,
    updatedAt: now,
  });

  enquiries.push(
    {
      id: 'enq_1',
      gymId: DEFAULT_GYM_ID,
      fullName: 'Aarav Kulkarni',
      phone: '+91-9845011223',
      email: 'aarav.k@example.com',
      source: 'INSTAGRAM',
      status: 'NEW',
      interestedPlan: 'Quarterly Transform',
      followUpDate: now,
      notes: 'Asked for evening batch & PT trial',
      assignedTo: 'Meera Iyer',
      createdAt: ago(0),
      updatedAt: now,
    },
    {
      id: 'enq_2',
      gymId: DEFAULT_GYM_ID,
      fullName: 'Neha Deshpande',
      phone: '+91-9845022334',
      email: 'neha.d@example.com',
      source: 'WALK_IN',
      status: 'FOLLOW_UP',
      interestedPlan: 'Annual Elite',
      followUpDate: now,
      notes: 'Visited Indiranagar branch, comparing couple discount',
      assignedTo: 'Karan Kapoor',
      createdAt: ago(2),
      updatedAt: ago(1),
    },
    {
      id: 'enq_3',
      gymId: DEFAULT_GYM_ID,
      fullName: 'Rishabh Jain',
      phone: '+91-9845033445',
      email: null,
      source: 'REFERRAL',
      status: 'NEW',
      interestedPlan: 'Monthly Pro',
      followUpDate: ahead(1),
      notes: 'Referred by Arjun Mehta',
      assignedTo: 'Meera Iyer',
      createdAt: ago(0),
      updatedAt: now,
    },
    {
      id: 'enq_4',
      gymId: DEFAULT_GYM_ID,
      fullName: 'Tanvi Menon',
      phone: '+91-9845044556',
      email: 'tanvi.m@example.com',
      source: 'WEBSITE',
      status: 'FOLLOW_UP',
      interestedPlan: 'PT 12 Sessions',
      followUpDate: ahead(2),
      notes: 'Post-marathon strength conditioning',
      assignedTo: 'Siddharth Singh',
      createdAt: ago(3),
      updatedAt: ago(1),
    },
    {
      id: 'enq_5',
      gymId: DEFAULT_GYM_ID,
      fullName: 'Kabir Malhotra',
      phone: '+91-9845055667',
      email: 'kabir.m@example.com',
      source: 'CALL',
      status: 'CONVERTED',
      interestedPlan: 'Quarterly Transform',
      followUpDate: ago(4),
      notes: 'Joined yesterday',
      assignedTo: 'Meera Iyer',
      createdAt: ago(5),
      updatedAt: ago(1),
    },
    {
      id: 'enq_6',
      gymId: DEFAULT_GYM_ID,
      fullName: 'Pooja Hegde',
      phone: '+91-9845066778',
      email: null,
      source: 'INSTAGRAM',
      status: 'CONVERTED',
      interestedPlan: 'Monthly Pro',
      followUpDate: ago(6),
      notes: 'Converted on walk-in',
      assignedTo: 'Karan Kapoor',
      createdAt: ago(7),
      updatedAt: ago(5),
    },
    {
      id: 'enq_7',
      gymId: DEFAULT_GYM_ID,
      fullName: 'Saurabh Tiwari',
      phone: '+91-9845077889',
      email: null,
      source: 'CALL',
      status: 'LOST',
      interestedPlan: 'Monthly Pro',
      followUpDate: ago(8),
      notes: 'Relocated to Whitefield',
      assignedTo: 'Meera Iyer',
      createdAt: ago(10),
      updatedAt: ago(7),
    }
  );

  trainers.push(
    {
      id: 'trn_1',
      gymId: DEFAULT_GYM_ID,
      fullName: 'Siddharth Singh',
      phone: '+91-9876543214',
      email: 'siddharth.trainer@ironpulse.local',
      gender: 'MALE',
      photoUrl: null,
      specialization: 'Strength & Hypertrophy',
      experienceYears: 6,
      joiningDate: ago(420),
      salaryType: 'FIXED',
      salaryAmount: 35000,
      idProofUrl: null,
      status: 'ACTIVE',
      notes: 'Morning shift lead coach (6 AM - 2 PM)',
      payouts: [
        { id: 'pay_trn_1', amount: 35000, paidAt: ago(32), mode: 'BANK_TRANSFER', note: 'Nov salary' },
        { id: 'pay_trn_2', amount: 35000, paidAt: ago(3), mode: 'BANK_TRANSFER', note: 'Dec salary' },
      ],
      createdAt: ago(420),
      updatedAt: now,
    },
    {
      id: 'trn_2',
      gymId: DEFAULT_GYM_ID,
      fullName: 'Riya Chatterjee',
      phone: '+91-9876543218',
      email: 'riya.trainer@ironpulse.local',
      gender: 'FEMALE',
      photoUrl: null,
      specialization: 'Functional & Mobility',
      experienceYears: 4,
      joiningDate: ago(280),
      salaryType: 'FIXED',
      salaryAmount: 28000,
      idProofUrl: null,
      status: 'ACTIVE',
      notes: 'Evening functional & women batch specialist',
      payouts: [
        { id: 'pay_trn_3', amount: 28000, paidAt: ago(3), mode: 'UPI', note: 'Dec salary' },
      ],
      createdAt: ago(280),
      updatedAt: now,
    },
    {
      id: 'trn_3',
      gymId: DEFAULT_GYM_ID,
      fullName: 'Deepak Nair',
      phone: '+91-9876543219',
      email: 'deepak.trainer@ironpulse.local',
      gender: 'MALE',
      photoUrl: null,
      specialization: 'Fat Loss & Conditioning',
      experienceYears: 5,
      joiningDate: ago(210),
      salaryType: 'PER_MEMBER',
      salaryAmount: 1500,
      idProofUrl: null,
      status: 'ACTIVE',
      notes: 'HIIT & transformation coach',
      payouts: [
        { id: 'pay_trn_4', amount: 15000, paidAt: ago(3), mode: 'BANK_TRANSFER', note: '10 active PT clients' },
      ],
      createdAt: ago(210),
      updatedAt: now,
    },
    {
      id: 'trn_4',
      gymId: DEFAULT_GYM_ID,
      fullName: 'Ananya Verma',
      phone: '+91-9876543220',
      email: 'ananya.trainer@ironpulse.local',
      gender: 'FEMALE',
      photoUrl: null,
      specialization: 'Yoga & Core Rehab',
      experienceYears: 7,
      joiningDate: ago(350),
      salaryType: 'FIXED',
      salaryAmount: 30000,
      idProofUrl: null,
      status: 'ACTIVE',
      notes: 'Morning & weekend mobility sessions',
      payouts: [],
      createdAt: ago(350),
      updatedAt: now,
    },
    {
      id: 'trn_5',
      gymId: DEFAULT_GYM_ID,
      fullName: 'Raghavendra Gowda',
      phone: '+91-9876543221',
      email: 'raghav.trainer@ironpulse.local',
      gender: 'MALE',
      photoUrl: null,
      specialization: 'Powerlifting & Olympic Lifts',
      experienceYears: 8,
      joiningDate: ago(500),
      salaryType: 'PER_MEMBER',
      salaryAmount: 2000,
      idProofUrl: null,
      status: 'ACTIVE',
      notes: 'Koramangala studio head strength coach',
      payouts: [],
      createdAt: ago(500),
      updatedAt: now,
    }
  );

  expenses.push(
    { id: 'exp_1', gymId: DEFAULT_GYM_ID, category: 'Facility Rent', amount: 65000, date: ago(5), notes: 'Indiranagar + Koramangala' },
    { id: 'exp_2', gymId: DEFAULT_GYM_ID, category: 'Salary', amount: 78000, date: ago(3), notes: 'Trainer monthly payroll' },
    { id: 'exp_3', gymId: DEFAULT_GYM_ID, category: 'Electricity & AC', amount: 14500, date: ago(2), notes: 'BESCOM bill' },
    { id: 'exp_4', gymId: DEFAULT_GYM_ID, category: 'Equipment Maintenance', amount: 6500, date: ago(1), notes: 'Cable pulley & lubrication' }
  );

  maintenanceAlerts.push(
    {
      id: 'mnt_1',
      gymId: DEFAULT_GYM_ID,
      title: 'Treadmill #3 belt tension & lubrication due',
      category: 'EQUIPMENT',
      severity: 'HIGH',
      dueDate: now,
      status: 'OPEN',
    },
    {
      id: 'mnt_2',
      gymId: DEFAULT_GYM_ID,
      title: 'Whey Isolate 2kg stock below 4 tubs',
      category: 'STOCK',
      severity: 'MEDIUM',
      dueDate: ahead(2),
      status: 'OPEN',
    },
    {
      id: 'mnt_3',
      gymId: DEFAULT_GYM_ID,
      title: 'Locker room AC filter cleaning',
      category: 'FACILITY',
      severity: 'LOW',
      dueDate: ahead(4),
      status: 'OPEN',
    }
  );

  announcements.push(
    {
      id: 'ann_1',
      gymId: DEFAULT_GYM_ID,
      title: 'Sunday Deep Cleaning & Cable Inspection',
      message: 'Main floor closes at 2:00 PM this Sunday for quarterly equipment servicing.',
      priority: 'WARNING',
      authorName: 'Rahul Sharma',
      createdAt: ago(1),
    },
    {
      id: 'ann_2',
      gymId: DEFAULT_GYM_ID,
      title: 'December Transformation Challenge',
      message: 'Remind active quarterly/annual members to register at reception before 20 Dec.',
      priority: 'INFO',
      authorName: 'Karan Kapoor',
      createdAt: ago(3),
    }
  );
}

let dbDashboardPersistTimer: NodeJS.Timeout | null = null;

function buildDashboardPayload() {
  return {
    settings: Array.from(settingsMap.entries()),
    enquiries,
    trainers,
    expenses,
    maintenanceAlerts,
    announcements,
    renewals,
    memberExtras: Array.from(memberExtrasMap.entries()),
  };
}

function applyDashboardPayload(raw: any): boolean {
  if (!raw || typeof raw !== 'object') return false;
  if (Array.isArray(raw.settings)) {
    settingsMap.clear();
    for (const [k, v] of raw.settings) {
      settingsMap.set(k, { ...v, updatedAt: v.updatedAt ? new Date(v.updatedAt) : new Date() });
    }
  }
  if (Array.isArray(raw.enquiries)) {
    enquiries.length = 0;
    for (const e of raw.enquiries) {
      enquiries.push({
        ...e,
        followUpDate: e.followUpDate ? new Date(e.followUpDate) : null,
        createdAt: e.createdAt ? new Date(e.createdAt) : new Date(),
        updatedAt: e.updatedAt ? new Date(e.updatedAt) : new Date(),
      });
    }
  }
  if (Array.isArray(raw.trainers)) {
    trainers.length = 0;
    for (const t of raw.trainers) {
      trainers.push({
        ...t,
        joiningDate: t.joiningDate ? new Date(t.joiningDate) : new Date(),
        createdAt: t.createdAt ? new Date(t.createdAt) : new Date(),
        updatedAt: t.updatedAt ? new Date(t.updatedAt) : new Date(),
        payouts: Array.isArray(t.payouts)
          ? t.payouts.map((p: TrainerPayout) => ({ ...p, paidAt: p.paidAt ? new Date(p.paidAt) : new Date() }))
          : [],
      });
    }
  }
  if (Array.isArray(raw.expenses)) {
    expenses.length = 0;
    for (const x of raw.expenses) {
      expenses.push({ ...x, date: x.date ? new Date(x.date) : new Date() });
    }
  }
  if (Array.isArray(raw.maintenanceAlerts)) {
    maintenanceAlerts.length = 0;
    for (const m of raw.maintenanceAlerts) {
      maintenanceAlerts.push({ ...m, dueDate: m.dueDate ? new Date(m.dueDate) : new Date() });
    }
  }
  if (Array.isArray(raw.announcements)) {
    announcements.length = 0;
    for (const a of raw.announcements) {
      announcements.push({ ...a, createdAt: a.createdAt ? new Date(a.createdAt) : new Date() });
    }
  }
  if (Array.isArray(raw.renewals)) {
    renewals.length = 0;
    for (const r of raw.renewals) {
      renewals.push({
        ...r,
        startDate: r.startDate ? new Date(r.startDate) : new Date(),
        endDate: r.endDate ? new Date(r.endDate) : new Date(),
        createdAt: r.createdAt ? new Date(r.createdAt) : new Date(),
      });
    }
  }
  if (Array.isArray(raw.memberExtras)) {
    memberExtrasMap.clear();
    for (const [k, v] of raw.memberExtras) {
      memberExtrasMap.set(k, v);
    }
  }
  return true;
}

function persistDashboardState(): void {
  if (isDevDashboardPersistEnabled()) {
    try {
      fs.writeFileSync(DEV_DASHBOARD_FILE, JSON.stringify(buildDashboardPayload()), 'utf8');
    } catch {
      // Ignore dev dashboard write errors
    }
  }
  if (isDbMode()) {
    if (dbDashboardPersistTimer) clearTimeout(dbDashboardPersistTimer);
    dbDashboardPersistTimer = setTimeout(() => {
      const payload = JSON.parse(JSON.stringify(buildDashboardPayload()));
      void prisma.systemSettingsStore
        .upsert({
          where: { key: 'store:dashboard' },
          create: { key: 'store:dashboard', valueJson: payload },
          update: { valueJson: payload },
        })
        .catch((err) => {
          console.error('[GYM OS DashboardStore] Failed to persist state to DB:', err);
        });
    }, 100);
  }
}

function hydrateDashboardState(): boolean {
  if (!isDevDashboardPersistEnabled()) return false;
  try {
    if (!fs.existsSync(DEV_DASHBOARD_FILE)) return false;
    const raw = JSON.parse(fs.readFileSync(DEV_DASHBOARD_FILE, 'utf8'));
    return applyDashboardPayload(raw);
  } catch {
    return false;
  }
}

export async function hydrateDashboardStoreFromDb(): Promise<void> {
  if (!isDbMode()) return;
  try {
    const row = await prisma.systemSettingsStore.findUnique({ where: { key: 'store:dashboard' } });
    if (row?.valueJson) {
      applyDashboardPayload(row.valueJson);
    } else {
      // First-time DB mode: clear any dev-only seed items so production starts clean
      enquiries.length = 0;
      trainers.length = 0;
      expenses.length = 0;
      maintenanceAlerts.length = 0;
      announcements.length = 0;
      renewals.length = 0;
    }
  } catch (err) {
    console.warn('[DashboardStore] DB hydration skipped/failed:', err instanceof Error ? err.message : err);
  }
}

if (!hydrateDashboardState()) {
  seedOperationalStore();
  persistDashboardState();
}

export function getGymSettings(gymId: string): DashboardSettings {
  const existing = settingsMap.get(gymId);
  if (existing) return existing;
  const created: DashboardSettings = {
    gymId,
    expiringSoonDays: 7,
    expiredLookbackDays: 7,
    inactiveDays: 14,
    showMaintenanceAlerts: true,
    autoWhatsappBeforeExpiry: true,
    autoWhatsappOnExpiry: true,
    autoWhatsappDues: false,
    updatedAt: new Date(),
  };
  settingsMap.set(gymId, created);
  return created;
}

export function updateGymSettings(
  gymId: string,
  patch: Partial<Omit<DashboardSettings, 'gymId' | 'updatedAt'>>
): DashboardSettings {
  const current = getGymSettings(gymId);
  const updated: DashboardSettings = {
    ...current,
    ...patch,
    updatedAt: new Date(),
  };
  settingsMap.set(gymId, updated);
  persistDashboardState();
  return updated;
}

export function listEnquiries(gymId: string, status?: EnquiryStatus): EnquiryRecord[] {
  return enquiries
    .filter((e) => e.gymId === gymId && (!status || e.status === status))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export function createEnquiry(
  gymId: string,
  data: {
    fullName: string;
    phone: string;
    email?: string | null;
    source: EnquirySource;
    status?: EnquiryStatus;
    interestedPlan?: string | null;
    followUpDate?: Date | null;
    notes?: string | null;
    assignedTo?: string | null;
  }
): EnquiryRecord {
  const now = new Date();
  const record: EnquiryRecord = {
    id: `enq_${crypto.randomBytes(6).toString('hex')}`,
    gymId,
    fullName: data.fullName,
    phone: data.phone,
    email: data.email ?? null,
    source: data.source,
    status: data.status ?? 'NEW',
    interestedPlan: data.interestedPlan ?? null,
    followUpDate: data.followUpDate ?? null,
    notes: data.notes ?? null,
    assignedTo: data.assignedTo ?? null,
    createdAt: now,
    updatedAt: now,
  };
  enquiries.unshift(record);
  persistDashboardState();
  return record;
}

export function updateEnquiry(
  gymId: string,
  id: string,
  patch: Partial<Omit<EnquiryRecord, 'id' | 'gymId' | 'createdAt' | 'updatedAt'>>
): EnquiryRecord | null {
  const idx = enquiries.findIndex((e) => e.id === id && e.gymId === gymId);
  if (idx === -1) return null;
  enquiries[idx] = {
    ...enquiries[idx],
    ...patch,
    updatedAt: new Date(),
  };
  persistDashboardState();
  return enquiries[idx];
}

// Trainers CRUD & Payouts
export function listTrainers(gymId: string): TrainerRecord[] {
  return trainers
    .filter((t) => t.gymId === gymId)
    .sort((a, b) => (a.status === b.status ? a.fullName.localeCompare(b.fullName) : a.status === 'ACTIVE' ? -1 : 1));
}

export function findTrainerById(gymId: string, id: string): TrainerRecord | undefined {
  return trainers.find((t) => t.id === id && t.gymId === gymId);
}

export function createTrainer(
  gymId: string,
  data: Omit<TrainerRecord, 'id' | 'gymId' | 'payouts' | 'createdAt' | 'updatedAt'>
): TrainerRecord {
  const now = new Date();
  const record: TrainerRecord = {
    id: `trn_${crypto.randomBytes(6).toString('hex')}`,
    gymId,
    ...data,
    payouts: [],
    createdAt: now,
    updatedAt: now,
  };
  trainers.push(record);
  persistDashboardState();
  return record;
}

export function updateTrainer(
  gymId: string,
  id: string,
  patch: Partial<Omit<TrainerRecord, 'id' | 'gymId' | 'payouts' | 'createdAt' | 'updatedAt'>>
): TrainerRecord | null {
  const idx = trainers.findIndex((t) => t.id === id && t.gymId === gymId);
  if (idx === -1) return null;
  trainers[idx] = {
    ...trainers[idx],
    ...patch,
    updatedAt: new Date(),
  };
  persistDashboardState();
  return trainers[idx];
}

export function recordTrainerPayout(
  gymId: string,
  trainerId: string,
  data: { amount: number; paidAt?: Date; mode: string; note?: string | null }
): { trainer: TrainerRecord; payout: TrainerPayout; expense: ExpenseRecord } | null {
  const trainer = findTrainerById(gymId, trainerId);
  if (!trainer) return null;

  const paidAt = data.paidAt ?? new Date();
  const payout: TrainerPayout = {
    id: `pay_trn_${crypto.randomBytes(5).toString('hex')}`,
    amount: data.amount,
    paidAt,
    mode: data.mode,
    note: data.note ?? null,
  };
  trainer.payouts.unshift(payout);
  trainer.updatedAt = new Date();

  const expense = createExpense(gymId, {
    category: 'Salary',
    amount: data.amount,
    date: paidAt,
    notes: `Trainer payout: ${trainer.fullName}${data.note ? ` (${data.note})` : ''}`,
    referenceId: payout.id,
  });

  return { trainer, payout, expense };
}

// Expenses
export function listExpenses(gymId: string, from?: Date, to?: Date, category?: string): ExpenseRecord[] {
  return expenses
    .filter((e) => {
      if (e.gymId !== gymId) return false;
      if (from && e.date.getTime() < from.getTime()) return false;
      if (to && e.date.getTime() > to.getTime()) return false;
      if (category && e.category.toLowerCase() !== category.toLowerCase()) return false;
      return true;
    })
    .sort((a, b) => b.date.getTime() - a.date.getTime());
}

export function createExpense(
  gymId: string,
  data: { category: string; amount: number; date?: Date; notes?: string; referenceId?: string | null }
): ExpenseRecord {
  const item: ExpenseRecord = {
    id: `exp_${crypto.randomBytes(6).toString('hex')}`,
    gymId,
    category: data.category,
    amount: data.amount,
    date: data.date ?? new Date(),
    notes: data.notes ?? '',
    referenceId: data.referenceId ?? null,
  };
  expenses.unshift(item);
  persistDashboardState();
  return item;
}

export function listMaintenanceAlerts(gymId: string): MaintenanceAlert[] {
  return maintenanceAlerts.filter((m) => m.gymId === gymId && m.status === 'OPEN');
}

export function listAnnouncements(gymId: string): StaffAnnouncement[] {
  return announcements
    .filter((a) => a.gymId === gymId)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export function createAnnouncement(
  gymId: string,
  data: {
    title: string;
    message: string;
    priority?: 'INFO' | 'WARNING' | 'URGENT';
    authorName: string;
  }
): StaffAnnouncement {
  const item: StaffAnnouncement = {
    id: `ann_${crypto.randomBytes(6).toString('hex')}`,
    gymId,
    title: data.title,
    message: data.message,
    priority: data.priority ?? 'INFO',
    authorName: data.authorName,
    createdAt: new Date(),
  };
  announcements.unshift(item);
  persistDashboardState();
  return item;
}

// Renewals & Member Extras
export function addRenewalRecord(record: Omit<RenewalRecord, 'id' | 'createdAt'>): RenewalRecord {
  const item: RenewalRecord = {
    id: `ren_${crypto.randomBytes(6).toString('hex')}`,
    createdAt: new Date(),
    ...record,
  };
  renewals.unshift(item);
  persistDashboardState();
  return item;
}

export function listRenewalsForMember(gymId: string, memberId: string): RenewalRecord[] {
  return renewals
    .filter((r) => r.gymId === gymId && r.memberId === memberId)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export function listRenewalsForGym(gymId: string): RenewalRecord[] {
  return renewals.filter((r) => r.gymId === gymId);
}

export function setMemberExtras(memberId: string, extras: Partial<MemberExtras>): MemberExtras {
  const current = memberExtrasMap.get(memberId) ?? {
    trainerId: null,
    emergencyContactRelation: null,
  };
  const updated: MemberExtras = {
    trainerId: extras.trainerId !== undefined ? extras.trainerId : current.trainerId,
    emergencyContactRelation:
      extras.emergencyContactRelation !== undefined
        ? extras.emergencyContactRelation
        : current.emergencyContactRelation,
  };
  memberExtrasMap.set(memberId, updated);
  persistDashboardState();
  return updated;
}

export function getMemberExtras(memberId: string): MemberExtras {
  return (
    memberExtrasMap.get(memberId) ?? {
      trainerId: null,
      emergencyContactRelation: null,
    }
  );
}

export function listMemberIdsForTrainer(trainerId: string): string[] {
  const ids: string[] = [];
  for (const [memberId, extras] of memberExtrasMap.entries()) {
    if (extras.trainerId === trainerId) ids.push(memberId);
  }
  return ids;
}

export function purgeGymFromDashboardStore(gymId: string, memberIds?: string[]): void {
  settingsMap.delete(gymId);
  const gymTrainerIds = new Set(trainers.filter((t) => t.gymId === gymId).map((t) => t.id));
  const gymMemberIds = new Set(renewals.filter((r) => r.gymId === gymId).map((r) => r.memberId));
  for (const id of memberIds ?? []) gymMemberIds.add(id);
  for (const [memberId, extras] of memberExtrasMap.entries()) {
    if (gymMemberIds.has(memberId) || (extras.trainerId && gymTrainerIds.has(extras.trainerId))) {
      memberExtrasMap.delete(memberId);
    }
  }
  const filterInPlace = <T extends { gymId: string }>(arr: T[]) => {
    for (let i = arr.length - 1; i >= 0; i--) {
      if (arr[i].gymId === gymId) arr.splice(i, 1);
    }
  };
  filterInPlace(enquiries);
  filterInPlace(trainers);
  filterInPlace(expenses);
  filterInPlace(maintenanceAlerts);
  filterInPlace(announcements);
  filterInPlace(renewals);
}
