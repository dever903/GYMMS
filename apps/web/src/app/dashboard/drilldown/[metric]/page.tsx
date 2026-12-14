'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Download,
  Printer,
  Search,
  Sparkles,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { DateRangeFilter, DateRangeValue, getInitialDateRange } from '@/components/ui/DateRangeFilter';
import { EmptyState, Skeleton, StatusBadge } from '@/components/ui/Status';
import { apiFetch, ApiError } from '@/lib/api';
import { downloadCsv, formatCurrency, formatDate } from '@/lib/format';
import { useToast } from '@/components/ui/Toast';

interface DrilldownResponse {
  metric: string;
  title: string;
  summary: {
    totalCount: number;
    totalAmount?: number;
    changePct?: number | null;
  };
  insights: string[];
  breakdown: Array<{ label: string; value: number; pct?: number }>;
  columns?: Array<{ key: string; label: string; type?: 'currency' | 'date' | 'status' | 'text' }>;
  rows: Array<Record<string, unknown>>;
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export default function DrilldownPage() {
  const params = useParams<{ metric: string }>();
  const metric = params.metric;
  const { toast } = useToast();

  const [dateRange, setDateRange] = useState<DateRangeValue>(getInitialDateRange);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<DrilldownResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDrilldown = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        from: dateRange.from,
        to: dateRange.to,
        page: String(page),
        limit: '25',
      });
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiFetch<DrilldownResponse>(
        `/dashboard/drilldown/${encodeURIComponent(metric)}?${qs.toString()}`
      );
      setData(res);
    } catch (err) {
      toast({
        title: 'Failed to load drill-down',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [metric, dateRange.from, dateRange.to, page, search, toast]);

  useEffect(() => {
    loadDrilldown();
  }, [loadDrilldown]);

  const derivedColumns: Array<{
    key: string;
    label: string;
    type?: 'currency' | 'date' | 'status' | 'text';
  }> =
    data?.columns ||
    (data?.rows?.[0]
      ? Object.keys(data.rows[0])
          .filter((k) => k !== 'id' && k !== 'memberId')
          .map((k) => ({
            key: k,
            label: k.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase()),
            type: k.toLowerCase().includes('amount') || k.toLowerCase().includes('due')
              ? ('currency' as const)
              : k.toLowerCase().includes('date') || k.toLowerCase().includes('at')
              ? ('date' as const)
              : k.toLowerCase() === 'status'
              ? ('status' as const)
              : ('text' as const),
          }))
      : []);

  const handleExportCsv = () => {
    if (!data || data.rows.length === 0) return;
    const cols = derivedColumns;
    const header = cols.map((c) => `"${c.label}"`).join(',') + '\n';
    const body = data.rows
      .map((r) => cols.map((c) => `"${String(r[c.key] ?? '')}"`).join(','))
      .join('\n');
    downloadCsv(header + body, `drilldown-${metric}-${dateRange.from}.csv`);
    toast({ title: 'Drill-down CSV exported', variant: 'success' });
  };

  return (
    <AppShell
      title={data?.title || `Metric · ${metric}`}
      subtitle={`${formatDate(dateRange.from)} to ${formatDate(dateRange.to)}`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <DateRangeFilter value={dateRange} onChange={setDateRange} showCompare={false} />
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-1.5 text-xs font-medium text-[#CDB4DB]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Dashboard</span>
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Summary Header + Insights */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4 rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5">
            <p className="text-xs text-[#8996AD]">Total records</p>
            {loading ? (
              <Skeleton className="mt-2 h-8 w-24" />
            ) : (
              <p className="mt-1 text-3xl font-semibold text-[#CDB4DB] tabular-nums">
                {data?.summary?.totalCount ?? 0}
              </p>
            )}
            {typeof data?.summary?.totalAmount === 'number' && (
              <p className="mt-1 text-sm font-medium text-[#D1F568] tabular-nums">
                {formatCurrency(data.summary.totalAmount)}
              </p>
            )}
          </div>

          <div className="lg:col-span-8 rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5">
            <div className="flex items-center gap-2 text-xs font-medium text-[#D1F568] mb-2">
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Key insights</span>
            </div>
            {loading ? (
              <Skeleton className="h-14 w-full" />
            ) : (data?.insights?.length ?? 0) === 0 ? (
              <p className="text-sm text-[#8996AD]">No additional insights for this period.</p>
            ) : (
              <ul className="space-y-1.5 text-sm text-[#CDB4DB]">
                {data!.insights.map((ins, i) => (
                  <li key={i}>· {ins}</li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Breakdown Strip */}
        {(data?.breakdown?.length ?? 0) > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {data!.breakdown.map((b) => (
              <div
                key={b.label}
                className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-3.5"
              >
                <p className="text-xs text-[#8996AD] truncate">{b.label}</p>
                <p className="mt-1 text-base font-semibold text-[#CDB4DB] tabular-nums">
                  {typeof data?.summary?.totalAmount === 'number'
                    ? formatCurrency(b.value)
                    : b.value}
                  {typeof b.pct === 'number' ? ` (${b.pct}%)` : ''}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8996AD]" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search rows..."
              className="w-full rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] py-2 pl-9 pr-3 text-sm text-[#CDB4DB] placeholder:text-[#8996AD]"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-1.5 text-xs font-medium text-[#CDB4DB]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-1.5 text-xs font-medium text-[#CDB4DB]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print / PDF</span>
            </button>
          </div>
        </div>

        {/* Drilldown Table */}
        <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-5 space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : !data || data.rows.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={Search}
                title="No matching rows"
                description="Try expanding your date range or clearing the search filter."
              />
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#CDB4DB]/[0.08] bg-[#151F35] text-xs text-[#8996AD]">
                    <tr>
                      {derivedColumns.map((c) => (
                        <th key={c.key} className="px-4 py-3">
                          {c.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#CDB4DB]/[0.06]">
                    {data.rows.map((row, idx) => {
                      const memberId = row.memberId ? String(row.memberId) : null;
                      return (
                        <tr key={String(row.id || idx)} className="hover:bg-[#CDB4DB]/[0.03]">
                          {derivedColumns.map((c, colIdx) => {
                            const val = row[c.key];
                            const content =
                              c.type === 'currency' ? (
                                <span className="tabular-nums font-medium">
                                  {formatCurrency(Number(val || 0))}
                                </span>
                              ) : c.type === 'date' ? (
                                <span className="tabular-nums text-[#8996AD]">
                                  {formatDate(String(val || ''))}
                                </span>
                              ) : c.type === 'status' ? (
                                <StatusBadge status={String(val || '')} />
                              ) : (
                                <span>{String(val ?? '—')}</span>
                              );

                            return (
                              <td key={c.key} className="px-4 py-3">
                                {colIdx === 0 && memberId ? (
                                  <Link
                                    href={`/members/${memberId}`}
                                    className="font-medium text-[#ffc8dd] hover:underline"
                                  >
                                    {content}
                                  </Link>
                                ) : (
                                  content
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {data.pagination.totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-[#CDB4DB]/[0.08] px-4 py-3 text-xs text-[#8996AD]">
                  <span className="tabular-nums">
                    Page {data.pagination.page} of {data.pagination.totalPages}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => p - 1)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] px-2.5 py-1 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      <span>Prev</span>
                    </button>
                    <button
                      type="button"
                      disabled={page >= data.pagination.totalPages}
                      onClick={() => setPage((p) => p + 1)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] px-2.5 py-1 disabled:opacity-40"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
