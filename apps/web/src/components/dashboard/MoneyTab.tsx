'use client';

import React from 'react';
import Link from 'next/link';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LineChart,
  Line,
} from 'recharts';
import { IndianRupee, Wallet, TrendingUp, AlertCircle, Download, Printer, Plus } from 'lucide-react';
import { motion } from 'framer-motion';
import { CountUp } from '@/components/ui/CountUp';
import { Skeleton } from '@/components/ui/Status';
import { downloadCsv, formatCurrency, formatDate } from '@/lib/format';

export interface MoneyDashboardData {
  kpis: {
    collection: { amount: number; changePct?: number; sparkline?: number[] };
    spending: { amount: number; changePct?: number; sparkline?: number[] };
    netProfit: { amount: number; changePct?: number; sparkline?: number[] };
    pendingDues: { amount: number; count: number; sparkline?: number[] };
  };
  charts: {
    collectionVsSpendingTrend: Array<{ label: string; collection: number; spending: number }>;
    netProfitTrend?: Array<{ label: string; netProfit: number }>;
    revenueByPlan: Array<{ name: string; amount: number }>;
    paymentModeSplit: Array<{ method: string; amount: number; count: number }>;
    spendByCategory: Array<{ category?: string; name?: string; color?: string; amount: number }>;
    duesAgeing: Array<{ bucket: string; amount: number; count: number }>;
    topCollectors: Array<{ name: string; amount: number; count: number }>;
    dailyHeatCalendar: Array<{ date: string; amount: number }>;
    monthlyReport: Array<{
      month: string;
      collection: number;
      spending: number;
      netProfit: number;
      newMembers: number;
    }>;
  };
  recentTransactions: Array<{
    id: string;
    memberId: string;
    memberName: string;
    amount: number;
    method: string;
    paidAt: string;
  }>;
}

interface MoneyTabProps {
  data?: MoneyDashboardData | null;
  loading?: boolean;
  onCollectFee: () => void;
  onAddSpend: () => void;
}

const COLORS = ['#ffc8dd', '#D1F568', '#CDB4DB', '#F59E0B', '#8996AD'];

