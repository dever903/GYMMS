'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { History, Download, ShieldAlert, Search } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { DateRangeFilter, DateRangeValue, getInitialDateRange } from '@/components/ui/DateRangeFilter';
import { EmptyState, Skeleton } from '@/components/ui/Status';
import { apiFetch, ApiError } from '@/lib/api';
import { downloadCsv, formatCurrency, formatDate, formatDateTime } from '@/lib/format';
import { useToast } from '@/components/ui/Toast';

interface ActivityEntry {
  id: string;
  action: string;
  entityType: string;
  entityId?: string;
  actorName?: string;
  actorRole?: string;
  ip?: string;
  device?: string;
  isSuspicious?: boolean;
  summary?: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  createdAt: string;
}

const CURRENCY_KEYS = new Set([
  'amount',
  'paidAmount',
  'dueAmount',
  'discount',
  'price',
  'totalAmount',
  'salaryAmount',
  'monthlyBudget',
]);

const DATE_KEYS = new Set(['startDate', 'endDate', 'dueDate', 'paidAt', 'incurredAt', 'date']);
const IGNORED_KEYS = new Set([
  'id',
  'gymId',
  'branchId',
  'memberId',
  'planId',
  'categoryId',
  'referenceId',
  'kind',
  'isDeleted',
  'createdAt',
  'updatedAt',
  'passwordHash',
]);

function formatFieldLabel(key: string): string {
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/_/g, ' ')
    .replace(/^./, (s) => s.toUpperCase())
    .trim();
}

function formatFieldValue(key: string, val: unknown): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (CURRENCY_KEYS.has(key) && !Number.isNaN(Number(val))) {
    return formatCurrency(Number(val));
  }
  if (DATE_KEYS.has(key) && typeof val === 'string') {
    return formatDate(val);
  }
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

function buildHumanChanges(
  before?: Record<string, unknown> | null,
  after?: Record<string, unknown> | null
): Array<{ label: string; from?: string; to: string }> {
  const b = before || {};
  const a = after || {};
  const isPureDelete = Object.keys(b).length > 0 && Object.keys(a).length === 0;
  const keys = Array.from(new Set([...Object.keys(b), ...Object.keys(a)])).filter(
    (k) => !IGNORED_KEYS.has(k)
  );

  if (isPureDelete) {
    return keys.slice(0, 4).map((k) => ({
      label: formatFieldLabel(k),
      to: formatFieldValue(k, b[k]),
    }));
  }

  const results: Array<{ label: string; from?: string; to: string }> = [];
  for (const k of keys) {
    const hasBefore = k in b && b[k] !== undefined;
    const hasAfter = k in a && a[k] !== undefined;
    const fromStr = hasBefore ? formatFieldValue(k, b[k]) : undefined;
    const toStr = hasAfter ? formatFieldValue(k, a[k]) : 'Removed';
    if (fromStr === toStr) continue;
    results.push({ label: formatFieldLabel(k), from: fromStr, to: toStr });
    if (results.length >= 6) break;
  }
  return results;
}

