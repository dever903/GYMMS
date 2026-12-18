'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { RefreshCw, Settings, ArrowLeft } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { hasModulePermission, useAuth } from '@/lib/auth-context';
import { runWithViewTransition, useMotionPrefs } from '@/lib/motion-prefs';
import { useNavHistory } from '@/lib/nav-history';
import { DateRangeFilter, DateRangeValue, getInitialDateRange } from '@/components/ui/DateRangeFilter';
import { apiFetch, ApiError } from '@/lib/api';
import {
  DashboardSettings,
  DashboardSummaryResponse,
  EnquiryItem,
  ExpiringMemberItem,
  MemberSearchResult,
} from '@/types/dashboard';
import { MoneyDashboardData, MoneyTab } from '@/components/dashboard/MoneyTab';
import { MembersDashboardData, MembersTab } from '@/components/dashboard/MembersTab';
import { RenewalTab } from '@/components/dashboard/RenewalWidget';
import { AlertSettingsModal } from '@/components/dashboard/AlertSettingsModal';
import { EasyRenewModal } from '@/components/members/EasyRenewModal';
import { CollectDueModal } from '@/components/members/CollectDueModal';

interface PlanOption {
  id: string;
  name: string;
  price: number | string;
}

const DEFAULT_SETTINGS: DashboardSettings = {
  expiringSoonDays: 7,
  expiredLookbackDays: 7,
  inactiveDays: 14,
  showMaintenanceAlerts: true,
  autoWhatsappBeforeExpiry: true,
  autoWhatsappOnExpiry: true,
  autoWhatsappDues: false,
};

