import { describe, expect, it } from 'vitest';
import { AppError } from '../utils/errors';
import {
  addCalendarMonthsIst,
  getIstDateParts,
  resolveIstDateRange,
} from '../utils/ist-date';
import { computeAutoMemberStatus } from '../utils/member-status';

describe('Asia/Kolkata (IST) Date Presets, Month-End & Leap-Year Math', () => {
  it('resolves financial_year in IST (Apr 1 to today)', () => {
    // Jan 15, 2026 IST -> FY started Apr 1, 2025
    const janDate = new Date('2026-01-15T06:00:00.000Z');
    const fyJan = resolveIstDateRange({ preset: 'financial_year' }, janDate);
    expect(getIstDateParts(fyJan.from)).toEqual({ year: 2025, month: 4, day: 1 });

    // May 10, 2026 IST -> FY started Apr 1, 2026
    const mayDate = new Date('2026-05-10T06:00:00.000Z');
    const fyMay = resolveIstDateRange({ preset: 'financial_year' }, mayDate);
    expect(getIstDateParts(fyMay.from)).toEqual({ year: 2026, month: 4, day: 1 });
  });

  it('resolves this_quarter, this_year, last_month, and compare=true', () => {
    const now = new Date('2026-05-15T10:00:00.000Z'); // May 15 IST (Q2)
    const q = resolveIstDateRange({ preset: 'this_quarter', compare: true }, now);
    expect(getIstDateParts(q.from)).toEqual({ year: 2026, month: 4, day: 1 });
    expect(q.prevFrom).not.toBeNull();
    expect(q.prevTo).not.toBeNull();
    expect(q.prevTo!.getTime()).toBe(q.from.getTime() - 1);

    const lm = resolveIstDateRange({ preset: 'last_month' }, now);
    expect(getIstDateParts(lm.from)).toEqual({ year: 2026, month: 4, day: 1 });
    expect(getIstDateParts(lm.to)).toEqual({ year: 2026, month: 4, day: 30 });

    const ty = resolveIstDateRange({ preset: 'this_year' }, now);
    expect(getIstDateParts(ty.from)).toEqual({ year: 2026, month: 1, day: 1 });
  });

  it('validates custom range from <= to', () => {
    expect(() =>
      resolveIstDateRange({
        preset: 'custom',
        from: '2026-12-20',
        to: '2026-12-10',
      })
    ).toThrow(AppError);

    const valid = resolveIstDateRange({
      preset: 'custom',
      from: '2026-12-01',
      to: '2026-12-10',
    });
    expect(getIstDateParts(valid.from)).toEqual({ year: 2026, month: 12, day: 1 });
    expect(getIstDateParts(valid.to)).toEqual({ year: 2026, month: 12, day: 10 });
  });

  it('handles month-end and leap-year expiry math (Jan 31 -> Feb 28/29)', () => {
    const jan31NonLeap = new Date('2025-01-31T10:00:00.000Z');
    const febNonLeap = addCalendarMonthsIst(jan31NonLeap, 1);
    expect(getIstDateParts(febNonLeap)).toEqual({ year: 2025, month: 2, day: 28 });

    const jan31Leap = new Date('2024-01-31T10:00:00.000Z');
    const febLeap = addCalendarMonthsIst(jan31Leap, 1);
    expect(getIstDateParts(febLeap)).toEqual({ year: 2024, month: 2, day: 29 });
  });
});

describe('Automatic & Manual Member Status Logic', () => {
  it('computes ACTIVE when an active membership ends today or later, and INACTIVE when expired', () => {
    const now = new Date('2026-12-13T10:00:00.000Z');
    expect(
      computeAutoMemberStatus(
        {
          currentStatus: 'INACTIVE',
          isManualOverride: false,
          memberships: [{ status: 'ACTIVE', endDate: new Date('2026-12-15T00:00:00.000Z') }],
        },
        now
      )
    ).toBe('ACTIVE');

    expect(
      computeAutoMemberStatus(
        {
          currentStatus: 'ACTIVE',
          isManualOverride: false,
          memberships: [{ status: 'ACTIVE', endDate: new Date('2026-12-10T00:00:00.000Z') }],
        },
        now
      )
    ).toBe('INACTIVE');
  });

  it('respects manual override and ARCHIVED status', () => {
    const now = new Date('2026-12-13T10:00:00.000Z');
    expect(
      computeAutoMemberStatus(
        {
          currentStatus: 'INACTIVE',
          isManualOverride: true,
          memberships: [{ status: 'ACTIVE', endDate: new Date('2026-12-25T00:00:00.000Z') }],
        },
        now
      )
    ).toBe('INACTIVE');

    expect(
      computeAutoMemberStatus(
        {
          currentStatus: 'ARCHIVED',
          isManualOverride: false,
          memberships: [{ status: 'ACTIVE', endDate: new Date('2026-12-25T00:00:00.000Z') }],
        },
        now
      )
    ).toBe('ARCHIVED');
  });
});
