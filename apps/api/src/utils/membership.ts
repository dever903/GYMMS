/**
 * Pure date and membership calculation utilities.
 */
import { getIstDayBounds } from './ist-date';

export function addDays(date: Date, days: number): Date {
  const result = new Date(date.getTime());
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

export function diffDaysFloor(from: Date, to: Date): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.max(0, Math.floor((to.getTime() - from.getTime()) / msPerDay));
}

export function computeEndDate(startDate: Date, durationDays: number): Date {
  if (durationDays <= 0) {
    throw new Error('durationDays must be positive');
  }
  return addDays(startDate, durationDays);
}

/**
 * When unfreezing a membership, extend endDate by the number of days it was frozen.
 */
export function computeUnfreezeEndDate(
  currentEndDate: Date,
  frozenAt: Date,
  unfrozenAt: Date = new Date()
): { newEndDate: Date; frozenDaysAdded: number } {
  const frozenDaysAdded = diffDaysFloor(frozenAt, unfrozenAt);
  const newEndDate = addDays(currentEndDate, frozenDaysAdded);
  return { newEndDate, frozenDaysAdded };
}

/**
 * When renewing a membership: if current membership hasn't expired yet,
 * start the new period from currentEndDate; otherwise start from today.
 */
export function computeRenewalDates(
  currentEndDate: Date | null,
  durationDays: number,
  now: Date = new Date()
): { startDate: Date; endDate: Date } {
  const { start: todayStart } = getIstDayBounds(now);
  const startDate =
    currentEndDate && currentEndDate.getTime() >= todayStart.getTime() ? currentEndDate : now;
  const endDate = computeEndDate(startDate, durationDays);
  return { startDate, endDate };
}

export type DateFilterPreset =
  | 'today'
  | 'yesterday'
  | '7d'
  | '30d'
  | 'this_month'
  | 'last_month'
  | 'custom';

export function resolveDateRange(
  preset: DateFilterPreset = '30d',
  customFrom?: string,
  customTo?: string,
  now: Date = new Date()
): { from: Date; to: Date } {
  const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
  const endOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));

  switch (preset) {
    case 'today':
      return { from: startOfToday, to: endOfToday };
    case 'yesterday': {
      const yStart = addDays(startOfToday, -1);
      const yEnd = addDays(endOfToday, -1);
      return { from: yStart, to: yEnd };
    }
    case '7d':
      return { from: addDays(startOfToday, -6), to: endOfToday };
    case '30d':
      return { from: addDays(startOfToday, -29), to: endOfToday };
    case 'this_month': {
      const mStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
      return { from: mStart, to: endOfToday };
    }
    case 'last_month': {
      const lmStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1, 0, 0, 0, 0));
      const lmEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0, 23, 59, 59, 999));
      return { from: lmStart, to: lmEnd };
    }
    case 'custom': {
      const from = customFrom ? new Date(customFrom) : addDays(startOfToday, -29);
      const to = customTo ? new Date(customTo) : endOfToday;
      return { from, to };
    }
  }
}
