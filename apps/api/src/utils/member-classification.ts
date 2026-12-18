import { diffIstDays, getIstDayBounds } from './ist-date';

export const LONG_INACTIVE_DAYS = 20;

export interface ClassifiableMembership {
  id: string;
  planId: string;
  status: string;
  startDate: Date;
  endDate: Date;
  priceAtPurchase?: unknown;
  plan?: {
    id: string;
    name: string;
    price?: unknown;
    durationDays?: number;
    planType?: string;
  } | null;
}

export interface ClassifiableMember {
  id: string;
  status: string;
  memberships: ClassifiableMembership[];
  invoices?: Array<{
    dueAmount?: unknown;
    paidAmount?: unknown;
    totalAmount?: unknown;
    status?: string;
    issuedAt?: Date | string;
    payments?: Array<{ paidAt?: Date | string; status?: string; amount?: unknown }>;
  }>;
  payments?: Array<{ paidAt?: Date | string; status?: string; amount?: unknown }>;
}

export type MemberBucket = 'ACTIVE' | 'EXPIRED' | 'FROZEN' | 'INACTIVE';

export interface ClassifiedMemberResult {
  bucket: MemberBucket;
  isActive: boolean;
  isRunning: boolean;
  isFrozen: boolean;
  isExpired: boolean;
  isExpiredOrDue: boolean;
  isLongInactive: boolean;
  hasUnpaidDue: boolean;
  latestMembership: ClassifiableMembership | null;
  daysLeft: number | null;
  daysExpired: number | null;
  expiringToday: boolean;
  expiringSoon: boolean;
  pendingDue: number;
  inactiveDueAmount: number;
  paidAmount: number;
}

function calendarYmdInTz(date: Date, tz: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function diffCalendarDaysInTz(later: Date, earlier: Date, tz: string): number {
  const ymdLater = calendarYmdInTz(later, tz);
  const ymdEarlier = calendarYmdInTz(earlier, tz);
  const [y1, m1, d1] = ymdLater.split('-').map(Number);
  const [y2, m2, d2] = ymdEarlier.split('-').map(Number);
  return Math.round((Date.UTC(y1, m1 - 1, d1) - Date.UTC(y2, m2 - 1, d2)) / (24 * 60 * 60 * 1000));
}

/**
 * Single source of truth for the 20-Day Inactive rule:
 * A member is "Long-Inactive (20+ days unpaid)" when:
 * - Not archived, not frozen, and has a latest non-cancelled membership with a finite endDate
 * - That endDate is >= LONG_INACTIVE_DAYS (20) calendar days before today in `tz` (default Asia/Kolkata)
 * - No active/future membership exists (not renewed in advance)
 * - No payment (full or partial) has been received on or after that expiry day
 */
export function isLongInactive(
  member: ClassifiableMember,
  now: Date = new Date(),
  tz = 'Asia/Kolkata'
): boolean {
  if (member.status === 'ARCHIVED') return false;

  const nonCancelled = [...(member.memberships ?? [])]
    .filter((ms) => ms.status !== 'CANCELLED')
    .sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime());

  const latest = nonCancelled[0] ?? null;
  if (!latest || !latest.endDate) return false;

  if (member.status === 'FROZEN' || latest.status === 'FROZEN') return false;
  if (latest.plan?.planType === 'LIFETIME') return false;

  const endDate = new Date(latest.endDate);
  if (Number.isNaN(endDate.getTime()) || endDate.getUTCFullYear() >= 2099) return false;

  const daysSinceExpiry = diffCalendarDaysInTz(now, endDate, tz);
  if (daysSinceExpiry < LONG_INACTIVE_DAYS) return false;

  const expiryYmd = calendarYmdInTz(endDate, tz);

  // Any completed payment (full or partial) received on or after the expiry calendar day resets inactivity
  const directPayments = member.payments ?? [];
  const invoicePayments = (member.invoices ?? []).flatMap((inv) => inv.payments ?? []);
  const allPayments = [...directPayments, ...invoicePayments];
  for (const p of allPayments) {
    if (p.status && p.status !== 'COMPLETED') continue;
    if (p.amount !== undefined && Number(p.amount) <= 0) continue;
    if (!p.paidAt) continue;
    const payYmd = calendarYmdInTz(new Date(p.paidAt), tz);
    if (payYmd >= expiryYmd) return false;
  }

  return true;
}

