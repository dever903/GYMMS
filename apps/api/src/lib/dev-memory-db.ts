import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { addIstDays, getIstDateParts, getIstDayBounds } from '../utils/ist-date';
import { addRenewalRecord, setMemberExtras } from './dashboard-store';

const DEV_DB_FILE = path.resolve(process.cwd(), '.dev-db-state.json');
const DATE_FIELDS = new Set([
  'createdAt',
  'updatedAt',
  'joinedAt',
  'dateOfBirth',
  'startDate',
  'endDate',
  'issuedAt',
  'dueDate',
  'paidAt',
  'expiresAt',
  'consumedAt',
  'revokedAt',
  'lastLoginAt',
  'checkInAt',
  'checkOutAt',
]);

function isDevDbPersistEnabled(): boolean {
  return (
    !process.env.VITEST &&
    process.env.NODE_ENV === 'development' &&
    process.env.DEV_IN_MEMORY_DB === 'true'
  );
}

type Row = Record<string, any>;

type TableName =
  | 'gym'
  | 'branch'
  | 'user'
  | 'refreshToken'
  | 'emailOtp'
  | 'auditLog'
  | 'member'
  | 'membershipPlan'
  | 'memberMembership'
  | 'attendance'
  | 'invoice'
  | 'payment';

interface RelationDef {
  table: TableName;
  type: 'one' | 'many';
  localKey: string;
  foreignKey: string;
}

const RELATIONS: Record<TableName, Record<string, RelationDef>> = {
  gym: {
    branches: { table: 'branch', type: 'many', localKey: 'id', foreignKey: 'gymId' },
    users: { table: 'user', type: 'many', localKey: 'id', foreignKey: 'gymId' },
    members: { table: 'member', type: 'many', localKey: 'id', foreignKey: 'gymId' },
  },
  branch: {
    gym: { table: 'gym', type: 'one', localKey: 'gymId', foreignKey: 'id' },
    users: { table: 'user', type: 'many', localKey: 'id', foreignKey: 'branchId' },
    members: { table: 'member', type: 'many', localKey: 'id', foreignKey: 'branchId' },
  },
  user: {
    gym: { table: 'gym', type: 'one', localKey: 'gymId', foreignKey: 'id' },
    branch: { table: 'branch', type: 'one', localKey: 'branchId', foreignKey: 'id' },
    memberProfile: { table: 'member', type: 'one', localKey: 'id', foreignKey: 'userId' },
  },
  refreshToken: {
    gym: { table: 'gym', type: 'one', localKey: 'gymId', foreignKey: 'id' },
    user: { table: 'user', type: 'one', localKey: 'userId', foreignKey: 'id' },
  },
  emailOtp: {
    gym: { table: 'gym', type: 'one', localKey: 'gymId', foreignKey: 'id' },
    user: { table: 'user', type: 'one', localKey: 'userId', foreignKey: 'id' },
  },
  auditLog: {
    gym: { table: 'gym', type: 'one', localKey: 'gymId', foreignKey: 'id' },
    branch: { table: 'branch', type: 'one', localKey: 'branchId', foreignKey: 'id' },
    actor: { table: 'user', type: 'one', localKey: 'actorUserId', foreignKey: 'id' },
  },
  member: {
    gym: { table: 'gym', type: 'one', localKey: 'gymId', foreignKey: 'id' },
    branch: { table: 'branch', type: 'one', localKey: 'branchId', foreignKey: 'id' },
    user: { table: 'user', type: 'one', localKey: 'userId', foreignKey: 'id' },
    memberships: { table: 'memberMembership', type: 'many', localKey: 'id', foreignKey: 'memberId' },
    attendances: { table: 'attendance', type: 'many', localKey: 'id', foreignKey: 'memberId' },
    invoices: { table: 'invoice', type: 'many', localKey: 'id', foreignKey: 'memberId' },
    payments: { table: 'payment', type: 'many', localKey: 'id', foreignKey: 'memberId' },
  },
  membershipPlan: {
    gym: { table: 'gym', type: 'one', localKey: 'gymId', foreignKey: 'id' },
    branch: { table: 'branch', type: 'one', localKey: 'branchId', foreignKey: 'id' },
    memberships: { table: 'memberMembership', type: 'many', localKey: 'id', foreignKey: 'planId' },
  },
  memberMembership: {
    gym: { table: 'gym', type: 'one', localKey: 'gymId', foreignKey: 'id' },
    branch: { table: 'branch', type: 'one', localKey: 'branchId', foreignKey: 'id' },
    member: { table: 'member', type: 'one', localKey: 'memberId', foreignKey: 'id' },
    plan: { table: 'membershipPlan', type: 'one', localKey: 'planId', foreignKey: 'id' },
    attendances: { table: 'attendance', type: 'many', localKey: 'id', foreignKey: 'membershipId' },
    invoices: { table: 'invoice', type: 'many', localKey: 'id', foreignKey: 'membershipId' },
  },
  attendance: {
    gym: { table: 'gym', type: 'one', localKey: 'gymId', foreignKey: 'id' },
    branch: { table: 'branch', type: 'one', localKey: 'branchId', foreignKey: 'id' },
    member: { table: 'member', type: 'one', localKey: 'memberId', foreignKey: 'id' },
    membership: { table: 'memberMembership', type: 'one', localKey: 'membershipId', foreignKey: 'id' },
    checkedInBy: { table: 'user', type: 'one', localKey: 'checkedInByUserId', foreignKey: 'id' },
  },
  invoice: {
    gym: { table: 'gym', type: 'one', localKey: 'gymId', foreignKey: 'id' },
    branch: { table: 'branch', type: 'one', localKey: 'branchId', foreignKey: 'id' },
    member: { table: 'member', type: 'one', localKey: 'memberId', foreignKey: 'id' },
    membership: { table: 'memberMembership', type: 'one', localKey: 'membershipId', foreignKey: 'id' },
    payments: { table: 'payment', type: 'many', localKey: 'id', foreignKey: 'invoiceId' },
  },
  payment: {
    gym: { table: 'gym', type: 'one', localKey: 'gymId', foreignKey: 'id' },
    branch: { table: 'branch', type: 'one', localKey: 'branchId', foreignKey: 'id' },
    member: { table: 'member', type: 'one', localKey: 'memberId', foreignKey: 'id' },
    invoice: { table: 'invoice', type: 'one', localKey: 'invoiceId', foreignKey: 'id' },
    recordedBy: { table: 'user', type: 'one', localKey: 'recordedByUserId', foreignKey: 'id' },
  },
};

function hashPasswordSync(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64);
  return `${salt}:${derived.toString('hex')}`;
}

function cuid(): string {
  return `dev_${crypto.randomBytes(10).toString('hex')}`;
}

function toComparable(val: unknown): number | string {
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'number') return val;
  if (typeof val === 'string') return val;
  return String(val ?? '');
}

