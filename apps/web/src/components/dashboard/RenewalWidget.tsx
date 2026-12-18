'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Settings,
  RefreshCw,
  Phone,
  MessageCircle,
  MessageSquare,
  Download,
  Send,
  Clock,
} from 'lucide-react';
import { DashboardSettings, ExpiringMemberItem } from '@/types/dashboard';
import { downloadCsv, formatDate } from '@/lib/format';
import { EmptyState, Skeleton } from '@/components/ui/Status';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/lib/auth-context';

export type RenewalTab = 'today' | 'soon' | 'expired';

interface RenewalWidgetProps {
  activeTab: RenewalTab;
  onTabChange: (tab: RenewalTab) => void;
  expiringTodayItems: ExpiringMemberItem[];
  expiringSoonItems: ExpiringMemberItem[];
  expiredItems: ExpiringMemberItem[];
  settings: DashboardSettings;
  loading?: boolean;
  onOpenSettings: () => void;
  onRenewMember: (item: ExpiringMemberItem) => void;
}

export function RenewalWidget({
  activeTab,
  onTabChange,
  expiringTodayItems,
  expiringSoonItems,
  expiredItems,
  settings,
  loading,
  onOpenSettings,
  onRenewMember,
}: RenewalWidgetProps) {
  const { toast } = useToast();
  const { user } = useAuth();
  const hidePhone = Boolean(user?.permissions?.restrictions?.hidePhone);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const rows = useMemo(() => {
    if (activeTab === 'today') return expiringTodayItems;
    if (activeTab === 'soon') return expiringSoonItems;
    return expiredItems;
  }, [activeTab, expiringTodayItems, expiringSoonItems, expiredItems]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleAll = () => {
    if (selectedIds.length === rows.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(rows.map((r) => r.membershipId));
    }
  };

  const handleBulkReminder = () => {
    const count = selectedIds.length > 0 ? selectedIds.length : rows.length;
    if (count === 0) return;
    toast({
      title: `Queued renewal reminders for ${count} member${count > 1 ? 's' : ''}`,
      description: 'WhatsApp / SMS templates prepared for dispatch.',
      variant: 'success',
    });
    setSelectedIds([]);
  };

  const handleExportCsv = () => {
    const target =
      selectedIds.length > 0
        ? rows.filter((r) => selectedIds.includes(r.membershipId))
        : rows;
    if (target.length === 0) return;
    const header = 'Member Code,Name,Phone,Plan,End Date,Days Remaining\n';
    const body = target
      .map((r) => {
        const days = typeof r.daysExpired === 'number' ? -r.daysExpired : r.daysLeft ?? 0;
        return `"${r.memberCode}","${r.fullName}","${hidePhone ? '' : r.phone}","${r.planName}","${formatDate(
          r.endDate
        )}",${days}`;
      })
      .join('\n');
    downloadCsv(header + body, `renewals-${activeTab}.csv`);
    toast({ title: 'Renewals CSV exported', variant: 'success' });
  };

  const getDaysBadge = (item: ExpiringMemberItem) => {
    if (typeof item.daysExpired === 'number' && item.daysExpired > 0) {
      return (
        <span className="inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 tabular-nums">
          {item.daysExpired}d ago
        </span>
      );
    }
    const days = item.daysLeft ?? 0;
    if (days === 0) {
      return (
        <span className="inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700">
          Today
        </span>
      );
    }
    if (days <= 3) {
      return (
        <span className="inline-flex items-center rounded-md border border-orange-200 bg-orange-50 px-2 py-0.5 text-xs font-medium text-orange-700 tabular-nums">
          {days}d left
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 tabular-nums">
        {days}d left
      </span>
    );
  };

  const getWhatsappUrl = (item: ExpiringMemberItem) => {
    const cleanPhone = item.phone.replace(/\D/g, '');
    const isExpired = typeof item.daysExpired === 'number' && item.daysExpired > 0;
    const msg = isExpired
      ? `Hi ${item.fullName}, your ${item.planName} plan at IronPulse Fitness expired on ${formatDate(
          item.endDate
        )}. Reply to renew and continue your training.`
      : `Hi ${item.fullName}, your ${item.planName} plan at IronPulse Fitness expires on ${formatDate(
          item.endDate
        )}. Renew early to avoid interruption.`;
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
  };

  return (
    <div
      id="renewals"
      className="rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-slate-800 bg-[#1B2942] dark:bg-slate-900 shadow-sm overflow-hidden"
    >
      <div className="flex flex-col gap-3 border-b border-[#CDB4DB]/[0.08] dark:border-slate-800 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onTabChange('today');
              setSelectedIds([]);
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'today'
                ? 'bg-[#ffc8dd] text-[#0A1020] font-semibold'
                : 'bg-[#151F35] text-[#8996AD] hover:text-[#CDB4DB]'
            }`}
          >
            Expiring today ({expiringTodayItems.length})
          </button>
          <button
            type="button"
            onClick={() => {
              onTabChange('soon');
              setSelectedIds([]);
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'soon'
                ? 'bg-[#ffc8dd] text-[#0A1020] font-semibold'
                : 'bg-[#151F35] text-[#8996AD] hover:text-[#CDB4DB]'
            }`}
          >
            Expiring in next {settings.expiringSoonDays} days ({expiringSoonItems.length})
          </button>
          <button
            type="button"
            onClick={() => {
              onTabChange('expired');
              setSelectedIds([]);
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'expired'
                ? 'bg-[#ffc8dd] text-[#0A1020] font-semibold'
                : 'bg-[#151F35] text-[#8996AD] hover:text-[#CDB4DB]'
            }`}
          >
            Already expired ({settings.expiredLookbackDays}+ days) ({expiredItems.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleBulkReminder}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.08] dark:border-slate-700 bg-[#1B2942] dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-[#CDB4DB] dark:text-slate-200 hover:bg-[#151F35] disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>
              {selectedIds.length > 0
                ? `Remind (${selectedIds.length})`
                : 'Remind all'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.08] dark:border-slate-700 bg-[#1B2942] dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-[#CDB4DB] dark:text-slate-200 hover:bg-[#151F35] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            title="Configure expiry windows"
            aria-label="Configure expiry windows"
            className="rounded-lg border border-[#CDB4DB]/[0.08] dark:border-slate-700 bg-[#1B2942] dark:bg-slate-800 p-1.5 text-[#8996AD] dark:text-slate-300 hover:bg-[#151F35]"
          >
            <Settings className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-5 space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : rows.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={Clock}
            title="No memberships in this window"
            description="Adjust the lookahead or lookback days via the gear icon if needed."
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#CDB4DB]/[0.08] dark:border-slate-800 bg-[#151F35] dark:bg-slate-800/50 text-xs font-medium text-[#8996AD]">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={rows.length > 0 && selectedIds.length === rows.length}
                    onChange={toggleAll}
                    aria-label="Select all"
                    className="rounded border-slate-300 text-[#ffc8dd]"
                  />
                </th>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Expiry date</th>
                <th className="px-4 py-3">Window</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((item) => (
                <tr key={item.membershipId} className="hover:bg-[#151F35]/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(item.membershipId)}
                      onChange={() => toggleSelect(item.membershipId)}
                      aria-label={`Select ${item.fullName}`}
                      className="rounded border-slate-300 text-[#ffc8dd]"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/members/${item.memberId}`}
                      className="font-medium text-[#CDB4DB] dark:text-slate-100 hover:text-[#ffc8dd]"
                    >
                      {item.fullName}
                    </Link>
                    <p className="text-xs text-[#8996AD] tabular-nums">
                      {item.memberCode} · {hidePhone ? `••••••${String(item.phone || '').slice(-4)}` : item.phone}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-[#CDB4DB] dark:text-slate-300">{item.planName}</td>
                  <td className="px-4 py-3 text-[#8996AD] dark:text-slate-400 tabular-nums">
                    {formatDate(item.endDate)}
                  </td>
                  <td className="px-4 py-3">{getDaysBadge(item)}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onRenewMember(item)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#ffc8dd] px-2.5 py-1 text-xs font-medium text-[#0A1020] hover:opacity-90"
                      >
                        <RefreshCw className="h-3 w-3" strokeWidth={1.5} />
                        <span>Renew</span>
                      </button>
                      {!hidePhone && (
                        <>
                          <a
                            href={`tel:${item.phone}`}
                            title="Call member"
                            className="rounded-lg border border-[#CDB4DB]/[0.08] dark:border-slate-700 p-1.5 text-[#8996AD] dark:text-slate-300 hover:bg-[#151F35] dark:hover:bg-slate-800"
                          >
                            <Phone className="h-3.5 w-3.5" strokeWidth={1.5} />
                          </a>
                          <a
                            href={getWhatsappUrl(item)}
                            target="_blank"
                            rel="noreferrer"
                            title="Send WhatsApp reminder"
                            className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-1.5 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                          >
                            <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
                          </a>
                          <a
                            href={`sms:${item.phone}`}
                            title="Send SMS"
                            className="rounded-lg border border-[#CDB4DB]/[0.08] dark:border-slate-700 p-1.5 text-[#8996AD] dark:text-slate-300 hover:bg-[#151F35] dark:hover:bg-slate-800"
                          >
                            <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.5} />
                          </a>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