/**
 * Single source of truth for classifying a non-archived member by their latest
 * non-cancelled membership and unpaid invoice dues in Asia/Kolkata (IST).
 *
 * Rules:
 * - Complete fee is required for Currently Running: if `invoiceDue > 0`, the member
 *   is treated as Already Expired / Not Running until `dueAmount <= 0`.
 * - Active + Inactive + Frozen === Total.
 */
export function classifyMember(
  member: ClassifiableMember,
  options: {
    now?: Date;
    soonEnd?: Date;
  } = {}
): ClassifiedMemberResult {
  const now = options.now ?? new Date();
  const { start: todayStart, end: todayEnd } = getIstDayBounds(now);
  const soonEnd = options.soonEnd ?? new Date(todayEnd.getTime() + 7 * 24 * 60 * 60 * 1000);

  const nonCancelled = [...(member.memberships ?? [])]
    .filter((ms) => ms.status !== 'CANCELLED')
    .sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime());

  const latest = nonCancelled[0] ?? null;
  const isFrozen = member.status === 'FROZEN' || latest?.status === 'FROZEN';

  const activeInvoices = (member.invoices ?? []).filter(
    (inv) => inv.status !== 'CANCELLED' && inv.status !== 'REFUNDED'
  );
  const invoiceDue = activeInvoices.reduce(
    (s, inv) => s + Number(inv.dueAmount ?? 0),
    0
  );
  const paidAmount = activeInvoices.reduce(
    (s, inv) => s + Number(inv.paidAmount ?? 0),
    0
  );
  const hasUnpaidDue = invoiceDue > 0;

  const futureMs = !isFrozen
    ? nonCancelled.find((ms) => new Date(ms.endDate).getTime() >= todayStart.getTime()) ?? null
    : null;

  // Plan-date status vs complete-fee running status:
  // - isActive / bucket: true whenever member has a valid non-expired plan (endDate >= todayStart)
  // - isExpired: ONLY true when latest plan endDate < todayStart (never true for future Jan 2027 plans)
  // - isRunning: complete fee required (future plan AND zero unpaid invoice due)
  // - isExpiredOrDue: date-expired OR unpaid invoice due (shown in /expired-members until full fee paid)
  const hasFuturePlan = Boolean(futureMs);
  const isActive = hasFuturePlan;
  const isRunning = hasFuturePlan && !hasUnpaidDue;
  const isExpired =
    !isFrozen &&
    !hasFuturePlan &&
    latest !== null &&
    new Date(latest.endDate).getTime() < todayStart.getTime();
  const isExpiredOrDue = isExpired || (!isFrozen && hasUnpaidDue);

  const longInactive = isLongInactive(member, now);
  const bucket: MemberBucket = isFrozen
    ? 'FROZEN'
    : isActive
      ? 'ACTIVE'
      : longInactive || member.status === 'INACTIVE' || latest === null
        ? 'INACTIVE'
        : 'EXPIRED';

  let daysLeft: number | null = null;
  let daysExpired: number | null = null;
  let expiringToday = false;
  let expiringSoon = false;

  if (isActive && futureMs) {
    const endMs = new Date(futureMs.endDate).getTime();
    daysLeft = Math.max(0, diffIstDays(new Date(futureMs.endDate), now));
    if (endMs >= todayStart.getTime() && endMs <= todayEnd.getTime()) {
      expiringToday = true;
    } else if (endMs > todayEnd.getTime() && endMs <= soonEnd.getTime()) {
      expiringSoon = true;
    }
  } else if (isExpired && latest) {
    const delta = -diffIstDays(new Date(latest.endDate), now);
    daysExpired = delta >= 1 ? delta : 0;
  }

  // Pending due: unpaid invoice dueAmount, OR for date-expired members with 0 invoice due, their last plan price
  const fallbackPlanPrice =
    isExpired && latest
      ? Number(latest.plan?.price ?? latest.priceAtPurchase ?? 0)
      : 0;
  const rawPendingDue = invoiceDue > 0 ? invoiceDue : fallbackPlanPrice;
  const pendingDue = longInactive ? 0 : rawPendingDue;
  const inactiveDueAmount = longInactive ? rawPendingDue : 0;

  return {
    bucket,
    isActive,
    isRunning,
    isFrozen,
    isExpired,
    isExpiredOrDue,
    isLongInactive: longInactive,
    hasUnpaidDue,
    latestMembership: (isActive ? futureMs : latest) ?? latest,
    daysLeft,
    daysExpired,
    expiringToday,
    expiringSoon,
    pendingDue,
    inactiveDueAmount,
    paidAmount,
  };
}