function matchesCondition(actual: unknown, cond: unknown): boolean {
  if (cond === undefined) return true;
  if (cond === null) return actual === null || actual === undefined;

  if (typeof cond === 'object' && !(cond instanceof Date) && !Array.isArray(cond)) {
    const obj = cond as Record<string, any>;
    if ('in' in obj && Array.isArray(obj.in)) {
      if (!obj.in.includes(actual)) return false;
    }
    if ('notIn' in obj && Array.isArray(obj.notIn)) {
      if (obj.notIn.includes(actual)) return false;
    }
    if ('not' in obj) {
      if (actual === obj.not) return false;
    }
    if ('contains' in obj && typeof obj.contains === 'string') {
      if (actual === null || actual === undefined) return false;
      const hay = String(actual);
      const needle = obj.contains;
      if (obj.mode === 'insensitive') {
        if (!hay.toLowerCase().includes(needle.toLowerCase())) return false;
      } else {
        if (!hay.includes(needle)) return false;
      }
    }
    if ('gte' in obj && obj.gte !== undefined) {
      if (actual === null || actual === undefined) return false;
      if (toComparable(actual) < toComparable(obj.gte)) return false;
    }
    if ('gt' in obj && obj.gt !== undefined) {
      if (actual === null || actual === undefined) return false;
      if (toComparable(actual) <= toComparable(obj.gt)) return false;
    }
    if ('lte' in obj && obj.lte !== undefined) {
      if (actual === null || actual === undefined) return false;
      if (toComparable(actual) > toComparable(obj.lte)) return false;
    }
    if ('lt' in obj && obj.lt !== undefined) {
      if (actual === null || actual === undefined) return false;
      if (toComparable(actual) >= toComparable(obj.lt)) return false;
    }
    return true;
  }

  if (actual instanceof Date && cond instanceof Date) {
    return actual.getTime() === cond.getTime();
  }
  return actual === cond;
}

function matchesWhere(row: Row, where?: Row): boolean {
  if (!where) return true;

  for (const [key, value] of Object.entries(where)) {
    if (value === undefined) continue;
    if (key === 'OR' && Array.isArray(value)) {
      if (!value.some((sub) => matchesWhere(row, sub))) return false;
      continue;
    }
    if (key === 'AND' && Array.isArray(value)) {
      if (!value.every((sub) => matchesWhere(row, sub))) return false;
      continue;
    }
    if (key === 'NOT') {
      const notList = Array.isArray(value) ? value : [value];
      if (notList.some((sub) => matchesWhere(row, sub))) return false;
      continue;
    }
    if (!matchesCondition(row[key], value)) {
      return false;
    }
  }
  return true;
}

function sortRows(rows: Row[], orderBy?: Row | Row[]): Row[] {
  if (!orderBy) return rows;
  const list = Array.isArray(orderBy) ? orderBy : [orderBy];
  return [...rows].sort((a, b) => {
    for (const item of list) {
      const [field, dir] = Object.entries(item)[0] ?? [];
      if (!field) continue;
      const av = toComparable(a[field]);
      const bv = toComparable(b[field]);
      if (av < bv) return dir === 'desc' ? 1 : -1;
      if (av > bv) return dir === 'desc' ? -1 : 1;
    }
    return 0;
  });
}

