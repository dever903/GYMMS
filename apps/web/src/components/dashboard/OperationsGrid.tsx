'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Cake,
  MessageCircle,
  UserCheck,
  Wrench,
  Megaphone,
  Plus,
  IndianRupee,
  MessageSquarePlus,
  Wallet,
} from 'lucide-react';
import { DashboardOperations, DashboardSettings } from '@/types/dashboard';
import { apiFetch, ApiError } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/format';
import { Modal } from '@/components/ui/Modal';
import { Skeleton, StatusBadge } from '@/components/ui/Status';
import { useToast } from '@/components/ui/Toast';

interface OperationsGridProps {
  operations?: DashboardOperations;
  settings: DashboardSettings;
  loading?: boolean;
  restrictedFinancials?: boolean;
  onRefresh: () => void;
  onQuickAddMember: () => void;
  onQuickCollectFee: () => void;
  onQuickAddEnquiry: () => void;
  onQuickAddExpense: () => void;
}

export function OperationsGrid({
  operations,
  settings,
  loading,
  restrictedFinancials,
  onRefresh,
  onQuickAddMember,
  onQuickCollectFee,
  onQuickAddEnquiry,
  onQuickAddExpense,
}: OperationsGridProps) {
  const { toast } = useToast();
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeMessage, setNoticeMessage] = useState('');
  const [postingNotice, setPostingNotice] = useState(false);

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setPostingNotice(true);
    try {
      await apiFetch('/dashboard/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: noticeTitle.trim(),
          message: noticeMessage.trim(),
        }),
      });
      toast({ title: 'Announcement posted', variant: 'success' });
      setNoticeOpen(false);
      setNoticeTitle('');
      setNoticeMessage('');
      onRefresh();
    } catch (err) {
      toast({
        title: 'Failed to post announcement',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setPostingNotice(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Quick Actions Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] p-4 shadow-sm">
        <span className="text-xs font-medium text-[#8996AD] dark:text-[#8996AD] mr-1">
          Quick actions
        </span>
        <button
          type="button"
          onClick={onQuickAddMember}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#ffc8dd] px-3 py-1.5 text-xs font-medium text-[#0A1020] hover:bg-[#ffc8dd]"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>Add member</span>
        </button>
        <button
          type="button"
          onClick={onQuickCollectFee}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#151F35] px-3 py-1.5 text-xs font-medium text-[#CDB4DB] dark:text-[#F4F7FF] hover:bg-[#151F35]"
        >
          <IndianRupee className="h-3.5 w-3.5 text-emerald-500" strokeWidth={1.5} />
          <span>Collect fee</span>
        </button>
        <button
          type="button"
          onClick={onQuickAddEnquiry}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#151F35] px-3 py-1.5 text-xs font-medium text-[#CDB4DB] dark:text-[#F4F7FF] hover:bg-[#151F35]"
        >
          <MessageSquarePlus className="h-3.5 w-3.5 text-[#ffc8dd]" strokeWidth={1.5} />
          <span>Add enquiry</span>
        </button>
        <button
          type="button"
          onClick={onQuickAddExpense}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#151F35] px-3 py-1.5 text-xs font-medium text-[#CDB4DB] dark:text-[#F4F7FF] hover:bg-[#151F35]"
        >
          <Wallet className="h-3.5 w-3.5 text-amber-500" strokeWidth={1.5} />
          <span>Add expense</span>
        </button>
      </div>

      {/* Row 1: Recent Payments + Birthdays + Trainer Overview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Recent Payments */}
        <div className="rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] shadow-sm overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] px-5 py-3.5">
            <h3 className="text-sm font-medium text-[#CDB4DB] dark:text-[#F4F7FF]">
              Recent payments
            </h3>
            <Link href="/billing" className="text-xs font-medium text-[#ffc8dd]">
              All payments
            </Link>
          </div>
          {restrictedFinancials ? (
            <div className="p-5 text-xs text-[#8996AD]">Restricted for your role.</div>
          ) : loading ? (
            <div className="p-4 space-y-2">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ) : (operations?.recentTransactions?.length ?? 0) === 0 ? (
            <div className="p-5 text-xs text-[#8996AD]">No recent payments.</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-white/[0.06] max-h-64 overflow-y-auto">
              {operations!.recentTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between px-5 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/members/${tx.memberId}`}
                      className="truncate font-medium text-[#CDB4DB] dark:text-[#F4F7FF] hover:text-[#ffc8dd] block"
                    >
                      {tx.memberName || tx.fullName || 'Member'}
                    </Link>
                    <p className="text-xs text-[#8996AD] dark:text-[#8996AD]">
                      {tx.method} · {formatDate(tx.paidAt)}
                    </p>
                  </div>
                  <span className="font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {formatCurrency(tx.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Birthdays Today / This Week */}
        <div className="rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] shadow-sm overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] px-5 py-3.5">
            <Cake className="h-4 w-4 text-[#ffc8dd]" strokeWidth={1.5} />
            <h3 className="text-sm font-medium text-[#CDB4DB] dark:text-[#F4F7FF]">
              Birthdays this week
            </h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-white/[0.06] max-h-64 overflow-y-auto">
            {loading ? (
              <div className="p-4 space-y-2">
                <Skeleton className="h-8 w-full" />
              </div>
            ) : (operations?.birthdays?.today?.length ?? 0) +
                (operations?.birthdays?.thisWeek?.length ?? 0) ===
              0 ? (
              <div className="p-5 text-xs text-[#8996AD]">No upcoming member birthdays this week.</div>
            ) : (
              [
                ...(operations?.birthdays?.today || []).map((b) => ({ ...b, isToday: true })),
                ...(operations?.birthdays?.thisWeek || []).map((b) => ({ ...b, isToday: false })),
              ].map((b) => {
                const wish = encodeURIComponent(
                  `Happy Birthday ${b.fullName}! Wishing you a strong and healthy year ahead from IronPulse Fitness.`
                );
                return (
                  <div
                    key={b.id}
                    className="flex items-center justify-between px-5 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#CDB4DB] dark:text-[#F4F7FF]">
                        {b.fullName}
                      </p>
                      <p className="text-xs text-[#8996AD] dark:text-[#8996AD]">
                        {b.isToday ? 'Today' : formatDate(b.dateOfBirth)}
                      </p>
                    </div>
                    <a
                      href={`https://wa.me/${b.phone.replace(/\D/g, '')}?text=${wish}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300"
                    >
                      <MessageCircle className="h-3 w-3" strokeWidth={1.5} />
                      <span>Wish</span>
                    </a>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Trainer Overview */}
        <div className="rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] shadow-sm overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-[#ffc8dd]" strokeWidth={1.5} />
              <h3 className="text-sm font-medium text-[#CDB4DB] dark:text-[#F4F7FF]">
                Trainer overview
              </h3>
            </div>
            <Link href="/trainers" className="text-xs font-medium text-[#ffc8dd]">
              Manage trainers
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-white/[0.06] max-h-64 overflow-y-auto">
            {loading ? (
              <div className="p-4 space-y-2">
                <Skeleton className="h-8 w-full" />
              </div>
            ) : (operations?.trainerOverview?.length ?? 0) === 0 ? (
              <div className="p-5 text-xs text-[#8996AD]">No trainers assigned yet.</div>
            ) : (
              operations!.trainerOverview.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between px-5 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[#CDB4DB] dark:text-[#F4F7FF]">
                      {t.fullName}
                    </p>
                    <p className="text-xs text-[#8996AD] dark:text-[#8996AD]">
                      {t.specialty || 'Floor trainer'}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[#CDB4DB] dark:text-[#F4F7FF] tabular-nums">
                    {t.assignedMembers} members
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Expense vs Income + Maintenance Alerts + Staff Announcements */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Expense vs Income Net Profit */}
        <div className="rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] p-5 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-medium text-[#CDB4DB] dark:text-[#F4F7FF]">
              Expense vs income
            </h3>
            <p className="text-xs text-[#8996AD] dark:text-[#8996AD]">
              Monthly operating summary
            </p>
          </div>
          {restrictedFinancials || !operations?.expenseVsIncome ? (
            <div className="py-8 text-xs text-[#8996AD]">Restricted for your role.</div>
          ) : loading ? (
            <Skeleton className="h-28 w-full" />
          ) : (
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-[#8996AD] dark:text-[#8996AD]">Income</span>
                <span className="font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {formatCurrency(operations.expenseVsIncome.totalIncome)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#8996AD] dark:text-[#8996AD]">Expenses</span>
                <span className="font-medium text-rose-500 dark:text-rose-400 tabular-nums">
                  {formatCurrency(operations.expenseVsIncome.totalExpenses)}
                </span>
              </div>
              <div className="border-t border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] pt-2.5 flex items-center justify-between">
                <span className="font-medium text-[#CDB4DB] dark:text-[#F4F7FF]">Net profit</span>
                <span className="text-base font-semibold text-[#CDB4DB] dark:text-[#F4F7FF] tabular-nums">
                  {formatCurrency(operations.expenseVsIncome.netProfit)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Maintenance Alerts */}
        {settings.showMaintenanceAlerts && (
          <div className="rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] shadow-sm overflow-hidden">
            <div className="flex items-center gap-2 border-b border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] px-5 py-3.5">
              <Wrench className="h-4 w-4 text-amber-500" strokeWidth={1.5} />
              <h3 className="text-sm font-medium text-[#CDB4DB] dark:text-[#F4F7FF]">
                Maintenance &amp; stock alerts
              </h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-white/[0.06] max-h-60 overflow-y-auto">
              {(operations?.maintenanceAlerts?.length ?? 0) === 0 ? (
                <div className="p-5 text-xs text-[#8996AD]">No open maintenance alerts.</div>
              ) : (
                operations!.maintenanceAlerts.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between px-5 py-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-[#CDB4DB] dark:text-[#F4F7FF]">{a.title}</p>
                      <p className="text-xs text-[#8996AD] dark:text-[#8996AD]">
                        {a.category} · {formatDate(a.reportedAt)}
                      </p>
                    </div>
                    <StatusBadge
                      status={
                        a.severity === 'HIGH'
                          ? 'OVERDUE'
                          : a.severity === 'MEDIUM'
                          ? 'PENDING'
                          : 'ACTIVE'
                      }
                    />
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Staff Announcements */}
        <div
          className={`rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] shadow-sm overflow-hidden ${
            settings.showMaintenanceAlerts ? '' : 'lg:col-span-2'
          }`}
        >
          <div className="flex items-center justify-between border-b border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-[#ffc8dd]" strokeWidth={1.5} />
              <h3 className="text-sm font-medium text-[#CDB4DB] dark:text-[#F4F7FF]">
                Staff announcements
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setNoticeOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] px-2.5 py-1 text-xs font-medium text-[#CDB4DB] dark:text-[#F4F7FF] hover:bg-[#151F35] dark:hover:bg-[#1B2942]/[0.06]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Post notice</span>
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-white/[0.06] max-h-60 overflow-y-auto">
            {(operations?.announcements?.length ?? 0) === 0 ? (
              <div className="p-5 text-xs text-[#8996AD]">No announcements posted.</div>
            ) : (
              operations!.announcements.map((n) => (
                <div key={n.id} className="px-5 py-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium text-[#CDB4DB] dark:text-[#F4F7FF]">{n.title}</p>
                    <span className="text-xs text-[#8996AD]">{formatDate(n.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#8996AD] dark:text-[#8996AD]">{n.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <Modal open={noticeOpen} onClose={() => setNoticeOpen(false)} title="Post staff announcement" maxWidth="sm">
        <form onSubmit={handlePostAnnouncement} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#CDB4DB] dark:text-[#F4F7FF]">
              Title
            </label>
            <input
              type="text"
              required
              value={noticeTitle}
              onChange={(e) => setNoticeTitle(e.target.value)}
              placeholder="Weekend AC servicing schedule"
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB] dark:text-[#F4F7FF]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#CDB4DB] dark:text-[#F4F7FF]">
              Message
            </label>
            <textarea
              rows={3}
              required
              value={noticeMessage}
              onChange={(e) => setNoticeMessage(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB] dark:text-[#F4F7FF]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNoticeOpen(false)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#151F35] px-4 py-2 text-sm font-medium text-[#CDB4DB] dark:text-[#F4F7FF]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={postingNotice}
              className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020] hover:bg-[#ffc8dd] disabled:opacity-50"
            >
              {postingNotice ? 'Posting...' : 'Post notice'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
