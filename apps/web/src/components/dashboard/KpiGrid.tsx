'use client';

import React from 'react';
import Link from 'next/link';
import {
  Users,
  UserPlus,
  IndianRupee,
  AlertCircle,
  Clock,
  CalendarClock,
  UserX,
  MessageSquarePlus,
  ArrowUpRight,
} from 'lucide-react';
import { ResponsiveContainer, LineChart, Line } from 'recharts';
import { CollectionPeriod, DashboardKpis, DashboardSettings } from '@/types/dashboard';
import { formatCurrency } from '@/lib/format';
import { useReveal, useSpotlight } from '@/lib/motion-prefs';
import { Skeleton } from '@/components/ui/Status';

interface KpiGridProps {
  kpis?: DashboardKpis;
  settings: DashboardSettings;
  collectionPeriod: CollectionPeriod;
  onCollectionPeriodChange: (period: CollectionPeriod) => void;
  onCardClick?: (target: string) => void;
  loading?: boolean;
  restrictedFinancials?: boolean;
}

function MiniSparkline({ data, color }: { data: number[]; color: string }) {
  const points = (data.length > 0 ? data : [0, 0, 0, 0]).map((v, i) => ({ i, v }));
  return (
    <div className="h-8 w-20 shrink-0">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points}>
          <Line
            type="monotone"
            dataKey="v"
            stroke={color}
            strokeWidth={1.75}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function KpiGrid({
  kpis,
  settings,
  collectionPeriod,
  onCollectionPeriodChange,
  onCardClick,
  loading,
  restrictedFinancials,
}: KpiGridProps) {
  const { ref: revealRef, visible } = useReveal(0.1);
  const { onMouseMove } = useSpotlight();
  const getInitials = (name: string) =>
    name
      .split(' ')
      .slice(0, 2)
      .map((n) => n[0]?.toUpperCase() || '')
      .join('');

  return (
    <div ref={revealRef} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {/* 1. Total Members */}
      <div
        onClick={() => onCardClick?.('members')}
        onMouseMove={onMouseMove}
        style={{ '--i': 0 } as React.CSSProperties}
        className={`stagger-item ${visible ? 'is-visible' : ''} card-lift-glow edge-light spotlight-card key-press cursor-pointer rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 shadow-sm hover:border-[#ffc8dd]/50`}
      >
        <div className="flex items-center justify-between">
          <span className="text-sm text-[#8996AD] dark:text-slate-400">Total members</span>
          <Users className="h-4 w-4 text-[#ffc8dd]" strokeWidth={1.5} />
        </div>
        {loading ? (
          <Skeleton className="mt-3 h-8 w-24" />
        ) : (
          <div className="mt-2 flex items-end justify-between gap-2">
            <div>
              <p className="text-2xl font-semibold text-[#CDB4DB] dark:text-slate-100 tabular-nums">
                {kpis?.totalMembers ?? 0}
              </p>
              <p className="mt-1 text-xs text-[#8996AD] dark:text-slate-400 tabular-nums">
                {kpis?.activeMembers ?? 0} active · {kpis?.inactiveMembers ?? 0} inactive
                {typeof kpis?.memberGrowthPct === 'number'
                  ? ` · ${kpis.memberGrowthPct >= 0 ? '+' : ''}${kpis.memberGrowthPct}%`
                  : ''}
              </p>
            </div>
            <MiniSparkline data={kpis?.sparklines?.members || []} color="#2563EB" />
          </div>
        )}
      </div>

      {/* 2. Today's New Members */}
      <Link
        href="/members"
        className="rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-slate-800 bg-[#1B2942] dark:bg-slate-900 p-5 shadow-sm hover:border-[#2563EB] transition-colors block"
      >
        <div className="flex items-center justify-between">
          <span className="text-sm text-[#8996AD] dark:text-slate-400">New members today</span>
          <UserPlus className="h-4 w-4 text-emerald-600" strokeWidth={1.5} />
        </div>
        {loading ? (
          <Skeleton className="mt-3 h-8 w-20" />
        ) : (
          <div className="mt-2 flex items-end justify-between gap-2">
            <div>
              <p className="text-2xl font-semibold text-[#CDB4DB] dark:text-slate-100 tabular-nums">
                {kpis?.todayNewMembersCount ?? 0}
              </p>
              <p className="mt-1 text-xs text-[#8996AD] dark:text-slate-400">Joined today</p>
            </div>
            <div className="flex -space-x-2">
              {(kpis?.todayNewMembers || []).slice(0, 4).map((m) => (
                <div
                  key={m.id}
                  title={m.fullName}
                  className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white dark:border-slate-900 bg-slate-100 dark:bg-slate-800 text-[10px] font-medium text-[#CDB4DB] dark:text-slate-200"
                >
                  {getInitials(m.fullName)}
                </div>
              ))}
            </div>
          </div>
        )}
      </Link>

      {/* 3. Total Collection */}
      <div className="rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-slate-800 bg-[#1B2942] dark:bg-slate-900 p-5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm text-[#8996AD] dark:text-slate-400">Total collection</span>
          <div className="flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] dark:border-slate-700 bg-[#151F35] dark:bg-slate-800 p-0.5 text-[11px]">
            {(['today', 'week', 'month', 'year'] as CollectionPeriod[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onCollectionPeriodChange(p)}
                className={`rounded-md px-1.5 py-0.5 capitalize transition-colors ${
                  collectionPeriod === p
                    ? 'bg-[#1B2942] dark:bg-slate-900 font-medium text-[#ffc8dd] shadow-sm'
                    : 'text-[#8996AD] hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {p === 'today' ? '1D' : p === 'week' ? '1W' : p === 'month' ? '1M' : '1Y'}
              </button>
            ))}
          </div>
        </div>
        {loading ? (
          <Skeleton className="mt-3 h-8 w-28" />
        ) : restrictedFinancials || !kpis?.collection ? (
          <div className="mt-2">
            <p className="text-lg font-medium text-slate-400">Restricted</p>
            <p className="mt-1 text-xs text-slate-400">Admin or accountant access only</p>
          </div>
        ) : (
          <div className="mt-2 flex items-end justify-between gap-2">
            <div>
              <p className="text-2xl font-semibold text-[#CDB4DB] dark:text-slate-100 tabular-nums">
                {formatCurrency(kpis.collection.amount)}
              </p>
              <p className="mt-1 text-xs text-emerald-600 tabular-nums">
                {typeof kpis.collection.changePct === 'number'
                  ? `${kpis.collection.changePct >= 0 ? '+' : ''}${
                      kpis.collection.changePct
                    }% vs previous`
                  : 'Completed payments'}
              </p>
            </div>
            <MiniSparkline
              data={kpis.collection.sparkline || kpis.sparklines?.collection || []}
              color="#10B981"
            />
          </div>
        )}
      </div>

      {/* 4. Pending Dues */}
      <div
        onClick={() => onCardClick?.('dues')}
        className="cursor-pointer rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-slate-800 bg-[#1B2942] dark:bg-slate-900 p-5 shadow-sm hover:border-[#2563EB] transition-colors"
      >
        <div className="flex items-center justify-between">
          <span className="text-sm text-[#8996AD] dark:text-slate-400">Pending dues</span>
          <AlertCircle className="h-4 w-4 text-amber-600" strokeWidth={1.5} />
        </div>
        {loading ? (
          <Skeleton className="mt-3 h-8 w-28" />
        ) : restrictedFinancials || !kpis?.pendingDues ? (
          <div className="mt-2">
            <p className="text-lg font-medium text-slate-400">Restricted</p>
            <p className="mt-1 text-xs text-slate-400">Admin or accountant access only</p>
          </div>
        ) : (
          <div className="mt-2 flex items-end justify-between gap-2">
            <div>
              <p className="text-2xl font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                {formatCurrency(kpis.pendingDues.totalAmount)}
              </p>
              <p className="mt-1 text-xs text-[#8996AD] dark:text-slate-400 tabular-nums">
                {kpis.pendingDues.count} unpaid or partial invoices
              </p>
            </div>
            <ArrowUpRight className="h-4 w-4 text-slate-400" strokeWidth={1.5} />
          </div>
        )}
      </div>

      {/* 5. Plans Expiring Today */}
      <div
        onClick={() => onCardClick?.('expiringToday')}
        className="cursor-pointer rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-slate-800 bg-[#1B2942] dark:bg-slate-900 p-5 shadow-sm hover:border-[#2563EB] transition-colors"
      >
        <div className="flex items-center justify-between">
          <span className="text-sm text-[#8996AD] dark:text-slate-400">Expiring today</span>
          <Clock className="h-4 w-4 text-rose-600" strokeWidth={1.5} />
        </div>
        {loading ? (
          <Skeleton className="mt-3 h-8 w-16" />
        ) : (
          <div className="mt-2 flex items-end justify-between gap-2">
            <div>
              <p className="text-2xl font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                {kpis?.expiringTodayCount ?? 0}
              </p>
              <p className="mt-1 text-xs text-[#8996AD] dark:text-slate-400">
                Requires renewal today
              </p>
            </div>
            <ArrowUpRight className="h-4 w-4 text-slate-400" strokeWidth={1.5} />
          </div>
        )}
      </div>

      {/* 6. Expiring Soon (dynamic X days) */}
      <div
        onClick={() => onCardClick?.('expiringSoon')}
        className="cursor-pointer rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-slate-800 bg-[#1B2942] dark:bg-slate-900 p-5 shadow-sm hover:border-[#2563EB] transition-colors"
      >
        <div className="flex items-center justify-between">
          <span className="text-sm text-[#8996AD] dark:text-slate-400">
            Expiring in {settings.expiringSoonDays} days
          </span>
          <CalendarClock className="h-4 w-4 text-amber-600" strokeWidth={1.5} />
        </div>
        {loading ? (
          <Skeleton className="mt-3 h-8 w-16" />
        ) : (
          <div className="mt-2 flex items-end justify-between gap-2">
            <div>
              <p className="text-2xl font-semibold text-[#CDB4DB] dark:text-slate-100 tabular-nums">
                {kpis?.expiringSoonCount ?? 0}
              </p>
              <p className="mt-1 text-xs text-[#8996AD] dark:text-slate-400">
                Upcoming renewals
              </p>
            </div>
            <MiniSparkline data={kpis?.sparklines?.attendance || []} color="#D97706" />
          </div>
        )}
      </div>

      {/* 7. Recently Expired (dynamic X days) */}
      <div
        onClick={() => onCardClick?.('recentlyExpired')}
        className="cursor-pointer rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-slate-800 bg-[#1B2942] dark:bg-slate-900 p-5 shadow-sm hover:border-[#2563EB] transition-colors"
      >
        <div className="flex items-center justify-between">
          <span className="text-sm text-[#8996AD] dark:text-slate-400">
            Expired in last {settings.expiredLookbackDays} days
          </span>
          <UserX className="h-4 w-4 text-[#8996AD]" strokeWidth={1.5} />
        </div>
        {loading ? (
          <Skeleton className="mt-3 h-8 w-16" />
        ) : (
          <div className="mt-2 flex items-end justify-between gap-2">
            <div>
              <p className="text-2xl font-semibold text-[#CDB4DB] dark:text-slate-100 tabular-nums">
                {kpis?.recentlyExpiredCount ?? 0}
              </p>
              <p className="mt-1 text-xs text-[#8996AD] dark:text-slate-400">
                Win-back candidates
              </p>
            </div>
            <ArrowUpRight className="h-4 w-4 text-slate-400" strokeWidth={1.5} />
          </div>
        )}
      </div>

      {/* 8. New Enquiries */}
      <div
        onClick={() => onCardClick?.('enquiries')}
        className="cursor-pointer rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-slate-800 bg-[#1B2942] dark:bg-slate-900 p-5 shadow-sm hover:border-[#2563EB] transition-colors"
      >
        <div className="flex items-center justify-between">
          <span className="text-sm text-[#8996AD] dark:text-slate-400">New enquiries</span>
          <MessageSquarePlus className="h-4 w-4 text-[#ffc8dd]" strokeWidth={1.5} />
        </div>
        {loading ? (
          <Skeleton className="mt-3 h-8 w-16" />
        ) : (
          <div className="mt-2 flex items-end justify-between gap-2">
            <div>
              <p className="text-2xl font-semibold text-[#CDB4DB] dark:text-slate-100 tabular-nums">
                {kpis?.newEnquiriesCount ?? 0}
              </p>
              <p className="mt-1 text-xs text-[#8996AD] dark:text-slate-400 tabular-nums">
                {kpis?.enquiriesDueTodayCount ?? 0} follow-ups due today
              </p>
            </div>
            <MiniSparkline data={kpis?.sparklines?.enquiries || []} color="#2563EB" />
          </div>
        )}
      </div>
    </div>
  );
}