export function createDevMemoryDb() {
  const tables: Record<TableName, Row[]> = {
    gym: [],
    branch: [],
    user: [],
    refreshToken: [],
    emailOtp: [],
    auditLog: [],
    member: [],
    membershipPlan: [],
    memberMembership: [],
    attendance: [],
    invoice: [],
    payment: [],
  };

  function seed() {
    const now = new Date();
    const dayMs = 24 * 60 * 60 * 1000;
    const daysAgo = (d: number) => new Date(now.getTime() - d * dayMs);
    const daysAhead = (d: number) => new Date(now.getTime() + d * dayMs);

    const gymId = 'dev_gym_ironpulse';
    const mainBranchId = 'dev_branch_main';
    const korBranchId = 'dev_branch_kor';

    tables.gym.push({
      id: gymId,
      name: 'IronPulse Fitness',
      slug: 'ironpulse-fitness',
      gymCode: '482910',
      email: 'hello@ironpulse.local',
      phone: '+91-9876543210',
      address: '100 Feet Road, Indiranagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'IN',
      gstNumber: '29AABCI1234F1Z5',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
      status: 'ACTIVE',
      createdAt: daysAgo(90),
      updatedAt: now,
    });

    tables.branch.push(
      {
        id: mainBranchId,
        gymId,
        name: 'Indiranagar Flagship',
        code: 'MAIN',
        address: '100 Feet Road, Indiranagar',
        city: 'Bengaluru',
        phone: '+91-9876543210',
        isMain: true,
        isActive: true,
        createdAt: daysAgo(90),
        updatedAt: now,
      },
      {
        id: korBranchId,
        gymId,
        name: 'Koramangala Studio',
        code: 'KOR',
        address: '80 Feet Road, Koramangala',
        city: 'Bengaluru',
        phone: '+91-9876543211',
        isMain: false,
        isActive: true,
        createdAt: daysAgo(60),
        updatedAt: now,
      }
    );

    const demoPassHash = hashPasswordSync('Demo@1234');
    const pkPassHash = hashPasswordSync('pk123');
    const superPassHash = hashPasswordSync('super123');
    const rahulPassHash = hashPasswordSync('rahul123');

    const ownerUserId = 'dev_user_owner';
    const memberUserId = 'dev_user_member';

    tables.user.push(
      {
        id: 'dev_user_pk_admin',
        gymId: null,
        branchId: null,
        email: 'pk@gmail.com',
        passwordHash: pkPassHash,
        fullName: 'PK Super Admin',
        phone: '+91-9000000001',
        role: 'SUPER_ADMIN',
        isEmailVerified: true,
        isActive: true,
        lastLoginAt: null,
        createdAt: daysAgo(90),
        updatedAt: now,
      },
      {
        id: 'dev_user_super_admin',
        gymId: null,
        branchId: null,
        email: 'super@gmail.com',
        passwordHash: superPassHash,
        fullName: 'Super Admin',
        phone: '+91-9000000002',
        role: 'SUPER_ADMIN',
        isEmailVerified: true,
        isActive: true,
        lastLoginAt: null,
        createdAt: daysAgo(90),
        updatedAt: now,
      },
      {
        id: 'dev_user_rahul_owner',
        gymId,
        branchId: mainBranchId,
        email: 'rahul@gmail.com',
        passwordHash: rahulPassHash,
        fullName: 'Rahul Sharma',
        phone: '+91-9876543299',
        role: 'GYM_OWNER',
        isEmailVerified: true,
        isActive: true,
        lastLoginAt: null,
        createdAt: daysAgo(90),
        updatedAt: now,
      },
      {
        id: ownerUserId,
        gymId,
        branchId: mainBranchId,
        email: 'owner@ironpulse.local',
        passwordHash: demoPassHash,
        fullName: 'Vikramaditya Rao',
        phone: '+91-9876543210',
        role: 'GYM_OWNER',
        isEmailVerified: true,
        isActive: true,
        lastLoginAt: null,
        createdAt: daysAgo(90),
        updatedAt: now,
      },
      {
        id: 'dev_user_manager',
        gymId,
        branchId: mainBranchId,
        email: 'manager@ironpulse.local',
        passwordHash: demoPassHash,
        fullName: 'Karan Kapoor',
        phone: '+91-9876543212',
        role: 'BRANCH_MANAGER',
        isEmailVerified: true,
        isActive: true,
        lastLoginAt: null,
        createdAt: daysAgo(80),
        updatedAt: now,
      },
      {
        id: 'dev_user_reception',
        gymId,
        branchId: mainBranchId,
        email: 'reception@ironpulse.local',
        passwordHash: demoPassHash,
        fullName: 'Meera Iyer',
        phone: '+91-9876543213',
        role: 'RECEPTIONIST',
        isEmailVerified: true,
        isActive: true,
        lastLoginAt: null,
        createdAt: daysAgo(75),
        updatedAt: now,
      },
      {
        id: 'dev_user_trainer',
        gymId,
        branchId: mainBranchId,
        email: 'trainer@ironpulse.local',
        passwordHash: demoPassHash,
        fullName: 'Siddharth Singh',
        phone: '+91-9876543214',
        role: 'TRAINER',
        isEmailVerified: true,
        isActive: true,
        lastLoginAt: null,
        createdAt: daysAgo(70),
        updatedAt: now,
      },
      {
        id: 'dev_user_accounts',
        gymId,
        branchId: mainBranchId,
        email: 'accounts@ironpulse.local',
        passwordHash: demoPassHash,
        fullName: 'Ananya Deshmukh',
        phone: '+91-9876543215',
        role: 'ACCOUNTANT',
        isEmailVerified: true,
        isActive: true,
        lastLoginAt: null,
        createdAt: daysAgo(70),
        updatedAt: now,
      },
      {
        id: memberUserId,
        gymId,
        branchId: mainBranchId,
        email: 'arjun.member@ironpulse.local',
        passwordHash: demoPassHash,
        fullName: 'Arjun Mehta',
        phone: '+91-9811112222',
        role: 'MEMBER',
        isEmailVerified: true,
        isActive: true,
        lastLoginAt: null,
        createdAt: daysAgo(45),
        updatedAt: now,
      }
    );

    const planMonthlyId = 'dev_plan_monthly';
    const planQuarterlyId = 'dev_plan_quarterly';
    const planHalfYearlyId = 'dev_plan_half_yearly';
    const planAnnualId = 'dev_plan_annual';
    const planPtId = 'dev_plan_pt';

    tables.membershipPlan.push(
      {
        id: planMonthlyId,
        gymId,
        branchId: null,
        name: 'Monthly Pro',
        description: 'Full gym floor + cardio + locker access for 30 days',
        planType: 'MONTHLY',
        durationDays: 30,
        sessionLimit: null,
        price: 2500,
        gstRate: 18,
        isActive: true,
        createdAt: daysAgo(85),
        updatedAt: now,
      },
      {
        id: planQuarterlyId,
        gymId,
        branchId: null,
        name: 'Quarterly Transform',
        description: '90-day strength + group classes + 1 body composition scan',
        planType: 'QUARTERLY',
        durationDays: 90,
        sessionLimit: null,
        price: 6500,
        gstRate: 18,
        isActive: true,
        createdAt: daysAgo(85),
        updatedAt: now,
      },
      {
        id: planHalfYearlyId,
        gymId,
        branchId: null,
        name: 'Half-Yearly Peak',
        description: '180-day full access + 2 diet consultations',
        planType: 'HALF_YEARLY',
        durationDays: 180,
        sessionLimit: null,
        price: 12000,
        gstRate: 18,
        isActive: true,
        createdAt: daysAgo(85),
        updatedAt: now,
      },
      {
        id: planAnnualId,
        gymId,
        branchId: null,
        name: 'Annual Elite',
        description: 'All-branch access for 365 days with freeze privileges',
        planType: 'ANNUAL',
        durationDays: 365,
        sessionLimit: null,
        price: 22000,
        gstRate: 18,
        isActive: true,
        createdAt: daysAgo(85),
        updatedAt: now,
      },
      {
        id: planPtId,
        gymId,
        branchId: mainBranchId,
        name: 'PT 12 Sessions',
        description: '1-on-1 Personal Training pack (12 sessions)',
        planType: 'SESSION_BASED',
        durationDays: 60,
        sessionLimit: 12,
        price: 12000,
        gstRate: 18,
        isActive: true,
        createdAt: daysAgo(60),
        updatedAt: now,
      }
    );

    const istToday = getIstDayBounds(now);
    const istTodayParts = getIstDateParts(now);
    const bdayToday = new Date(Date.UTC(1995, istTodayParts.month - 1, istTodayParts.day));
    const bdayPlus2Parts = getIstDateParts(addIstDays(now, 2));
    const bdayPlus2 = new Date(Date.UTC(1993, bdayPlus2Parts.month - 1, bdayPlus2Parts.day));
    const bdayPlus4Parts = getIstDateParts(addIstDays(now, 4));
    const bdayPlus4 = new Date(Date.UTC(1997, bdayPlus4Parts.month - 1, bdayPlus4Parts.day));

    const memberSpecs: Array<{
      id: string;
      code: string;
      name: string;
      phone: string;
      email: string | null;
      gender: 'MALE' | 'FEMALE';
      branchId: string;
      userId?: string | null;
      status: 'ACTIVE' | 'FROZEN' | 'EXPIRED';
      joinedDaysAgo: number;
      planId: string;
      planPrice: number;
      msStatus: 'ACTIVE' | 'FROZEN' | 'EXPIRED';
      startDaysAgo: number;
      endOffsetDays: number; // 0 = today IST
      dob?: Date | null;
      dueAmount?: number;
      paidAmount?: number;
      payMethod?: 'UPI' | 'CARD' | 'CASH' | 'BANK_TRANSFER' | 'ONLINE';
      lastAttDaysAgo?: number;
    }> = [
      { id: 'dev_mem_arjun', code: 'GYM-0001', name: 'Arjun Mehta', phone: '+91-9811112222', email: 'arjun.member@ironpulse.local', gender: 'MALE', branchId: mainBranchId, userId: memberUserId, status: 'ACTIVE', joinedDaysAgo: 45, planId: planQuarterlyId, planPrice: 6500, msStatus: 'ACTIVE', startDaysAgo: 45, endOffsetDays: 45, dob: bdayToday, paidAmount: 7670, dueAmount: 0, payMethod: 'UPI' },
      { id: 'dev_mem_priya', code: 'GYM-0002', name: 'Priya Sharma', phone: '+91-9822223333', email: 'priya.sharma@example.com', gender: 'FEMALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 27, planId: planMonthlyId, planPrice: 2500, msStatus: 'ACTIVE', startDaysAgo: 27, endOffsetDays: 3, dob: bdayPlus2, paidAmount: 2950, dueAmount: 0, payMethod: 'CARD' },
      { id: 'dev_mem_rohan', code: 'GYM-0003', name: 'Rohan Verma', phone: '+91-9833334444', email: 'rohan.verma@example.com', gender: 'MALE', branchId: korBranchId, status: 'ACTIVE', joinedDaysAgo: 15, planId: planAnnualId, planPrice: 22000, msStatus: 'ACTIVE', startDaysAgo: 15, endOffsetDays: 350, paidAmount: 15000, dueAmount: 8600, payMethod: 'BANK_TRANSFER' },
      { id: 'dev_mem_sneha', code: 'GYM-0004', name: 'Sneha Nair', phone: '+91-9844445555', email: 'sneha.nair@example.com', gender: 'FEMALE', branchId: mainBranchId, status: 'FROZEN', joinedDaysAgo: 40, planId: planQuarterlyId, planPrice: 6500, msStatus: 'FROZEN', startDaysAgo: 40, endOffsetDays: 50, paidAmount: 7670, dueAmount: 0, payMethod: 'UPI' },
      { id: 'dev_mem_vikram', code: 'GYM-0005', name: 'Vikram Singh', phone: '+91-9855556666', email: 'vikram.singh@example.com', gender: 'MALE', branchId: mainBranchId, status: 'EXPIRED', joinedDaysAgo: 50, planId: planMonthlyId, planPrice: 2500, msStatus: 'EXPIRED', startDaysAgo: 50, endOffsetDays: -5, paidAmount: 2950, dueAmount: 0, payMethod: 'CASH' },
      // Expiring today (IST)
      { id: 'dev_mem_06', code: 'GYM-0006', name: 'Anjali Deshmukh', phone: '+91-9860000006', email: 'anjali.d@example.com', gender: 'FEMALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 30, planId: planMonthlyId, planPrice: 2500, msStatus: 'ACTIVE', startDaysAgo: 30, endOffsetDays: 0, dob: bdayToday, paidAmount: 2950, dueAmount: 0, payMethod: 'UPI' },
      { id: 'dev_mem_07', code: 'GYM-0007', name: 'Karthik Subramanian', phone: '+91-9860000007', email: 'karthik.s@example.com', gender: 'MALE', branchId: korBranchId, status: 'ACTIVE', joinedDaysAgo: 90, planId: planQuarterlyId, planPrice: 6500, msStatus: 'ACTIVE', startDaysAgo: 90, endOffsetDays: 0, paidAmount: 6000, dueAmount: 1670, payMethod: 'CARD' },
      // Today's new registrations
      { id: 'dev_mem_08', code: 'GYM-0008', name: 'Ishaan Malhotra', phone: '+91-9860000008', email: 'ishaan.m@example.com', gender: 'MALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 0, planId: planQuarterlyId, planPrice: 6500, msStatus: 'ACTIVE', startDaysAgo: 0, endOffsetDays: 90, paidAmount: 7670, dueAmount: 0, payMethod: 'UPI' },
      { id: 'dev_mem_09', code: 'GYM-0009', name: 'Divya Krishnan', phone: '+91-9860000009', email: 'divya.k@example.com', gender: 'FEMALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 0, planId: planMonthlyId, planPrice: 2500, msStatus: 'ACTIVE', startDaysAgo: 0, endOffsetDays: 30, paidAmount: 1500, dueAmount: 1450, payMethod: 'CASH' },
      // Expiring soon (2-14 days)
      { id: 'dev_mem_10', code: 'GYM-0010', name: 'Nikhil Joshi', phone: '+91-9860000010', email: 'nikhil.j@example.com', gender: 'MALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 28, planId: planMonthlyId, planPrice: 2500, msStatus: 'ACTIVE', startDaysAgo: 28, endOffsetDays: 2, paidAmount: 2950, dueAmount: 0, payMethod: 'ONLINE' },
      { id: 'dev_mem_11', code: 'GYM-0011', name: 'Meenakshi Iyer', phone: '+91-9860000011', email: 'meenakshi.i@example.com', gender: 'FEMALE', branchId: korBranchId, status: 'ACTIVE', joinedDaysAgo: 25, planId: planMonthlyId, planPrice: 2500, msStatus: 'ACTIVE', startDaysAgo: 25, endOffsetDays: 5, dob: bdayPlus4, paidAmount: 2950, dueAmount: 0, payMethod: 'UPI' },
      { id: 'dev_mem_12', code: 'GYM-0012', name: 'Aditya Kulkarni', phone: '+91-9860000012', email: 'aditya.k@example.com', gender: 'MALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 54, planId: planPtId, planPrice: 12000, msStatus: 'ACTIVE', startDaysAgo: 54, endOffsetDays: 6, paidAmount: 10000, dueAmount: 4160, payMethod: 'CARD' },
      { id: 'dev_mem_13', code: 'GYM-0013', name: 'Shreya Chatterjee', phone: '+91-9860000013', email: 'shreya.c@example.com', gender: 'FEMALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 19, planId: planMonthlyId, planPrice: 2500, msStatus: 'ACTIVE', startDaysAgo: 19, endOffsetDays: 11, paidAmount: 2950, dueAmount: 0, payMethod: 'UPI' },
      { id: 'dev_mem_14', code: 'GYM-0014', name: 'Varun Reddy', phone: '+91-9860000014', email: 'varun.r@example.com', gender: 'MALE', branchId: korBranchId, status: 'ACTIVE', joinedDaysAgo: 165, planId: planHalfYearlyId, planPrice: 12000, msStatus: 'ACTIVE', startDaysAgo: 165, endOffsetDays: 15, paidAmount: 14160, dueAmount: 0, payMethod: 'BANK_TRANSFER' },
      { id: 'dev_mem_15', code: 'GYM-0015', name: 'Pooja Bansal', phone: '+91-9860000015', email: 'pooja.b@example.com', gender: 'FEMALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 8, planId: planMonthlyId, planPrice: 2500, msStatus: 'ACTIVE', startDaysAgo: 8, endOffsetDays: 22, paidAmount: 2950, dueAmount: 0, payMethod: 'UPI' },
      // Active members
      { id: 'dev_mem_16', code: 'GYM-0016', name: 'Manish Tiwari', phone: '+91-9860000016', email: 'manish.t@example.com', gender: 'MALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 40, planId: planQuarterlyId, planPrice: 6500, msStatus: 'ACTIVE', startDaysAgo: 40, endOffsetDays: 50, paidAmount: 7670, dueAmount: 0, payMethod: 'CARD' },
      { id: 'dev_mem_17', code: 'GYM-0017', name: 'Nandini Rao', phone: '+91-9860000017', email: 'nandini.r@example.com', gender: 'FEMALE', branchId: korBranchId, status: 'ACTIVE', joinedDaysAgo: 60, planId: planHalfYearlyId, planPrice: 12000, msStatus: 'ACTIVE', startDaysAgo: 60, endOffsetDays: 120, paidAmount: 14160, dueAmount: 0, payMethod: 'ONLINE' },
      { id: 'dev_mem_18', code: 'GYM-0018', name: 'Harshvardhan Patel', phone: '+91-9860000018', email: 'harsh.p@example.com', gender: 'MALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 35, planId: planQuarterlyId, planPrice: 6500, msStatus: 'ACTIVE', startDaysAgo: 35, endOffsetDays: 55, paidAmount: 5000, dueAmount: 2670, payMethod: 'CASH' },
      // Recently expired (1-30 days ago)
      { id: 'dev_mem_19', code: 'GYM-0019', name: 'Ritika Saxena', phone: '+91-9860000019', email: 'ritika.s@example.com', gender: 'FEMALE', branchId: mainBranchId, status: 'EXPIRED', joinedDaysAgo: 32, planId: planMonthlyId, planPrice: 2500, msStatus: 'EXPIRED', startDaysAgo: 32, endOffsetDays: -2, paidAmount: 2950, dueAmount: 0, payMethod: 'UPI' },
      { id: 'dev_mem_20', code: 'GYM-0020', name: 'Gaurav Bhatia', phone: '+91-9860000020', email: 'gaurav.b@example.com', gender: 'MALE', branchId: mainBranchId, status: 'EXPIRED', joinedDaysAgo: 98, planId: planQuarterlyId, planPrice: 6500, msStatus: 'EXPIRED', startDaysAgo: 98, endOffsetDays: -8, paidAmount: 7670, dueAmount: 0, payMethod: 'CARD' },
      { id: 'dev_mem_21', code: 'GYM-0021', name: 'Swati Hegde', phone: '+91-9860000021', email: 'swati.h@example.com', gender: 'FEMALE', branchId: korBranchId, status: 'EXPIRED', joinedDaysAgo: 42, planId: planMonthlyId, planPrice: 2500, msStatus: 'EXPIRED', startDaysAgo: 42, endOffsetDays: -12, paidAmount: 2950, dueAmount: 0, payMethod: 'UPI' },
      { id: 'dev_mem_22', code: 'GYM-0022', name: 'Prashant Menon', phone: '+91-9860000022', email: 'prashant.m@example.com', gender: 'MALE', branchId: mainBranchId, status: 'EXPIRED', joinedDaysAgo: 75, planId: planMonthlyId, planPrice: 2500, msStatus: 'EXPIRED', startDaysAgo: 75, endOffsetDays: -45, paidAmount: 2950, dueAmount: 0, payMethod: 'CASH' },
      // Frozen 2nd member
      { id: 'dev_mem_23', code: 'GYM-0023', name: 'Deepika Shenoy', phone: '+91-9860000023', email: 'deepika.s@example.com', gender: 'FEMALE', branchId: mainBranchId, status: 'FROZEN', joinedDaysAgo: 50, planId: planAnnualId, planPrice: 22000, msStatus: 'FROZEN', startDaysAgo: 50, endOffsetDays: 315, paidAmount: 25960, dueAmount: 0, payMethod: 'BANK_TRANSFER' },
      // Healthy active members across branches & plans
      { id: 'dev_mem_24', code: 'GYM-0024', name: 'Siddharth Kamath', phone: '+91-9860000024', email: 'siddharth.k@example.com', gender: 'MALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 20, planId: planAnnualId, planPrice: 22000, msStatus: 'ACTIVE', startDaysAgo: 20, endOffsetDays: 345, paidAmount: 25960, dueAmount: 0, payMethod: 'ONLINE' },
      { id: 'dev_mem_25', code: 'GYM-0025', name: 'Kavya Nambiar', phone: '+91-9860000025', email: 'kavya.n@example.com', gender: 'FEMALE', branchId: korBranchId, status: 'ACTIVE', joinedDaysAgo: 12, planId: planHalfYearlyId, planPrice: 12000, msStatus: 'ACTIVE', startDaysAgo: 12, endOffsetDays: 168, paidAmount: 14160, dueAmount: 0, payMethod: 'UPI' },
      { id: 'dev_mem_26', code: 'GYM-0026', name: 'Rahul Agarwal', phone: '+91-9860000026', email: 'rahul.a@example.com', gender: 'MALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 10, planId: planPtId, planPrice: 12000, msStatus: 'ACTIVE', startDaysAgo: 10, endOffsetDays: 50, paidAmount: 14160, dueAmount: 0, payMethod: 'CARD' },
      { id: 'dev_mem_27', code: 'GYM-0027', name: 'Aishwarya Gowda', phone: '+91-9860000027', email: 'aishwarya.g@example.com', gender: 'FEMALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 6, planId: planQuarterlyId, planPrice: 6500, msStatus: 'ACTIVE', startDaysAgo: 6, endOffsetDays: 84, paidAmount: 7670, dueAmount: 0, payMethod: 'UPI' },
      { id: 'dev_mem_28', code: 'GYM-0028', name: 'Tarun Khanna', phone: '+91-9860000028', email: 'tarun.k@example.com', gender: 'MALE', branchId: korBranchId, status: 'ACTIVE', joinedDaysAgo: 5, planId: planMonthlyId, planPrice: 2500, msStatus: 'ACTIVE', startDaysAgo: 5, endOffsetDays: 25, paidAmount: 2950, dueAmount: 0, payMethod: 'CASH' },
      { id: 'dev_mem_29', code: 'GYM-0029', name: 'Niharika Bose', phone: '+91-9860000029', email: 'niharika.b@example.com', gender: 'FEMALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 4, planId: planHalfYearlyId, planPrice: 12000, msStatus: 'ACTIVE', startDaysAgo: 4, endOffsetDays: 176, paidAmount: 10000, dueAmount: 4160, payMethod: 'UPI' },
      { id: 'dev_mem_30', code: 'GYM-0030', name: 'Abhishek Chauhan', phone: '+91-9860000030', email: 'abhishek.c@example.com', gender: 'MALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 3, planId: planQuarterlyId, planPrice: 6500, msStatus: 'ACTIVE', startDaysAgo: 3, endOffsetDays: 87, paidAmount: 7670, dueAmount: 0, payMethod: 'ONLINE' },
      { id: 'dev_mem_31', code: 'GYM-0031', name: 'Simran Kaur', phone: '+91-9860000031', email: 'simran.k@example.com', gender: 'FEMALE', branchId: korBranchId, status: 'ACTIVE', joinedDaysAgo: 2, planId: planAnnualId, planPrice: 22000, msStatus: 'ACTIVE', startDaysAgo: 2, endOffsetDays: 363, paidAmount: 25960, dueAmount: 0, payMethod: 'CARD' },
      { id: 'dev_mem_32', code: 'GYM-0032', name: 'Vivek Rajagopal', phone: '+91-9860000032', email: 'vivek.r@example.com', gender: 'MALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 1, planId: planMonthlyId, planPrice: 2500, msStatus: 'ACTIVE', startDaysAgo: 1, endOffsetDays: 29, paidAmount: 2950, dueAmount: 0, payMethod: 'UPI' },
      { id: 'dev_mem_33', code: 'GYM-0033', name: 'Aarti Deshpande', phone: '+91-9860000033', email: 'aarti.d@example.com', gender: 'FEMALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 14, planId: planQuarterlyId, planPrice: 6500, msStatus: 'ACTIVE', startDaysAgo: 14, endOffsetDays: 76, paidAmount: 7670, dueAmount: 0, payMethod: 'UPI' },
      { id: 'dev_mem_34', code: 'GYM-0034', name: 'Kunal Oberoi', phone: '+91-9860000034', email: 'kunal.o@example.com', gender: 'MALE', branchId: korBranchId, status: 'ACTIVE', joinedDaysAgo: 22, planId: planHalfYearlyId, planPrice: 12000, msStatus: 'ACTIVE', startDaysAgo: 22, endOffsetDays: 158, paidAmount: 14160, dueAmount: 0, payMethod: 'CARD' },
      { id: 'dev_mem_35', code: 'GYM-0035', name: 'Bhavna Chawla', phone: '+91-9860000035', email: 'bhavna.c@example.com', gender: 'FEMALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 18, planId: planMonthlyId, planPrice: 2500, msStatus: 'ACTIVE', startDaysAgo: 18, endOffsetDays: 12, paidAmount: 2950, dueAmount: 0, payMethod: 'CASH' },
      { id: 'dev_mem_36', code: 'GYM-0036', name: 'Devendra Kulkarni', phone: '+91-9860000036', email: 'devendra.k@example.com', gender: 'MALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 31, planId: planPtId, planPrice: 12000, msStatus: 'ACTIVE', startDaysAgo: 31, endOffsetDays: 29, paidAmount: 10000, dueAmount: 4160, payMethod: 'UPI' },
      { id: 'dev_mem_37', code: 'GYM-0037', name: 'Pallavi Joshi', phone: '+91-9860000037', email: 'pallavi.j@example.com', gender: 'FEMALE', branchId: korBranchId, status: 'ACTIVE', joinedDaysAgo: 9, planId: planQuarterlyId, planPrice: 6500, msStatus: 'ACTIVE', startDaysAgo: 9, endOffsetDays: 81, paidAmount: 7670, dueAmount: 0, payMethod: 'ONLINE' },
      { id: 'dev_mem_38', code: 'GYM-0038', name: 'Yashwant Shetty', phone: '+91-9860000038', email: 'yashwant.s@example.com', gender: 'MALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 7, planId: planAnnualId, planPrice: 22000, msStatus: 'ACTIVE', startDaysAgo: 7, endOffsetDays: 358, paidAmount: 20000, dueAmount: 5960, payMethod: 'BANK_TRANSFER' },
      { id: 'dev_mem_39', code: 'GYM-0039', name: 'Roshni Menon', phone: '+91-9860000039', email: 'roshni.m@example.com', gender: 'FEMALE', branchId: mainBranchId, status: 'EXPIRED', joinedDaysAgo: 36, planId: planMonthlyId, planPrice: 2500, msStatus: 'EXPIRED', startDaysAgo: 36, endOffsetDays: -6, paidAmount: 2950, dueAmount: 0, payMethod: 'UPI' },
      { id: 'dev_mem_40', code: 'GYM-0040', name: 'Sandeep Pillai', phone: '+91-9860000040', email: 'sandeep.p@example.com', gender: 'MALE', branchId: korBranchId, status: 'ACTIVE', joinedDaysAgo: 11, planId: planQuarterlyId, planPrice: 6500, msStatus: 'ACTIVE', startDaysAgo: 11, endOffsetDays: 79, paidAmount: 7670, dueAmount: 0, payMethod: 'CARD' },
      { id: 'dev_mem_41', code: 'GYM-0041', name: 'Mitali Shah', phone: '+91-9860000041', email: 'mitali.s@example.com', gender: 'FEMALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 13, planId: planHalfYearlyId, planPrice: 12000, msStatus: 'ACTIVE', startDaysAgo: 13, endOffsetDays: 167, paidAmount: 14160, dueAmount: 0, payMethod: 'UPI' },
      { id: 'dev_mem_42', code: 'GYM-0042', name: 'Nitin Gadkari', phone: '+91-9860000042', email: 'nitin.g@example.com', gender: 'MALE', branchId: mainBranchId, status: 'ACTIVE', joinedDaysAgo: 16, planId: planMonthlyId, planPrice: 2500, msStatus: 'ACTIVE', startDaysAgo: 16, endOffsetDays: 14, paidAmount: 2950, dueAmount: 0, payMethod: 'CASH' },
    ];

    memberSpecs.forEach((spec, idx) => {
      const joinedAt = spec.joinedDaysAgo === 0 ? new Date(istToday.start.getTime() + 9 * 60 * 60 * 1000) : daysAgo(spec.joinedDaysAgo);
      tables.member.push({
        id: spec.id,
        gymId,
        branchId: spec.branchId,
        userId: spec.userId ?? null,
        memberCode: spec.code,
        qrToken: `GYMOS-QR-${spec.code}`,
        fullName: spec.name,
        email: spec.email,
        phone: spec.phone,
        gender: spec.gender,
        dateOfBirth: spec.dob ?? null,
        address: spec.branchId === mainBranchId ? 'Indiranagar, Bengaluru' : 'Koramangala, Bengaluru',
        emergencyContactName: null,
        emergencyContactPhone: null,
        photoUrl: null,
        notes: null,
        status: spec.status,
        joinedAt,
        archivedAt: null,
        createdAt: joinedAt,
        updatedAt: now,
      });

      const msId = `dev_ms_${idx + 1}`;
      const startDate = spec.startDaysAgo === 0 ? istToday.start : daysAgo(spec.startDaysAgo);
      const endDate =
        spec.endOffsetDays === 0
          ? new Date(istToday.start.getTime() + 18 * 60 * 60 * 1000)
          : addIstDays(istToday.start, spec.endOffsetDays);

      tables.memberMembership.push({
        id: msId,
        gymId,
        branchId: spec.branchId,
        memberId: spec.id,
        planId: spec.planId,
        status: spec.msStatus,
        startDate,
        endDate,
        frozenAt: spec.msStatus === 'FROZEN' ? daysAgo(4) : null,
        freezeDaysUsed: 0,
        sessionsTotal: spec.planId === planPtId ? 12 : null,
        sessionsUsed: spec.planId === planPtId ? 4 : 0,
        priceAtPurchase: spec.planPrice,
        notes: null,
        createdAt: startDate,
        updatedAt: now,
      });

      const gstAmount = Math.round(spec.planPrice * 0.18);
      const totalAmount = spec.planPrice + gstAmount;
      const paidAmount = spec.paidAmount ?? totalAmount;
      const dueAmount = spec.dueAmount ?? Math.max(0, totalAmount - paidAmount);
      const invId = `dev_inv_${idx + 1}`;

      tables.invoice.push({
        id: invId,
        gymId,
        branchId: spec.branchId,
        memberId: spec.id,
        membershipId: msId,
        invoiceNumber: `INV-2026-${String(idx + 1).padStart(4, '0')}`,
        subtotal: spec.planPrice,
        discount: 0,
        gstRate: 18,
        gstAmount,
        totalAmount,
        paidAmount,
        dueAmount,
        status: dueAmount <= 0 ? 'PAID' : paidAmount > 0 ? 'PARTIALLY_PAID' : 'ISSUED',
        dueDate: dueAmount > 0 ? daysAgo(3) : daysAhead(5),
        issuedAt: startDate,
        notes: dueAmount > 0 ? 'Pending installment' : null,
        createdAt: startDate,
        updatedAt: now,
      });

      if (paidAmount > 0) {
        tables.payment.push({
          id: `dev_pay_${idx + 1}`,
          gymId,
          branchId: spec.branchId,
          memberId: spec.id,
          invoiceId: invId,
          amount: paidAmount,
          method: spec.payMethod ?? 'UPI',
          status: 'COMPLETED',
          isAdvance: dueAmount > 0,
          refundedAmount: 0,
          razorpayOrderId: null,
          razorpayPaymentId: null,
          referenceNumber: `${spec.payMethod ?? 'UPI'}-${100000 + idx}`,
          recordedByUserId: ownerUserId,
          paidAt: startDate,
          notes: null,
          createdAt: startDate,
          updatedAt: now,
        });
      }

      const trainerIds = ['trn_1', 'trn_2', 'trn_3', 'trn_4', 'trn_5'];
      const assignedTrainerId = idx < 22 ? trainerIds[idx % trainerIds.length] : null;
      setMemberExtras(spec.id, {
        trainerId: assignedTrainerId,
        emergencyContactRelation: idx % 2 === 0 ? 'Spouse' : 'Parent',
      });

      const planObj = tables.membershipPlan.find((p) => p.id === spec.planId);
      addRenewalRecord({
        gymId,
        memberId: spec.id,
        membershipId: msId,
        planId: spec.planId,
        planName: planObj?.name ?? 'Membership',
        startDate,
        endDate,
        amountPaid: paidAmount,
        discount: 0,
        paymentMode: spec.payMethod ?? 'UPI',
        notes: 'Initial enrollment',
        createdBy: 'Rahul Sharma',
      });
    });

    tables.auditLog.push({
      id: 'dev_audit_1',
      gymId,
      branchId: mainBranchId,
      actorUserId: ownerUserId,
      action: 'MEMBER_CREATED',
      entityType: 'Member',
      entityId: 'dev_mem_arjun',
      metadata: { memberCode: 'GYM-0001', fullName: 'Arjun Mehta' },
      ipAddress: '127.0.0.1',
      createdAt: daysAgo(45),
    });
  }

  function persistTables(): void {
    if (!isDevDbPersistEnabled()) return;
    try {
      fs.writeFileSync(DEV_DB_FILE, JSON.stringify(tables), 'utf8');
    } catch {
      // Ignore dev-db write errors
    }
  }

  function hydrateTables(): boolean {
    if (!isDevDbPersistEnabled()) return false;
    try {
      if (!fs.existsSync(DEV_DB_FILE)) return false;
      const raw = JSON.parse(fs.readFileSync(DEV_DB_FILE, 'utf8')) as Record<string, Row[]>;
      if (!raw || typeof raw !== 'object') return false;
      for (const tableName of Object.keys(tables) as TableName[]) {
        const list = Array.isArray(raw[tableName]) ? raw[tableName] : [];
        tables[tableName] = list.map((row) => {
          const revived: Row = { ...row };
          for (const [k, v] of Object.entries(revived)) {
            if (typeof v === 'string' && DATE_FIELDS.has(k)) {
              const d = new Date(v);
              if (!Number.isNaN(d.getTime())) revived[k] = d;
            }
          }
          return revived;
        });
      }
      return true;
    } catch {
      return false;
    }
  }

  if (!hydrateTables()) {
    seed();
    persistTables();
  }

  function projectRow(tableName: TableName, row: Row, args?: { select?: Row; include?: Row }): Row {
    const out: Row = {};
    const rels = RELATIONS[tableName] ?? {};

    if (args?.select) {
      for (const [k, v] of Object.entries(args.select)) {
        if (!v) continue;
        if (k === '_count' && typeof v === 'object' && v.select) {
          const counts: Row = {};
          for (const [relName, enabled] of Object.entries(v.select as Row)) {
            if (!enabled) continue;
            const rel = rels[relName];
            if (rel && rel.type === 'many') {
              counts[relName] = tables[rel.table].filter(
                (r) => r[rel.foreignKey] === row[rel.localKey]
              ).length;
            }
          }
          out._count = counts;
        } else if (rels[k]) {
          out[k] = resolveRelation(rels[k], row, v === true ? undefined : (v as Row));
        } else {
          out[k] = row[k];
        }
      }
      return out;
    }

    Object.assign(out, row);

    if (args?.include) {
      for (const [k, v] of Object.entries(args.include)) {
        if (!v) continue;
        if (k === '_count' && typeof v === 'object' && v.select) {
          const counts: Row = {};
          for (const [relName, enabled] of Object.entries(v.select as Row)) {
            if (!enabled) continue;
            const rel = rels[relName];
            if (rel && rel.type === 'many') {
              counts[relName] = tables[rel.table].filter(
                (r) => r[rel.foreignKey] === row[rel.localKey]
              ).length;
            }
          }
          out._count = counts;
        } else if (rels[k]) {
          out[k] = resolveRelation(rels[k], row, v === true ? undefined : (v as Row));
        }
      }
    }

    return out;
  }

  function resolveRelation(rel: RelationDef, parentRow: Row, opts?: Row): unknown {
    const targetRows = tables[rel.table];
    if (rel.type === 'one') {
      const fkVal = parentRow[rel.localKey];
      if (fkVal === null || fkVal === undefined) return null;
      const match = targetRows.find((r) => r[rel.foreignKey] === fkVal);
      return match ? projectRow(rel.table, match, opts) : null;
    }

    let matches = targetRows.filter((r) => r[rel.foreignKey] === parentRow[rel.localKey]);
    if (opts?.where) {
      matches = matches.filter((r) => matchesWhere(r, opts.where));
    }
    if (opts?.orderBy) {
      matches = sortRows(matches, opts.orderBy);
    }
    if (typeof opts?.take === 'number') {
      matches = matches.slice(0, opts.take);
    }
    return matches.map((m) => projectRow(rel.table, m, opts));
  }

  function createDelegate(tableName: TableName) {
    const rows = tables[tableName];

    return {
      async findUnique(args: { where: Row; include?: Row; select?: Row }) {
        const match = rows.find((r) => matchesWhere(r, args.where));
        return match ? projectRow(tableName, match, args) : null;
      },

      async findFirst(args: { where?: Row; include?: Row; select?: Row; orderBy?: Row | Row[] } = {}) {
        let filtered = rows.filter((r) => matchesWhere(r, args.where));
        if (args.orderBy) filtered = sortRows(filtered, args.orderBy);
        const match = filtered[0];
        return match ? projectRow(tableName, match, args) : null;
      },

      async findMany(
        args: {
          where?: Row;
          include?: Row;
          select?: Row;
          orderBy?: Row | Row[];
          skip?: number;
          take?: number;
        } = {}
      ) {
        let filtered = rows.filter((r) => matchesWhere(r, args.where));
        if (args.orderBy) filtered = sortRows(filtered, args.orderBy);
        const start = args.skip ?? 0;
        const end = args.take !== undefined ? start + args.take : undefined;
        return filtered.slice(start, end).map((r) => projectRow(tableName, r, args));
      },

      async create(args: { data: Row; include?: Row; select?: Row }) {
        const now = new Date();
        const newRow: Row = {
          id: args.data.id ?? cuid(),
          createdAt: args.data.createdAt ?? now,
          updatedAt: args.data.updatedAt ?? now,
          ...args.data,
        };
        if (tableName === 'user') {
          newRow.isActive = newRow.isActive ?? true;
          newRow.isEmailVerified = newRow.isEmailVerified ?? false;
          newRow.role = newRow.role ?? 'MEMBER';
        }
        if (tableName === 'gym') {
          newRow.status = newRow.status ?? 'ACTIVE';
          newRow.currency = newRow.currency ?? 'INR';
          newRow.timezone = newRow.timezone ?? 'Asia/Kolkata';
          if (!newRow.gymCode) {
            let code = String(crypto.randomInt(100000, 1000000));
            while (tables.gym.some((g) => g.gymCode === code)) {
              code = String(crypto.randomInt(100000, 1000000));
            }
            newRow.gymCode = code;
          }
        }
        if (tableName === 'branch' || tableName === 'membershipPlan') {
          newRow.isActive = newRow.isActive ?? true;
        }
        if (tableName === 'member' && !newRow.joinedAt) newRow.joinedAt = now;
        if (tableName === 'invoice' && !newRow.issuedAt) newRow.issuedAt = now;
        if (tableName === 'payment' && !newRow.paidAt) newRow.paidAt = now;
        if (tableName === 'attendance' && !newRow.checkInAt) newRow.checkInAt = now;
        if (tableName === 'memberMembership') {
          newRow.freezeDaysUsed = newRow.freezeDaysUsed ?? 0;
          newRow.sessionsUsed = newRow.sessionsUsed ?? 0;
        }
        if (tableName === 'payment') {
          newRow.refundedAmount = newRow.refundedAmount ?? 0;
          newRow.isAdvance = newRow.isAdvance ?? false;
        }
        if (tableName === 'emailOtp') {
          newRow.attempts = newRow.attempts ?? 0;
          newRow.consumedAt = newRow.consumedAt ?? null;
        }
        if (tableName === 'refreshToken') {
          newRow.revokedAt = newRow.revokedAt ?? null;
        }

        rows.push(newRow);
        persistTables();
        return projectRow(tableName, newRow, args);
      },

      async update(args: { where: Row; data: Row; include?: Row; select?: Row }) {
        const idx = rows.findIndex((r) => matchesWhere(r, args.where));
        if (idx === -1) {
          const err = new Error('Record not found') as Error & { code?: string };
          err.code = 'P2025';
          throw err;
        }
        const target = rows[idx];
        for (const [k, v] of Object.entries(args.data)) {
          if (v === undefined) continue;
          if (v && typeof v === 'object' && !(v instanceof Date) && 'increment' in v) {
            target[k] = Number(target[k] ?? 0) + Number(v.increment);
          } else {
            target[k] = v;
          }
        }
        target.updatedAt = new Date();
        persistTables();
        return projectRow(tableName, target, args);
      },

      async updateMany(args: { where?: Row; data: Row }) {
        let count = 0;
        for (const row of rows) {
          if (matchesWhere(row, args.where)) {
            for (const [k, v] of Object.entries(args.data)) {
              if (v !== undefined) row[k] = v;
            }
            row.updatedAt = new Date();
            count++;
          }
        }
        if (count > 0) persistTables();
        return { count };
      },

      async upsert(args: { where: Row; create: Row; update: Row; include?: Row; select?: Row }) {
        const existing = rows.find((r) => matchesWhere(r, args.where));
        if (existing) {
          return this.update({ where: args.where, data: args.update, include: args.include, select: args.select });
        }
        return this.create({ data: args.create, include: args.include, select: args.select });
      },

      async delete(args: { where: Row }) {
        const idx = rows.findIndex((r) => matchesWhere(r, args.where));
        if (idx === -1) {
          const err = new Error('Record not found') as Error & { code?: string };
          err.code = 'P2025';
          throw err;
        }
        const [removed] = rows.splice(idx, 1);
        persistTables();
        return removed;
      },

      async deleteMany(args: { where?: Row } = {}) {
        let count = 0;
        for (let i = rows.length - 1; i >= 0; i--) {
          if (matchesWhere(rows[i], args.where)) {
            rows.splice(i, 1);
            count++;
          }
        }
        if (count > 0) persistTables();
        return { count };
      },

      async count(args: { where?: Row } = {}) {
        return rows.filter((r) => matchesWhere(r, args.where)).length;
      },

      async aggregate(args: { where?: Row; _sum?: Record<string, boolean>; _count?: boolean } = {}) {
        const filtered = rows.filter((r) => matchesWhere(r, args.where));
        const res: Row = {};
        if (args._sum) {
          const sumObj: Row = {};
          for (const [field, enabled] of Object.entries(args._sum)) {
            if (!enabled) continue;
            sumObj[field] = filtered.reduce((acc, r) => acc + Number(r[field] ?? 0), 0);
          }
          res._sum = sumObj;
        }
        if (args._count) {
          res._count = filtered.length;
        }
        return res;
      },
    };
  }

  const client: Row = {
    gym: createDelegate('gym'),
    branch: createDelegate('branch'),
    user: createDelegate('user'),
    refreshToken: createDelegate('refreshToken'),
    emailOtp: createDelegate('emailOtp'),
    auditLog: createDelegate('auditLog'),
    member: createDelegate('member'),
    membershipPlan: createDelegate('membershipPlan'),
    memberMembership: createDelegate('memberMembership'),
    attendance: createDelegate('attendance'),
    invoice: createDelegate('invoice'),
    payment: createDelegate('payment'),
    async $queryRaw() {
      return [{ '?column?': 1 }];
    },
    async $transaction(arg: ((tx: Row) => Promise<unknown>) | Promise<unknown>[]) {
      if (typeof arg === 'function') {
        return arg(client);
      }
      return Promise.all(arg);
    },
  };

  return client;
}
