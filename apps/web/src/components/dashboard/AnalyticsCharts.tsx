'use client';

import React from 'react';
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
} from 'recharts';
import { DashboardCharts } from '@/types/dashboard';
import { formatCurrency } from '@/lib/format';
import { Skeleton } from '@/components/ui/Status';

interface AnalyticsChartsProps {
  charts?: DashboardCharts;
  loading?: boolean;
  restrictedFinancials?: boolean;
}

const CHART_COLORS = ['#2563EB', '#10B981', '#0F172A', '#F59E0B', '#64748B'];

export function AnalyticsCharts({
  charts,
  loading,
  restrictedFinancials,
}: AnalyticsChartsProps) {
  return (
    <div id="charts" className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Revenue Trend */}
        <div className="lg:col-span-7 rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-slate-800 bg-[#1B2942] dark:bg-slate-900 p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-medium text-[#CDB4DB] dark:text-slate-100">
                Revenue trend
              </h2>
              <p className="text-xs text-[#8996AD] dark:text-slate-400">
                Completed collections across recent periods
              </p>
            </div>
          </div>
          {restrictedFinancials ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
              Revenue chart restricted for your role
            </div>
          ) : loading ? (
            <Skeleton className="h-64 w-full" />
          ) : (charts?.revenueTrend?.length ?? 0) === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
              No revenue data available
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={charts?.revenueTrend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    tickLine={false}
                    axisLine={{ stroke: '#E2E8F0' }}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => `₹${v}`}
                    width={64}
                  />
                  <Tooltip
                    formatter={(value: number) => [formatCurrency(value), 'Revenue']}
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    stroke="#2563EB"
                    strokeWidth={2}
                    fill="#EFF6FF"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* New vs Expired */}
        <div className="lg:col-span-5 rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-slate-800 bg-[#1B2942] dark:bg-slate-900 p-5 shadow-sm">
          <div className="mb-4">
            <h2 className="text-sm font-medium text-[#CDB4DB] dark:text-slate-100">
              New vs expired memberships
            </h2>
            <p className="text-xs text-[#8996AD] dark:text-slate-400">
              Monthly acquisition and churn comparison
            </p>
          </div>
          {loading ? (
            <Skeleton className="h-64 w-full" />
          ) : (charts?.newVsExpiredByMonth?.length ?? 0) === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
              No monthly comparison data
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={charts?.newVsExpiredByMonth}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    tickLine={false}
                    axisLine={{ stroke: '#E2E8F0' }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="newMembers" name="New" fill="#10B981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expiredMembers" name="Expired" fill="#0F172A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Plan Distribution + Payment Mode Split + Enquiry Conversion */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-slate-800 bg-[#1B2942] dark:bg-slate-900 p-5 shadow-sm">
          <h2 className="text-sm font-medium text-[#CDB4DB] dark:text-slate-100">
            Plan distribution
          </h2>
          <p className="text-xs text-[#8996AD] dark:text-slate-400">
            Active member share by membership plan
          </p>
          {loading ? (
            <Skeleton className="mt-4 h-48 w-full" />
          ) : (charts?.planDistribution?.length ?? 0) === 0 ? (
            <div className="flex h-48 items-center justify-center text-sm text-slate-400">
              No active plans
            </div>
          ) : (
            <div className="mt-3 flex flex-col sm:flex-row items-center gap-4">
              <div className="h-44 w-44 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={charts?.planDistribution}
                      dataKey="count"
                      nameKey="name"
                      innerRadius={45}
                      outerRadius={70}
                      paddingAngle={2}
                    >
                      {(charts?.planDistribution || []).map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex-1 space-y-2 w-full">
                {(charts?.planDistribution || []).map((p, idx) => (
                  <div key={p.name} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      <span className="truncate text-[#CDB4DB] dark:text-slate-300">{p.name}</span>
                    </div>
                    <span className="font-medium text-[#CDB4DB] dark:text-slate-100 tabular-nums">
                      {p.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-slate-800 bg-[#1B2942] dark:bg-slate-900 p-5 shadow-sm">
          <h2 className="text-sm font-medium text-[#CDB4DB] dark:text-slate-100">
            Payment mode split
          </h2>
          <p className="text-xs text-[#8996AD] dark:text-slate-400">
            Collections by UPI, Cash, Card, and Bank
          </p>
          {restrictedFinancials ? (
            <div className="flex h-48 items-center justify-center text-sm text-slate-400">
              Restricted
            </div>
          ) : loading ? (
            <Skeleton className="mt-4 h-48 w-full" />
          ) : (charts?.paymentModeSplit?.length ?? 0) === 0 ? (
            <div className="flex h-48 items-center justify-center text-sm text-slate-400">
              No payments recorded
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {(() => {
                const maxAmt = Math.max(
                  ...(charts?.paymentModeSplit || []).map((m) => m.amount),
                  1
                );
                return (charts?.paymentModeSplit || []).map((m) => (
                  <div key={m.method} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#CDB4DB] dark:text-slate-300">
                        {m.method}
                      </span>
                      <span className="text-[#CDB4DB] dark:text-slate-100 tabular-nums">
                        {formatCurrency(m.amount)} ({m.count})
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#ffc8dd]"
                        style={{ width: `${Math.round((m.amount / maxAmt) * 100)}%` }}
                      />
                    </div>
                  </div>
                ));
              })()}
            </div>
          )}
        </div>

        <div className="lg:col-span-3 rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-slate-800 bg-[#1B2942] dark:bg-slate-900 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-medium text-[#CDB4DB] dark:text-slate-100">
              Enquiry conversion
            </h2>
            <p className="text-xs text-[#8996AD] dark:text-slate-400">
              Leads converted to active members
            </p>
          </div>
          {loading ? (
            <Skeleton className="h-20 w-full" />
          ) : (
            <div className="my-4">
              <p className="text-4xl font-semibold text-[#ffc8dd] tabular-nums">
                {charts?.enquiryConversionRate?.ratePct ?? 0}%
              </p>
              <p className="mt-1 text-xs text-[#8996AD] dark:text-slate-400">
                {charts?.enquiryConversionRate?.converted ?? 0} of{' '}
                {charts?.enquiryConversionRate?.total ?? 0} enquiries converted
              </p>
            </div>
          )}
          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500"
              style={{ width: `${Math.min(100, charts?.enquiryConversionRate?.ratePct ?? 0)}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
