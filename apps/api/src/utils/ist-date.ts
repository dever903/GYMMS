import { AppError } from './errors';

/**
 * Asia/Kolkata (IST, UTC+05:30) date window utilities.
 * Ensures all dashboard presets, month-end/leap-year expiries, and comparison periods
 * align with Indian Standard Time calendar days regardless of server TZ.
 */

const IST_OFFSET_MS = 330 * 60 * 1000; // +05:30
const DAY_MS = 24 * 60 * 60 * 1000;

export type DateRangePreset =
  | 'today'
  | 'yesterday'
  | '7d'
  | '30d'
  | 'this_month'
  | 'last_month'
  | 'this_quarter'
  | 'this_year'
  | 'financial_year'
  | 'custom';

export function getIstDateParts(date: Date = new Date()): {
  year: number;
  month: number; // 1-12
  day: number;   // 1-31
} {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: ist.getUTCFullYear(),
    month: ist.getUTCMonth() + 1,
    day: ist.getUTCDate(),
  };
}

function makeIstDayStart(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0) - IST_OFFSET_MS);
}

function makeIstDayEnd(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0) - IST_OFFSET_MS + DAY_MS - 1);
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Accurate month-end & leap-year expiry math in IST.
 * E.g. 1 month from Jan 31 -> Feb 28 (or Feb 29 in leap year).
 */
export function addCalendarMonthsIst(date: Date, months: number): Date {
  const { year, month, day } = getIstDateParts(date);
  const totalMonths = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const maxDay = getDaysInMonth(targetYear, targetMonth);
  const clampedDay = Math.min(day, maxDay);
  return makeIstDayEnd(targetYear, targetMonth, clampedDay);
}

/**
 * Returns the UTC Date representing 00:00:00.000 IST and 23:59:59.999 IST
 * for the IST calendar day containing `date`.
 */
export function getIstDayBounds(date: Date = new Date()): { start: Date; end: Date; dateKey: string } {
  const { year, month, day } = getIstDateParts(date);
  const start = makeIstDayStart(year, month, day);
  const end = makeIstDayEnd(year, month, day);
  const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { start, end, dateKey };
}

export function addIstDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/**
 * Parses a YYYY-MM-DD calendar string at IST noon (06:30 UTC / 12:00 IST),
 * so the calendar day is identical in both IST and UTC.
 */
export function parseIstDateNoon(input: string): Date {
  const trimmed = input.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return new Date(`${trimmed}T06:30:00.000Z`);
  }
  return new Date(trimmed);
}

/**
 * Resolves any dashboard DateRangePreset + optional custom from/to + compare=true
 * into exact IST UTC boundaries. Validates custom `from <= to`.
 */
export function resolveIstDateRange(
  params: {
    preset?: string;
    from?: string;
    to?: string;
    compare?: boolean;
  },
  now: Date = new Date()
): {
  preset: DateRangePreset;
  from: Date;
  to: Date;
  prevFrom: Date | null;
  prevTo: Date | null;
} {
  const validPresets: DateRangePreset[] = [
    'today',
    'yesterday',
    '7d',
    '30d',
    'this_month',
    'last_month',
    'this_quarter',
    'this_year',
    'financial_year',
    'custom',
  ];
  const preset: DateRangePreset = validPresets.includes(params.preset as DateRangePreset)
    ? (params.preset as DateRangePreset)
    : params.from && params.to
      ? 'custom'
      : '30d';

  const { year, month } = getIstDateParts(now);
  const today = getIstDayBounds(now);

  let from: Date;
  let to: Date = today.end;

  switch (preset) {
    case 'today': {
      from = today.start;
      to = today.end;
      break;
    }
    case 'yesterday': {
      const y = addIstDays(now, -1);
      const yb = getIstDayBounds(y);
      from = yb.start;
      to = yb.end;
      break;
    }
    case '7d': {
      from = new Date(today.start.getTime() - 6 * DAY_MS);
      to = today.end;
      break;
    }
    case '30d': {
      from = new Date(today.start.getTime() - 29 * DAY_MS);
      to = today.end;
      break;
    }
    case 'this_month': {
      from = makeIstDayStart(year, month, 1);
      to = today.end;
      break;
    }
    case 'last_month': {
      const lmYear = month === 1 ? year - 1 : year;
      const lmMonth = month === 1 ? 12 : month - 1;
      from = makeIstDayStart(lmYear, lmMonth, 1);
      to = makeIstDayEnd(lmYear, lmMonth, getDaysInMonth(lmYear, lmMonth));
      break;
    }
    case 'this_quarter': {
      const qStartMonth = Math.floor((month - 1) / 3) * 3 + 1;
      from = makeIstDayStart(year, qStartMonth, 1);
      to = today.end;
      break;
    }
    case 'this_year': {
      from = makeIstDayStart(year, 1, 1);
      to = today.end;
      break;
    }
    case 'financial_year': {
      // Indian Financial Year: Apr 1 to Mar 31
      const fyStartYear = month >= 4 ? year : year - 1;
      from = makeIstDayStart(fyStartYear, 4, 1);
      to = today.end;
      break;
    }
    case 'custom': {
      if (!params.from || !params.to) {
        throw new AppError(400, 'INVALID_DATE_RANGE', 'Both from and to dates are required for custom range');
      }
      const parsedFrom = new Date(params.from);
      const parsedTo = new Date(params.to);
      if (Number.isNaN(parsedFrom.getTime()) || Number.isNaN(parsedTo.getTime())) {
        throw new AppError(400, 'INVALID_DATE_RANGE', 'Invalid custom date format');
      }
      const fromBounds = getIstDayBounds(parsedFrom);
      const toBounds = getIstDayBounds(parsedTo);
      if (fromBounds.start.getTime() > toBounds.end.getTime()) {
        throw new AppError(400, 'INVALID_DATE_RANGE', 'from date must be less than or equal to to date');
      }
      from = fromBounds.start;
      to = toBounds.end;
      break;
    }
  }

  let prevFrom: Date | null = null;
  let prevTo: Date | null = null;
  if (params.compare) {
    const durationMs = to.getTime() - from.getTime() + 1;
    prevTo = new Date(from.getTime() - 1);
    prevFrom = new Date(from.getTime() - durationMs);
  }

  return { preset, from, to, prevFrom, prevTo };
}

