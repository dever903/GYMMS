'use client';

import React from 'react';
import Link from 'next/link';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  Users,
  UserCheck,
  UserX,
  UserPlus,
  MessageSquarePlus,
  Clock,
  CalendarClock,
  AlertTriangle,
} from 'lucide-react';
import { CountUp } from '@/components/ui/CountUp';
import { Skeleton } from '@/components/ui/Status';
import { DashboardSettings, EnquiryItem, ExpiringMemberItem } from '@/types/dashboard';
import { RenewalTab, RenewalWidget } from './RenewalWidget';
import { EnquiriesWidget } from './EnquiriesWidget';

export interface MembersDashboardData {
  kpis: {
    totalMembers: number;
    activeMembers: number;
    inactiveMembers: number;
    todayNewMembersCount?: number;
    todayNewMembers?: number | Array<{ id: string; fullName: string; memberCode: string; phone: string; joinedAt: string; planName: string }>;
    newEnquiriesCount?: number;
    newEnquiries?: number;
    expiringTodayCount?: number;
    expiringToday?: number;
    expiringSoonCount?: number;
    expiringSoon?: number;
    recentlyExpiredCount?: number;
    recentlyExpired?: number;
  };
  charts: {
    memberGrowthTrend: Array<{ label: string; count: number }>;
    planDistribution: Array<{ name: string; count: number }>;
    trainerWiseCount: Array<{ name: string; count: number }>;
    enquiryConversionFunnel: { total: number; converted: number; ratePct: number };
  };
}

interface MembersTabProps {
  data?: MembersDashboardData | null;
  expiringTodayItems: ExpiringMemberItem[];
  expiringSoonItems: ExpiringMemberItem[];
  expiredItems: ExpiringMemberItem[];
  enquiries: EnquiryItem[];
  plans: Array<{ id: string; name: string; price: number | string }>;
  settings: DashboardSettings;
  renewalTab: RenewalTab;
  onRenewalTabChange: (t: RenewalTab) => void;
  onOpenSettings: () => void;
  onRenewMember: (item: ExpiringMemberItem) => void;
  onRefresh: () => void;
  showEnquiries?: boolean;
  loading?: boolean;
}

const COLORS = ['#ffc8dd', '#D1F568', '#CDB4DB', '#F59E0B', '#8996AD'];