export default function ActivityLogPage() {
  const { toast } = useToast();
  const [dateRange, setDateRange] = useState<DateRangeValue>(getInitialDateRange);
  const [logs, setLogs] = useState<ActivityEntry[]>([]);
  const [todayCount, setTodayCount] = useState(0);
  const [suspiciousCount, setSuspiciousCount] = useState(0);
  const [search, setSearch] = useState('');
  const [suspiciousOnly, setSuspiciousOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        from: dateRange.from,
        to: dateRange.to,
      });
      if (search.trim()) params.set('search', search.trim());
      if (suspiciousOnly) params.set('suspiciousOnly', 'true');

      const res = await apiFetch<{
        logs: ActivityEntry[];
        todaySummary?: { totalActions?: number; suspiciousCount?: number };
      }>(`/activity-log?${params.toString()}`);

      setLogs(res.logs || []);
      setTodayCount(res.todaySummary?.totalActions ?? 0);
      setSuspiciousCount(res.todaySummary?.suspiciousCount ?? 0);
    } catch (err) {
      toast({
        title: 'Failed to load activity log',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [dateRange.from, dateRange.to, search, suspiciousOnly, toast]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleExport = () => {
    if (logs.length === 0) return;
    const header = 'Timestamp,Actor,Role,Action,Entity,IP,Suspicious\n';
    const body = logs
      .map(
        (l) =>
          `"${formatDateTime(l.createdAt)}","${l.actorName || 'System'}","${
            l.actorRole || ''
          }","${l.action}","${l.entityType}","${l.ip || ''}",${Boolean(l.isSuspicious)}`
      )
      .join('\n');
    downloadCsv(header + body, `activity-log-${dateRange.from}.csv`);
    toast({ title: 'Activity log exported', variant: 'success' });
  };

  return (
    <AppShell
      title="Activity log"
      subtitle="Immutable audit trail with human-readable change history"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <DateRangeFilter value={dateRange} onChange={setDateRange} showCompare={false} />
          <button
            type="button"
            onClick={handleExport}
            disabled={logs.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-1.5 text-xs font-medium text-[#CDB4DB] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Export CSV</span>
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5">
            <p className="text-xs text-[#8996AD]">Events today</p>
            <p className="mt-1 text-2xl font-semibold text-[#CDB4DB] tabular-nums">{todayCount}</p>
          </div>
          <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5">
            <p className="text-xs text-[#8996AD]">Suspicious / sensitive actions</p>
            <p className="mt-1 text-2xl font-semibold text-amber-400 tabular-nums">
              {suspiciousCount}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8996AD]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by actor, action, or entity"
              className="w-full rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] py-2 pl-9 pr-3 text-sm text-[#CDB4DB] placeholder:text-[#8996AD]"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[#CDB4DB] cursor-pointer">
            <input
              type="checkbox"
              checked={suspiciousOnly}
              onChange={(e) => setSuspiciousOnly(e.target.checked)}
              className="rounded text-[#ffc8dd]"
            />
            <span>Suspicious only</span>
          </label>
        </div>

        <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-5 space-y-3">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : logs.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={History}
                title="No audit events"
                description="No activity records match the selected date range or filter."
              />
            </div>
          ) : (
            <div className="divide-y divide-[#CDB4DB]/[0.06]">
              {logs.map((log) => {
                const changes = buildHumanChanges(log.before, log.after);
                const actUpper = log.action.toUpperCase();
                const verb = actUpper.includes('DELETE') || actUpper.includes('ARCHIVE') || actUpper.includes('DEACTIVATE')
                  ? 'Deleted'
                  : actUpper.includes('EDIT') || actUpper.includes('UPDATE') || actUpper.includes('RENEW') || actUpper.includes('EXTEND')
                    ? 'Edited'
                    : actUpper.includes('ADD') || actUpper.includes('CREATE') || actUpper.includes('ACCEPT') || actUpper.includes('RECORD')
                      ? 'Added'
                      : log.action.replace(/_/g, ' ');
                const verbStyle =
                  verb === 'Deleted'
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                    : verb === 'Edited'
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';

                return (
                  <div
                    key={log.id}
                    className={`p-4 text-sm ${log.isSuspicious ? 'bg-amber-500/5' : ''}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {log.isSuspicious && (
                          <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0" />
                        )}
                        <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${verbStyle}`}>
                          {verb}
                        </span>
                        <span className="font-medium text-[#CDB4DB]">
                          {log.actorName || 'Staff'}
                        </span>
                        <span className="text-xs text-[#8996AD]">
                          {verb.toLowerCase()} {log.entityType.toLowerCase()}
                          {log.summary ? ` — ${log.summary}` : ''}
                        </span>
                      </div>
                      <span className="text-xs text-[#8996AD] tabular-nums">
                        {formatDateTime(log.createdAt)}
                      </span>
                    </div>

                    {changes.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {changes.map((ch) => (
                          <div
                            key={ch.label}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#151F35] px-2.5 py-1 text-xs"
                          >
                            <span className="text-[#8996AD]">{ch.label}:</span>
                            {ch.from ? (
                              <>
                                <span className="text-rose-300 line-through">{ch.from}</span>
                                <span className="text-[#8996AD]">→</span>
                                <span className="font-medium text-[#D1F568]">{ch.to}</span>
                              </>
                            ) : (
                              <span className="font-medium text-[#CDB4DB]">{ch.to}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