export function getIstExpiryWindows(
  expiringDays: number,
  expiredThresholdDays: number,
  now: Date = new Date()
) {
  const today = getIstDayBounds(now);
  const soonStart = new Date(today.end.getTime() + 1);
  const soonEnd = new Date(today.end.getTime() + expiringDays * DAY_MS);
  // Already expired at least `expiredThresholdDays` ago (e.g., 7+ days ago)
  const expiredThresholdEnd = new Date(today.start.getTime() - (expiredThresholdDays - 1) * DAY_MS - 1);
  const expiredStart = new Date(today.start.getTime() - 365 * DAY_MS);
  const expiredEnd = new Date(today.start.getTime() - 1);

  return {
    todayStart: today.start,
    todayEnd: today.end,
    soonStart,
    soonEnd,
    expiredStart,
    expiredEnd,
    expiredThresholdEnd,
  };
}

export function diffIstDays(target: Date, now: Date = new Date()): number {
  const targetDay = getIstDayBounds(target).start.getTime();
  const nowDay = getIstDayBounds(now).start.getTime();
  return Math.round((targetDay - nowDay) / DAY_MS);
}

export function getBirthdayMatch(
  dob: Date | null | undefined,
  withinDays: number = 7,
  now: Date = new Date()
): 'today' | 'week' | null {
  if (!dob) return null;
  const dobMonth = dob.getUTCMonth() + 1;
  const dobDay = dob.getUTCDate();

  const todayIst = getIstDateParts(now);
  if (dobMonth === todayIst.month && dobDay === todayIst.day) {
    return 'today';
  }

  for (let i = 1; i <= withinDays; i++) {
    const futureIst = getIstDateParts(addIstDays(now, i));
    if (dobMonth === futureIst.month && dobDay === futureIst.day) {
      return 'week';
    }
  }
  return null;
}

export function getCollectionPeriodRange(
  period: 'today' | 'week' | 'month' | 'year',
  now: Date = new Date()
): { from: Date; to: Date; prevFrom: Date; prevTo: Date } {
  const today = getIstDayBounds(now);
  const { year, month } = getIstDateParts(now);

  switch (period) {
    case 'today': {
      return {
        from: today.start,
        to: today.end,
        prevFrom: new Date(today.start.getTime() - DAY_MS),
        prevTo: new Date(today.end.getTime() - DAY_MS),
      };
    }
    case 'week': {
      const from = new Date(today.start.getTime() - 6 * DAY_MS);
      return {
        from,
        to: today.end,
        prevFrom: new Date(from.getTime() - 7 * DAY_MS),
        prevTo: new Date(from.getTime() - 1),
      };
    }
    case 'month': {
      const monthStart = makeIstDayStart(year, month, 1);
      const prevMonthYear = month === 1 ? year - 1 : year;
      const prevMonth = month === 1 ? 12 : month - 1;
      const prevMonthStart = makeIstDayStart(prevMonthYear, prevMonth, 1);
      return {
        from: monthStart,
        to: today.end,
        prevFrom: prevMonthStart,
        prevTo: new Date(monthStart.getTime() - 1),
      };
    }
    case 'year': {
      const yearStart = makeIstDayStart(year, 1, 1);
      const prevYearStart = makeIstDayStart(year - 1, 1, 1);
      return {
        from: yearStart,
        to: today.end,
        prevFrom: prevYearStart,
        prevTo: new Date(yearStart.getTime() - 1),
      };
    }
  }
}