export function MembersTab({
  data,
  expiringTodayItems,
  expiringSoonItems,
  expiredItems,
  enquiries,
  plans,
  settings,
  renewalTab,
  onRenewalTabChange,
  onOpenSettings,
  onRenewMember,
  onRefresh,
  showEnquiries = true,
  loading,
}: MembersTabProps) {
  const k = data?.kpis;
  const growthSeries = data?.charts?.memberGrowthTrend || [];
  const todayNewCount =
    typeof k?.todayNewMembersCount === 'number'
      ? k.todayNewMembersCount
      : Array.isArray(k?.todayNewMembers)
        ? k.todayNewMembers.length
        : typeof k?.todayNewMembers === 'number'
          ? k.todayNewMembers
          : 0;

  const kpiCards = [
    { key: 'total-members', label: 'Total members', val: Number(k?.totalMembers ?? 0), icon: Users },
    { key: 'active-members', label: 'Active members', val: Number(k?.activeMembers ?? 0), icon: UserCheck },
    { key: 'inactive-members', label: 'Inactive members', val: Number(k?.inactiveMembers ?? 0), icon: UserX },
    { key: 'today-new', label: "Today's new", val: todayNewCount, icon: UserPlus },
    { key: 'new-enquiries', label: 'New enquiries', val: Number(k?.newEnquiriesCount ?? k?.newEnquiries ?? 0), icon: MessageSquarePlus },
    { key: 'expiring-today', label: 'Expiring today', val: Number(k?.expiringTodayCount ?? k?.expiringToday ?? 0), icon: Clock },
    {
      key: 'expiring-soon',
      label: `Expiring in ${settings.expiringSoonDays}d`,
      val: Number(k?.expiringSoonCount ?? k?.expiringSoon ?? 0),
      icon: CalendarClock,
    },
    {
      key: 'recently-expired',
      label: `Expired ${settings.expiredLookbackDays}+ days`,
      val: Number(k?.recentlyExpiredCount ?? k?.recentlyExpired ?? 0),
      icon: AlertTriangle,
    },
  ];

  return (
    <div className="space-y-6">
      {/* 8 Clickable KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((c) => {
          const Icon = c.icon;
          return (
            <Link
              key={c.key}
              href={`/dashboard/drilldown/${c.key}`}
              className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 shadow-sm hover:border-[#D1F568]/50 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm text-[#8996AD]">{c.label}</span>
                <Icon className="h-4 w-4 text-[#ffc8dd]" strokeWidth={1.5} />
              </div>
              {loading ? (
                <Skeleton className="mt-3 h-8 w-20" />
              ) : (
                <p className="mt-2 text-2xl font-semibold text-[#CDB4DB] tabular-nums">
                  <CountUp value={c.val} />
                </p>
              )}
            </Link>
          );
        })}
      </div>

      {/* Renewal Tabs Widget */}
      <RenewalWidget
        activeTab={renewalTab}
        onTabChange={onRenewalTabChange}
        expiringTodayItems={expiringTodayItems}
        expiringSoonItems={expiringSoonItems}
        expiredItems={expiredItems}
        settings={settings}
        loading={loading}
        onOpenSettings={onOpenSettings}
        onRenewMember={onRenewMember}
      />

      {/* Member Growth + Plan Distribution + Trainer Counts & Enquiry Funnel (NO newVsExpiredByMonth, NO Birthdays) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5">
          <h3 className="text-sm font-medium text-[#CDB4DB] mb-4">Member growth</h3>
          {loading ? (
            <Skeleton className="h-[240px] w-full" />
          ) : growthSeries.length === 0 ? (
            <div className="flex h-[240px] items-center justify-center text-xs text-[#8996AD]">
              No member growth data for this period
            </div>
          ) : (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart data={growthSeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(205,180,219,0.08)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#8996AD' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#8996AD' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#151F35',
                      border: '1px solid rgba(205,180,219,0.12)',
                      borderRadius: '10px',
                      color: '#CDB4DB',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="count"
                    name="Members"
                    stroke="#ffc8dd"
                    fill="rgba(57,133,255,0.22)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5">
          <h3 className="text-sm font-medium text-[#CDB4DB] mb-3">Plan distribution</h3>
          <div className="h-44">
            <ResponsiveContainer width="100%" height={176}>
              <PieChart>
                <Pie data={data?.charts?.planDistribution || []} dataKey="count" nameKey="name" innerRadius={40} outerRadius={64}>
                  {(data?.charts?.planDistribution || []).map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 space-y-1 text-xs">
            {(data?.charts?.planDistribution || []).map((p, i) => (
              <div key={p.name} className="flex justify-between">
                <span className="flex items-center gap-2 text-[#8996AD]">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                  {p.name}
                </span>
                <span className="tabular-nums text-[#CDB4DB]">{p.count}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-3 rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-medium text-[#CDB4DB] mb-3">Trainer load</h3>
            <div className="space-y-2 text-xs">
              {(data?.charts?.trainerWiseCount || []).map((t) => (
                <div key={t.name} className="flex justify-between">
                  <span className="text-[#8996AD] truncate">{t.name}</span>
                  <span className="tabular-nums text-[#CDB4DB]">{t.count}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-4 border-t border-[#CDB4DB]/[0.08] pt-3">
            <p className="text-xs text-[#8996AD]">Enquiry conversion</p>
            <p className="mt-1 text-2xl font-semibold text-[#D1F568] tabular-nums">
              {data?.charts?.enquiryConversionFunnel?.ratePct ?? 0}%
            </p>
          </div>
        </div>
      </div>

      {/* Latest Enquiries (full width, Birthdays removed) */}
      {showEnquiries && (
        <EnquiriesWidget
          enquiries={enquiries}
          plans={plans}
          loading={loading}
          onRefresh={onRefresh}
        />
      )}
    </div>
  );
}