export default function DashboardPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { reduceAnimations } = useMotionPrefs();
  const { pushUrl } = useNavHistory();
  const canViewMoney =
    user?.featureFlags?.dashboardMoney !== false &&
    hasModulePermission(user, 'dashboardMoney', 'view');
  const canViewMembers =
    user?.featureFlags?.dashboardMembers !== false &&
    hasModulePermission(user, 'dashboardMembers', 'view');
  const canViewEnquiries =
    user?.role !== 'MEMBER' &&
    user?.featureFlags?.enquiries !== false &&
    hasModulePermission(user, 'enquiries', 'view');
  const [activeTab, setActiveTab] = useState<'money' | 'members'>('money');
  const [prevSubtab, setPrevSubtab] = useState<'money' | 'members' | null>(null);

  useEffect(() => {
    try {
      const t = new URLSearchParams(window.location.search).get('tab');
      if (t === 'members' && canViewMembers) setActiveTab('members');
      else if (t === 'money' && canViewMoney) setActiveTab('money');
      else if (!canViewMoney && canViewMembers) setActiveTab('members');
      else if (canViewMoney) setActiveTab('money');
    } catch {
      // ignore
    }
  }, [canViewMoney, canViewMembers]);
  const [dateRange, setDateRange] = useState<DateRangeValue>(getInitialDateRange);
  const [settings, setSettings] = useState<DashboardSettings>(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [moneyData, setMoneyData] = useState<MoneyDashboardData | null>(null);
  const [membersData, setMembersData] = useState<MembersDashboardData | null>(null);
  const [summaryMeta, setSummaryMeta] = useState<DashboardSummaryResponse | null>(null);

  const [expiringTodayItems, setExpiringTodayItems] = useState<ExpiringMemberItem[]>([]);
  const [expiringSoonItems, setExpiringSoonItems] = useState<ExpiringMemberItem[]>([]);
  const [expiredItems, setExpiredItems] = useState<ExpiringMemberItem[]>([]);
  const [enquiries, setEnquiries] = useState<EnquiryItem[]>([]);
  const [plans, setPlans] = useState<PlanOption[]>([]);

  const [renewalTab, setRenewalTab] = useState<RenewalTab>('soon');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const skipNextSettingsReloadRef = useRef(false);

  const [renewTarget, setRenewTarget] = useState<{
    id: string;
    fullName: string;
    phone?: string;
    currentEndDate?: string | null;
  } | null>(null);
  const [collectTarget, setCollectTarget] = useState<{
    id: string;
    fullName: string;
    dueAmount?: number;
  } | null>(null);

  const loadDashboard = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const qs = `preset=${encodeURIComponent(dateRange.preset)}&from=${encodeURIComponent(
          dateRange.from
        )}&to=${encodeURIComponent(dateRange.to)}&compare=${dateRange.compare}`;

        const [moneyRes, membersRes, sumRes, expRes, expdRes, enqRes, plansRes] =
          await Promise.all([
            canViewMoney
              ? apiFetch<MoneyDashboardData>(`/dashboard/money?${qs}`)
              : Promise.resolve(null),
            canViewMembers
              ? apiFetch<MembersDashboardData>(`/dashboard/members-tab?${qs}`)
              : Promise.resolve(null),
            apiFetch<DashboardSummaryResponse>(`/dashboard/summary?collectionPeriod=month`),
            apiFetch<{ expiringToday: ExpiringMemberItem[]; expiringSoon: ExpiringMemberItem[] }>(
              `/dashboard/members/expiring?days=${settings.expiringSoonDays}`
            ),
            apiFetch<{ expiredMembers: ExpiringMemberItem[] }>(
              `/dashboard/members/expired?days=${settings.expiredLookbackDays}`
            ),
            canViewEnquiries
              ? apiFetch<{ enquiries: EnquiryItem[] }>('/dashboard/enquiries').catch(() => ({
                  enquiries: [] as EnquiryItem[],
                }))
              : Promise.resolve({ enquiries: [] as EnquiryItem[] }),
            apiFetch<{ plans: PlanOption[] }>('/plans?isActive=true'),
          ]);

        setMoneyData(moneyRes);
        setMembersData(membersRes);
        setSummaryMeta(sumRes);
        if (sumRes.settings) {
          setSettings((prev) => {
            if (
              prev.expiringSoonDays === sumRes.settings!.expiringSoonDays &&
              prev.expiredLookbackDays === sumRes.settings!.expiredLookbackDays
            ) {
              return prev;
            }
            skipNextSettingsReloadRef.current = true;
            return sumRes.settings!;
          });
        }
        setExpiringTodayItems(expRes.expiringToday || []);
        setExpiringSoonItems(expRes.expiringSoon || []);
        setExpiredItems(expdRes.expiredMembers || []);
        setEnquiries(enqRes.enquiries || []);
        setPlans(plansRes.plans || []);
      } catch (err) {
        if (!silent) {
          setError(err instanceof ApiError ? err.message : 'Failed to load dashboard');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [
      dateRange.preset,
      dateRange.from,
      dateRange.to,
      dateRange.compare,
      settings.expiringSoonDays,
      settings.expiredLookbackDays,
      canViewMoney,
      canViewMembers,
      canViewEnquiries,
    ]
  );

  useEffect(() => {
    if (skipNextSettingsReloadRef.current) {
      skipNextSettingsReloadRef.current = false;
      return;
    }
    loadDashboard(false);
  }, [loadDashboard]);

  useEffect(() => {
    const timer = setInterval(() => loadDashboard(true), 60000);
    return () => clearInterval(timer);
  }, [loadDashboard]);

  const todayFormatted = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <AppShell
      title="Gym overview"
      subtitle={todayFormatted}
      notifications={summaryMeta?.operations?.notifications || []}
      onOpenSettings={() => setSettingsOpen(true)}
      onQuickRenew={(m: MemberSearchResult) =>
        setRenewTarget({
          id: m.id,
          fullName: m.fullName,
          phone: m.phone,
          currentEndDate: m.endDate,
        })
      }
      onQuickCollectDue={(m: MemberSearchResult) =>
        setCollectTarget({
          id: m.id,
          fullName: m.fullName,
          dueAmount: Number(m.dueAmount ?? m.pendingDue ?? 0),
        })
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <DateRangeFilter value={dateRange} onChange={setDateRange} />
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Alert rules"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-1.5 text-xs font-medium text-[#CDB4DB]"
          >
            <Settings className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span className="hidden sm:inline">Alerts</span>
          </button>
          <button
            type="button"
            onClick={() => loadDashboard(false)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-1.5 text-xs font-medium text-[#CDB4DB] disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      }
    >
      {error ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-300 flex items-center justify-between gap-4">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => loadDashboard(false)}
            className="rounded-lg border border-rose-500/30 bg-[#1B2942] px-3 py-1.5 text-xs font-medium text-[#CDB4DB]"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Animated Money / Members Subtab Pill + Subtab Back Button */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-1">
              {(['money', 'members'] as const)
                .filter((tab) => (tab === 'money' ? canViewMoney : canViewMembers))
                .map((tab) => {
                const active = activeTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      if (tab !== activeTab) {
                        runWithViewTransition(() => {
                          setPrevSubtab(activeTab);
                          setActiveTab(tab);
                          pushUrl(`/dashboard?tab=${tab}`);
                        });
                      }
                    }}
                    className={`key-press relative rounded-xl px-5 py-2 text-sm font-medium transition-colors ${
                      active
                        ? 'text-[#0A1020]'
                        : 'text-[#8996AD] hover:text-[#CDB4DB]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="dashboard-tab-pill"
                        transition={
                          reduceAnimations
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 420, damping: 32 }
                        }
                        className="absolute inset-0 rounded-xl bg-[#ffc8dd] shadow-sm"
                      />
                    )}
                    <span className="relative z-10 capitalize">{tab}</span>
                  </button>
                );
              })}
            </div>

            {prevSubtab && prevSubtab !== activeTab && (
              <button
                type="button"
                onClick={() => {
                  const target = prevSubtab;
                  setPrevSubtab(activeTab);
                  setActiveTab(target);
                  pushUrl(`/dashboard?tab=${target}`);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-1.5 text-xs font-medium text-[#8996AD] hover:text-[#CDB4DB]"
              >
                <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span className="capitalize">Back to {prevSubtab}</span>
              </button>
            )}
          </div>

          {activeTab === 'money' ? (
            <MoneyTab
              data={moneyData}
              loading={loading}
              onCollectFee={() => router.push('/billing')}
              onAddSpend={() => router.push('/spend')}
            />
          ) : (
            <MembersTab
              data={membersData}
              expiringTodayItems={expiringTodayItems}
              expiringSoonItems={expiringSoonItems}
              expiredItems={expiredItems}
              enquiries={enquiries}
              plans={plans}
              settings={settings}
              renewalTab={renewalTab}
              onRenewalTabChange={setRenewalTab}
              onOpenSettings={() => setSettingsOpen(true)}
              onRenewMember={(item) =>
                setRenewTarget({
                  id: item.memberId,
                  fullName: item.fullName,
                  phone: item.phone,
                  currentEndDate: item.endDate,
                })
              }
              onRefresh={() => loadDashboard(true)}
              showEnquiries={canViewEnquiries}
              loading={loading}
            />
          )}
        </div>
      )}

      <AlertSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onSaved={(updated) => {
          setSettings(updated);
          loadDashboard(false);
        }}
      />

      <EasyRenewModal
        open={Boolean(renewTarget)}
        onClose={() => setRenewTarget(null)}
        member={renewTarget}
        onSuccess={() => loadDashboard(true)}
      />

      <CollectDueModal
        open={Boolean(collectTarget)}
        onClose={() => setCollectTarget(null)}
        member={collectTarget}
        onSuccess={() => loadDashboard(true)}
      />
    </AppShell>
  );
}
