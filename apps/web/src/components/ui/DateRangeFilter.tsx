'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Calendar, GitCompare } from 'lucide-react';
import {
  format,
  startOfMonth,
  endOfMonth,
  subMonths,
  startOfQuarter,
  startOfYear,
  subDays,
} from 'date-fns';

export type DatePreset =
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

export interface DateRangeValue {
  preset: DatePreset;
  from: string;
  to: string;
  compare: boolean;
}

const PRESETS: Array<{ value: DatePreset; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'this_quarter', label: 'This Quarter' },
  { value: 'this_year', label: 'This Year' },
  { value: 'financial_year', label: 'Financial Year' },
  { value: 'custom', label: 'Custom' },
];

const STORAGE_KEY = 'gymos_date_range';

export function resolvePresetDates(preset: DatePreset): { from: string; to: string } {
  const now = new Date();
  const fmt = (d: Date) => format(d, 'yyyy-MM-dd');

  switch (preset) {
    case 'today':
      return { from: fmt(now), to: fmt(now) };
    case 'yesterday': {
      const y = subDays(now, 1);
      return { from: fmt(y), to: fmt(y) };
    }
    case '7d':
      return { from: fmt(subDays(now, 6)), to: fmt(now) };
    case '30d':
      return { from: fmt(subDays(now, 29)), to: fmt(now) };
    case 'this_month':
      return { from: fmt(startOfMonth(now)), to: fmt(now) };
    case 'last_month': {
      const prev = subMonths(now, 1);
      return { from: fmt(startOfMonth(prev)), to: fmt(endOfMonth(prev)) };
    }
    case 'this_quarter':
      return { from: fmt(startOfQuarter(now)), to: fmt(now) };
    case 'this_year':
      return { from: fmt(startOfYear(now)), to: fmt(now) };
    case 'financial_year': {
      const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
      return { from: `${fyStartYear}-04-01`, to: fmt(now) };
    }
    default:
      return { from: fmt(subDays(now, 29)), to: fmt(now) };
  }
}

// Pure deterministic SSR-safe initializer (never reads window/localStorage during render!)
export function getInitialDateRange(): DateRangeValue {
  const def = resolvePresetDates('this_month');
  return { preset: 'this_month', from: def.from, to: def.to, compare: true };
}

interface DateRangeFilterProps {
  value: DateRangeValue;
  onChange: (next: DateRangeValue) => void;
  showCompare?: boolean;
}

export function DateRangeFilter({ value, onChange, showCompare = true }: DateRangeFilterProps) {
  const [mounted, setMounted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hydratedRef = useRef(false);

  // Hydrate from URL or localStorage strictly after mount to avoid SSR hydration mismatch
  useEffect(() => {
    setMounted(true);
    if (hydratedRef.current) return;
    hydratedRef.current = true;

    try {
      const params = new URLSearchParams(window.location.search);
      const pFrom = params.get('from');
      const pTo = params.get('to');
      const pPreset = params.get('preset') as DatePreset | null;
      const pCompare = params.get('compare');

      if (pPreset && PRESETS.some((x) => x.value === pPreset)) {
        const resolved =
          pPreset === 'custom' && pFrom && pTo
            ? { from: pFrom, to: pTo }
            : resolvePresetDates(pPreset);
        onChange({
          preset: pPreset,
          from: resolved.from,
          to: resolved.to,
          compare: pCompare !== 'false',
        });
        return;
      }

      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as DateRangeValue;
        if (parsed.preset && parsed.from && parsed.to) {
          onChange(parsed);
        }
      }
    } catch {
      // ignore storage/URL errors
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!mounted) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
      const url = new URL(window.location.href);
      url.searchParams.set('preset', value.preset);
      url.searchParams.set('from', value.from);
      url.searchParams.set('to', value.to);
      url.searchParams.set('compare', String(value.compare));
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore
    }
  }, [mounted, value]);

  const handlePreset = (preset: DatePreset) => {
    setError(null);
    if (preset === 'custom') {
      onChange({ ...value, preset: 'custom' });
      return;
    }
    const { from, to } = resolvePresetDates(preset);
    onChange({ ...value, preset, from, to });
  };

  const handleCustomDate = (field: 'from' | 'to', nextDate: string) => {
    const nextFrom = field === 'from' ? nextDate : value.from;
    const nextTo = field === 'to' ? nextDate : value.to;
    if (nextFrom && nextTo && nextFrom > nextTo) {
      setError('Start date must be before end date');
      return;
    }
    setError(null);
    onChange({ ...value, preset: 'custom', from: nextFrom, to: nextTo });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1.5 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-1.5">
        <Calendar className="h-3.5 w-3.5 text-[#ffc8dd]" strokeWidth={1.5} />
        <select
          value={value.preset}
          onChange={(e) => handlePreset(e.target.value as DatePreset)}
          aria-label="Date range preset"
          className="bg-transparent text-xs font-medium text-[#CDB4DB] focus:outline-none"
        >
          {PRESETS.map((p) => (
            <option key={p.value} value={p.value} className="bg-[#151F35] text-[#CDB4DB]">
              {p.label}
            </option>
          ))}
        </select>
      </div>

      {mounted && value.preset === 'custom' && (
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={value.from}
            onChange={(e) => handleCustomDate('from', e.target.value)}
            className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-2.5 py-1.5 text-xs text-[#CDB4DB]"
          />
          <span className="text-xs text-[#8996AD]">to</span>
          <input
            type="date"
            value={value.to}
            onChange={(e) => handleCustomDate('to', e.target.value)}
            className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-2.5 py-1.5 text-xs text-[#CDB4DB]"
          />
        </div>
      )}

      {showCompare && (
        <button
          type="button"
          onClick={() => onChange({ ...value, compare: !value.compare })}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
            value.compare
              ? 'border-[#D1F568]/40 bg-[#D1F568]/15 text-[#D1F568]'
              : 'border-[#CDB4DB]/[0.08] bg-[#1B2942] text-[#8996AD] hover:text-[#CDB4DB]'
          }`}
        >
          <GitCompare className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>Compare</span>
        </button>
      )}

      {error && <span className="text-xs text-rose-400">{error}</span>}
    </div>
  );
}