function MiniSpark({ data, color }: { data?: number[]; color: string }) {
  const pts = (data && data.length > 0 ? data : [0, 0, 0, 0]).map((v, i) => ({ i, v }));
  return (
    <div className="h-8 w-20">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={pts}>
          <Line type="monotone" dataKey="v" stroke={color} strokeWidth={1.75} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MoneyTab({ data, loading, onCollectFee, onAddSpend }: MoneyTabProps) {
  const kpis = data?.kpis;

  const handleExportMonthlyCsv = () => {
    const rows = data?.charts?.monthlyReport || [];
    if (!rows.length) return;
    const header = 'Month,Collection,Spending,Net Profit,New Members\n';
    const body = rows
      .map((r) => `"${r.month}",${r.collection},${r.spending},${r.netProfit},${r.newMembers}`)
      .join('\n');
    downloadCsv(header + body, 'monthly-financial-report.csv');
  };

  return (
    <div className="space-y-6">
      {/* Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-4">
        <span className="text-xs font-medium text-[#8996AD]">Money actions</span>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onCollectFee}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#ffc8dd] px-3.5 py-1.5 text-xs font-medium text-[#0A1020] hover:bg-[#ffc8dd]"
          >
            <IndianRupee className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Collect fee</span>
          </button>
          <button
            type="button"
            onClick={onAddSpend}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#D1F568] px-3.5 py-1.5 text-xs font-semibold text-[#0A1020]"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Add spend</span>
          </button>
        </div>
      </div>

      {/* 4 Clickable KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            key: 'collection',
            href: '/dashboard/drilldown/collection',
            label: 'Total collection',
            icon: IndianRupee,
            val: kpis?.collection?.amount ?? 0,
            sub: 'Lifetime collection (fees & payments)',
            spark: kpis?.collection?.sparkline,
            color: '#D1F568',
          },
          {
            key: 'spending',
            href: '/dashboard/drilldown/spending',
            label: 'Total spending',
            icon: Wallet,
            val: kpis?.spending?.amount ?? 0,
            pct: kpis?.spending?.changePct,
            spark: kpis?.spending?.sparkline,
            color: '#F43F5E',
          },
          {
            key: 'net-profit',
            href: '/dashboard/drilldown/net-profit',
            label: 'Net profit',
            icon: TrendingUp,
            val: kpis?.netProfit?.amount ?? 0,
            pct: kpis?.netProfit?.changePct,
            spark: kpis?.netProfit?.sparkline,
            color: '#ffc8dd',
          },
          {
            key: 'pending-dues',
            href: '/expired-members',
            label: 'Pending dues',
            icon: AlertCircle,
            val: kpis?.pendingDues?.amount ?? 0,
            sub: `${kpis?.pendingDues?.count ?? 0} unpaid · view expired`,
            spark: kpis?.pendingDues?.sparkline,
            color: '#F59E0B',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.key}
              className="transition-transform duration-150 hover:-translate-y-0.5"
            >
              <Link
                href={card.href}
                className="block rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 shadow-sm hover:border-[#D1F568]/50 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm text-[#8996AD]">{card.label}</span>
                  <Icon className="h-4 w-4 text-[#ffc8dd]" strokeWidth={1.5} />
                </div>
                {loading ? (
                  <Skeleton className="mt-3 h-8 w-28" />
                ) : (
                  <div className="mt-2 flex items-end justify-between gap-2">
                    <div>
                      <p className="text-2xl font-semibold text-[#CDB4DB] tabular-nums">
                        <CountUp value={card.val} formatter={(n) => formatCurrency(n)} />
                      </p>
                      <p className="mt-1 text-xs text-[#D1F568] tabular-nums">
                        {card.sub
                          ? card.sub
                          : typeof card.pct === 'number'
                          ? `${card.pct >= 0 ? '+' : ''}${card.pct}% vs previous`
                          : 'View drill-down'}
                      </p>
                    </div>
                    <MiniSpark data={card.spark} color={card.color} />
                  </div>
                )}
              </Link>
            </div>
          );
        })}
      </div>

      {/* Collection vs Spending & Net Profit Trend */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5">
          <h2 className="text-sm font-medium text-[#CDB4DB] mb-4">Collection vs spending</h2>
          {loading ? (
            <Skeleton className="h-64 w-full" />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.charts?.collectionVsSpendingTrend || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(205,180,219,0.08)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#8996AD' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#8996AD' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#151F35',
                      border: '1px solid rgba(205,180,219,0.12)',
                      borderRadius: '10px',
                      color: '#CDB4DB',
                    }}
                  />
                  <Bar dataKey="collection" name="Collection" fill="#ffc8dd" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="spending" name="Spending" fill="#D1F568" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5">
          <h2 className="text-sm font-medium text-[#CDB4DB] mb-4">Net profit trend</h2>
          {loading ? (
            <Skeleton className="h-64 w-full" />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data?.charts?.netProfitTrend || data?.charts?.collectionVsSpendingTrend || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(205,180,219,0.08)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#8996AD' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#8996AD' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#151F35',
                      border: '1px solid rgba(205,180,219,0.12)',
                      borderRadius: '10px',
                      color: '#CDB4DB',
                    }}
                  />
                  <Area type="monotone" dataKey="netProfit" stroke="#D1F568" fill="rgba(209,245,104,0.12)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Dues Ageing + Spend by Category */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">

        <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5">
          <h3 className="text-sm font-medium text-[#CDB4DB] mb-3">Dues ageing</h3>
          <div className="space-y-3 mt-4">
            {(data?.charts?.duesAgeing || []).map((b) => (
              <div key={b.bucket} className="flex items-center justify-between text-xs border-b border-[#CDB4DB]/[0.06] pb-2">
                <span className="text-[#8996AD]">{b.bucket} days ({b.count})</span>
                <span className="font-medium text-amber-300 tabular-nums">{formatCurrency(b.amount)}</span>
              </div>
            ))}
          </div>
          <h3 className="text-sm font-medium text-[#CDB4DB] mt-5 mb-2">Top collectors</h3>
          <div className="space-y-2 text-xs">
            {(data?.charts?.topCollectors || []).map((c) => (
              <div key={c.name} className="flex justify-between">
                <span className="text-[#8996AD]">{c.name} ({c.count})</span>
                <span className="text-[#D1F568] tabular-nums">{formatCurrency(c.amount)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5">
          <h3 className="text-sm font-medium text-[#CDB4DB] mb-3">Spend by category</h3>
          <div className="space-y-2.5 text-xs">
            {(data?.charts?.spendByCategory || []).length === 0 ? (
              <p className="text-[#8996AD]">No spend recorded in this period.</p>
            ) : (
              (data?.charts?.spendByCategory || []).map((s, idx) => {
                const label = s.category || s.name || 'Other';
                return (
                  <div
                    key={`${label}-${idx}`}
                    className="flex items-center justify-between gap-2 border-b border-[#CDB4DB]/[0.06] pb-2"
                  >
                    <span className="flex items-center gap-2 text-[#CDB4DB] min-w-0">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: s.color || COLORS[idx % COLORS.length] }}
                      />
                      <span className="truncate">{label}</span>
                    </span>
                    <span className="font-medium text-rose-300 tabular-nums shrink-0">
                      {formatCurrency(s.amount)}
                    </span>
                  </div>
                );
              })
            )}
          </div>
          <h3 className="text-sm font-medium text-[#CDB4DB] mt-5 mb-2">Recent transactions</h3>
          <div className="space-y-2.5 text-xs max-h-44 overflow-y-auto">
            {(data?.recentTransactions || []).length === 0 ? (
              <p className="text-[#8996AD]">No recent transactions.</p>
            ) : (
              (data?.recentTransactions || []).slice(0, 8).map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 border-b border-[#CDB4DB]/[0.06] pb-1.5 last:border-0"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/members/${t.memberId}`}
                      className="block truncate font-medium text-[#CDB4DB] hover:text-[#ffc8dd]"
                    >
                      {t.memberName || 'Walk-in'}
                    </Link>
                    <span className="text-[11px] text-[#8996AD]">
                      {t.method} · {formatDate(t.paidAt)}
                    </span>
                  </div>
                  <span className="font-medium text-[#D1F568] tabular-nums shrink-0">
                    {formatCurrency(t.amount)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Monthly Report Table */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-12 rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#CDB4DB]/[0.08] px-5 py-3.5">
            <h3 className="text-sm font-medium text-[#CDB4DB]">Monthly report</h3>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleExportMonthlyCsv}
                className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] px-2.5 py-1 text-xs text-[#CDB4DB]"
              >
                <Download className="h-3 w-3" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] px-2.5 py-1 text-xs text-[#CDB4DB]"
              >
                <Printer className="h-3 w-3" />
                <span>PDF</span>
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#151F35] text-[#8996AD]">
                <tr>
                  <th className="px-4 py-2.5">Month</th>
                  <th className="px-4 py-2.5 text-right">Collection</th>
                  <th className="px-4 py-2.5 text-right">Spending</th>
                  <th className="px-4 py-2.5 text-right">Net profit</th>
                  <th className="px-4 py-2.5 text-right">New members</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#CDB4DB]/[0.06]">
                {(data?.charts?.monthlyReport || []).map((r) => (
                  <tr key={r.month}>
                    <td className="px-4 py-2.5 font-medium text-[#CDB4DB]">{r.month}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-[#D1F568]">
                      {formatCurrency(r.collection)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-rose-300">
                      {formatCurrency(r.spending)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-[#CDB4DB]">
                      {formatCurrency(r.netProfit)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-[#8996AD]">
                      {r.newMembers}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
