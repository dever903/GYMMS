'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Phone, MessageCircle, RefreshCw, IndianRupee, Clock, Download } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Avatar } from '@/components/ui/Avatar';
import { PhotoPreviewModal } from '@/components/ui/PhotoPreviewModal';
import { EmptyState, Skeleton } from '@/components/ui/Status';
import { EasyRenewModal } from '@/components/members/EasyRenewModal';
import { CollectDueModal } from '@/components/members/CollectDueModal';
import { apiFetch, ApiError } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/format';
import { hasModulePermission, useAuth } from '@/lib/auth-context';
import { useToast } from '@/components/ui/Toast';

interface ExpiredMemberRow {
  id: string;
  memberCode: string;
  fullName: string;
  phone: string;
  rawPhone?: string;
  photoUrl?: string | null;
  planId?: string | null;
  planName: string;
  planPrice: number;
  endDate: string | null;
  daysExpired: number;
  isLongInactive?: boolean;
  inactiveDueAmount?: number;
  paidAmount?: number;
  pendingDue: number;
}

interface PlanOption {
  id: string;
  name: string;
  price: number | string;
  durationDays: number;
}

export default function ExpiredMembersPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const hidePhone = Boolean(user?.permissions?.restrictions?.hidePhone);
  const hideDues = Boolean(user?.permissions?.restrictions?.hideDues);
  const canRenew = hasModulePermission(user, 'members', 'edit');
  const canCollect = hasModulePermission(user, 'payments', 'add');

  const {
    data: expData,
    isLoading: loading,
    refetch: loadData,
  } = useQuery({
    queryKey: ['expired-members'],
    queryFn: async () => {
      const [expRes, planRes] = await Promise.all([
        apiFetch<{
          members: ExpiredMemberRow[];
          totalPendingDue?: number;
          gymName: string;
          whatsappReminderTemplate: string;
        }>('/members/expired-priority'),
        apiFetch<{ plans: PlanOption[] }>('/plans?isActive=true').catch(() => ({ plans: [] as PlanOption[] })),
      ]);
      const list = expRes.members || [];
      return {
        members: list,
        totalPendingDue:
          typeof expRes.totalPendingDue === 'number'
            ? expRes.totalPendingDue
            : list.reduce((s, m) => s + Number(m.pendingDue || 0), 0),
        gymName: expRes.gymName || 'GYM OS',
        template: expRes.whatsappReminderTemplate || '',
        plans: planRes.plans || [],
      };
    },
  });

  const members = expData?.members || [];
  const gymName = expData?.gymName || 'GYM OS';
  const template = expData?.template || '';
  const plans = expData?.plans || [];
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(true);
  const [inactiveOnly, setInactiveOnly] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('app:v1:expired_show_inactive');
      if (saved === 'false') setShowInactive(false);
    } catch {
      // ignore
    }
  }, []);

  const toggleShowInactive = () => {
    setShowInactive((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('app:v1:expired_show_inactive', String(next));
      } catch {
        // ignore
      }
      if (!next) setInactiveOnly(false);
      return next;
    });
  };
  const [previewPhoto, setPreviewPhoto] = useState<{ src: string; name: string; subtitle?: string } | null>(null);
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

  const buildWhatsappHref = (m: ExpiredMemberRow) => {
    const digits = (m.rawPhone || m.phone || '').replace(/\D/g, '');
    const formattedDue = formatCurrency(m.pendingDue > 0 ? m.pendingDue : m.planPrice);
    const msg = template
      .replace(/\{memberName\}/g, m.fullName)
      .replace(/\{daysExpired\}/g, String(m.daysExpired))
      .replace(/\{planName\}/g, m.planName)
      .replace(/\{pendingDue\}/g, formattedDue)
      .replace(/\{gymName\}/g, gymName);
    const intl = digits.length === 10 ? `91${digits}` : digits;
    return `https://wa.me/${intl}?text=${encodeURIComponent(msg)}`;
  };

  const longInactiveCount = members.filter((m) => m.isLongInactive).length;

  const filtered = members.filter((m) => {
    if (inactiveOnly && !m.isLongInactive) return false;
    if (!showInactive && m.isLongInactive) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      m.fullName.toLowerCase().includes(q) ||
      m.memberCode.toLowerCase().includes(q) ||
      m.phone.toLowerCase().includes(q)
    );
  });

  return (
    <AppShell
      title="Expired members"
      subtitle="Priority-sorted from most days expired at top until renewed or paid"
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const rows = filtered.map((m: ExpiredMemberRow) => [
                m.memberCode,
                m.fullName,
                hidePhone ? '' : m.rawPhone || m.phone,
                m.planName,
                m.endDate ? formatDate(m.endDate) : '',
                m.isLongInactive ? '20+ days inactive' : m.daysExpired === 0 && m.pendingDue > 0 ? 'Fee due' : `${m.daysExpired} days ago`,
                String(m.paidAmount ?? 0),
                String(m.isLongInactive ? (m.inactiveDueAmount ?? 0) : m.pendingDue),
              ]);
              const csv = [
                ['Member ID', 'Name', 'Phone', 'Plan', 'Expiry Date', 'Status', 'Paid', 'Pending Due'],
                ...rows,
              ]
                .map((r) => r.map((v: string) => `"${String(v).replace(/"/g, '""')}"`).join(','))
                .join('\n');
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `expired-members-${new Date().toISOString().slice(0, 10)}.csv`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-1.5 text-xs font-medium text-[#CDB4DB]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download CSV</span>
          </button>
          <button
            type="button"
            onClick={() => loadData()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-1.5 text-xs font-medium text-[#CDB4DB]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, mobile, or member ID..."
            className="w-full max-w-md rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3.5 py-2 text-sm text-[#CDB4DB] placeholder:text-[#8996AD]"
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={toggleShowInactive}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                showInactive
                  ? 'border-[#D1F568]/40 bg-[#D1F568]/15 text-[#D1F568]'
                  : 'border-[#CDB4DB]/[0.1] bg-[#1B2942] text-[#8996AD]'
              }`}
            >
              Show 20+ days inactive: {showInactive ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (!showInactive) setShowInactive(true);
                setInactiveOnly((v) => !v);
              }}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                inactiveOnly
                  ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
                  : 'border-[#CDB4DB]/[0.1] bg-[#1B2942] text-[#8996AD]'
              }`}
            >
              20+ days inactive only ({longInactiveCount})
            </button>
            {!hideDues && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-1.5 text-xs font-semibold text-amber-300 tabular-nums">
                Total pending due:{' '}
                {formatCurrency(
                  search.trim()
                    ? filtered.reduce((s, m) => s + Number(m.pendingDue || 0), 0)
                    : expData?.totalPendingDue ??
                        filtered.reduce((s, m) => s + Number(m.pendingDue || 0), 0)
                )}
              </div>
            )}
            <span className="text-xs text-[#8996AD] tabular-nums">
              {members.length} expired
              {!showInactive && longInactiveCount > 0 ? ` · ${longInactiveCount} inactive hidden` : ''}
            </span>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942]">
          {loading ? (
            <div className="p-5 space-y-3">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={Clock}
                title="No expired members"
                description="All members are currently active and up to date."
              />
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#CDB4DB]/[0.06]">
                {filtered.map((m) => {
                  const showPayDue = (m.pendingDue > 0 || (m.inactiveDueAmount ?? 0) > 0) && canCollect;
                  const showRenew = canRenew || canCollect;
                  const hasActions = !hidePhone || showPayDue || showRenew;
                  return (
                    <div
                      key={m.id}
                      className={`p-4 ${
                        m.isLongInactive ? 'bg-amber-500/[0.04] border-l-2 border-l-amber-400/70' : ''
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            if (m.photoUrl) {
                              setPreviewPhoto({
                                src: m.photoUrl,
                                name: m.fullName,
                                subtitle: m.memberCode,
                              });
                            }
                          }}
                          className={m.photoUrl ? 'cursor-zoom-in shrink-0' : 'cursor-default shrink-0'}
                        >
                          <Avatar name={m.fullName} src={m.photoUrl} sizeClass="h-9 w-9" textClass="text-xs" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/members/${m.id}`}
                            className="block font-semibold text-[#CDB4DB] break-words leading-snug hover:text-[#ffc8dd]"
                          >
                            {m.fullName}
                          </Link>
                          <p className="mt-0.5 font-mono text-xs text-[#8996AD] truncate">{m.memberCode}</p>
                        </div>
                        <div className="shrink-0">
                          {m.isLongInactive ? (
                            <span className="inline-flex rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300 tabular-nums">
                              Inactive · 20+ days ({m.daysExpired}d)
                            </span>
                          ) : m.daysExpired === 0 && m.pendingDue > 0 ? (
                            <span className="inline-flex rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                              Fee due
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-300 tabular-nums">
                              {m.daysExpired} day{m.daysExpired === 1 ? '' : 's'} ago
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="text-[11px] text-[#8996AD]">Phone</p>
                          <p className="text-[#CDB4DB] tabular-nums truncate">
                            {hidePhone ? `••••••${String(m.phone || '').slice(-4)}` : m.phone}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] text-[#8996AD]">Plan &amp; expiry</p>
                          <p className="font-medium text-[#CDB4DB] truncate">{m.planName}</p>
                          <p className="text-[11px] text-[#8996AD] tabular-nums">
                            {m.endDate ? formatDate(m.endDate) : 'Expired'}
                          </p>
                        </div>
                        {!hideDues && (
                          <div className="min-w-0 col-span-2 tabular-nums">
                            <p className="text-[11px] text-[#8996AD]">Pending due</p>
                            {m.isLongInactive ? (
                              <div>
                                <p className="font-medium text-[#8996AD]">
                                  Inactive due: {formatCurrency(m.inactiveDueAmount ?? 0)}
                                </p>
                                <p className="text-[11px] text-[#8996AD]/80">Not counted in totals</p>
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center gap-3">
                                <span className="text-emerald-400">
                                  Paid {formatCurrency(m.paidAmount ?? 0)}
                                </span>
                                <span className="font-semibold text-amber-300">
                                  Due {formatCurrency(m.pendingDue)}
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {hasActions && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          {!hidePhone && (
                            <>
                              <a
                                href={`tel:${m.rawPhone || m.phone}`}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.12] bg-[#151F35] px-3 py-1.5 text-xs font-medium text-[#CDB4DB]"
                              >
                                <Phone className="h-3.5 w-3.5" />
                                <span>Call</span>
                              </a>
                              <a
                                href={buildWhatsappHref(m)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                <span>WhatsApp</span>
                              </a>
                            </>
                          )}
                          {showPayDue && (
                            <button
                              type="button"
                              onClick={() =>
                                setCollectTarget({
                                  id: m.id,
                                  fullName: m.fullName,
                                  dueAmount: m.isLongInactive ? (m.inactiveDueAmount ?? 0) : m.pendingDue,
                                })
                              }
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#D1F568] px-3 py-1.5 text-xs font-semibold text-[#0A1020]"
                            >
                              <IndianRupee className="h-3.5 w-3.5" />
                              <span>Pay Due</span>
                            </button>
                          )}
                          {showRenew && (
                            <button
                              type="button"
                              onClick={() =>
                                setRenewTarget({
                                  id: m.id,
                                  fullName: m.fullName,
                                  phone: m.phone,
                                  currentEndDate: m.endDate,
                                })
                              }
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#ffc8dd] px-3 py-1.5 text-xs font-semibold text-[#0A1020]"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              <span>Renew</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                <thead className="border-b border-[#CDB4DB]/[0.08] bg-[#151F35] text-xs text-[#8996AD]">
                  <tr>
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-4 py-3">Plan &amp; expiry</th>
                    <th className="px-4 py-3">Priority (days expired)</th>
                    {!hideDues && <th className="px-4 py-3">Pending due</th>}
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#CDB4DB]/[0.06]">
                  {filtered.map((m) => (
                    <tr
                      key={m.id}
                      className={`hover:bg-[#151F35]/60 ${
                        m.isLongInactive ? 'bg-amber-500/[0.04] border-l-2 border-l-amber-400/70' : ''
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              if (m.photoUrl) {
                                setPreviewPhoto({
                                  src: m.photoUrl,
                                  name: m.fullName,
                                  subtitle: m.memberCode,
                                });
                              }
                            }}
                            className={m.photoUrl ? 'cursor-zoom-in shrink-0' : 'cursor-default shrink-0'}
                          >
                            <Avatar name={m.fullName} src={m.photoUrl} sizeClass="h-9 w-9" textClass="text-xs" />
                          </button>
                          <div>
                            <Link href={`/members/${m.id}`} className="font-medium text-[#CDB4DB] hover:text-[#ffc8dd]">
                              {m.fullName}
                            </Link>
                            <p className="font-mono text-xs text-[#8996AD]">{m.memberCode}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#CDB4DB] tabular-nums">
                        {hidePhone ? `••••••${String(m.phone || '').slice(-4)}` : m.phone}
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-xs font-medium text-[#CDB4DB]">{m.planName}</p>
                        <p className="text-xs text-[#8996AD]">
                          {m.endDate ? formatDate(m.endDate) : 'Expired'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        {m.isLongInactive ? (
                          <span className="inline-flex rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300 tabular-nums">
                            Inactive · 20+ days ({m.daysExpired}d)
                          </span>
                        ) : m.daysExpired === 0 && m.pendingDue > 0 ? (
                          <span className="inline-flex rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                            Fee due
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-300 tabular-nums">
                            {m.daysExpired} day{m.daysExpired === 1 ? '' : 's'} ago
                          </span>
                        )}
                      </td>
                      {!hideDues && (
                        <td className="px-4 py-3 tabular-nums">
                          {m.isLongInactive ? (
                            <div>
                              <p className="text-xs font-medium text-[#8996AD]">
                                Inactive due: {formatCurrency(m.inactiveDueAmount ?? 0)}
                              </p>
                              <p className="text-[11px] text-[#8996AD]/80">Not counted in totals</p>
                            </div>
                          ) : (
                            <>
                              <p className="text-xs text-emerald-400">
                                Paid {formatCurrency(m.paidAmount ?? 0)}
                              </p>
                              <p className="text-xs font-semibold text-amber-300">
                                Due {formatCurrency(m.pendingDue)}
                              </p>
                            </>
                          )}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {!hidePhone && (
                            <>
                              <a
                                href={`tel:${m.rawPhone || m.phone}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#151F35] px-2.5 py-1 text-xs text-[#CDB4DB]"
                              >
                                <Phone className="h-3 w-3" />
                                <span>Call</span>
                              </a>
                              <a
                                href={buildWhatsappHref(m)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300"
                              >
                                <MessageCircle className="h-3 w-3" />
                                <span>WhatsApp</span>
                              </a>
                            </>
                          )}
                          {(m.pendingDue > 0 || (m.inactiveDueAmount ?? 0) > 0) && canCollect && (
                            <button
                              type="button"
                              onClick={() =>
                                setCollectTarget({
                                  id: m.id,
                                  fullName: m.fullName,
                                  dueAmount: m.isLongInactive ? (m.inactiveDueAmount ?? 0) : m.pendingDue,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-[#D1F568] px-2.5 py-1 text-xs font-semibold text-[#0A1020]"
                            >
                              <IndianRupee className="h-3 w-3" />
                              <span>Pay Due</span>
                            </button>
                          )}
                          {(canRenew || canCollect) && (
                            <button
                              type="button"
                              onClick={() =>
                                setRenewTarget({
                                  id: m.id,
                                  fullName: m.fullName,
                                  phone: m.phone,
                                  currentEndDate: m.endDate,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-[#ffc8dd] px-2.5 py-1 text-xs font-semibold text-[#0A1020]"
                            >
                              <RefreshCw className="h-3 w-3" />
                              <span>Renew</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </div>
      </div>

      <EasyRenewModal
        open={Boolean(renewTarget)}
        onClose={() => setRenewTarget(null)}
        member={renewTarget}
        onSuccess={loadData}
      />

      <CollectDueModal
        open={Boolean(collectTarget)}
        onClose={() => setCollectTarget(null)}
        member={collectTarget}
        onSuccess={loadData}
      />

      <PhotoPreviewModal
        src={previewPhoto?.src ?? null}
        name={previewPhoto?.name || ''}
        subtitle={previewPhoto?.subtitle}
        onClose={() => setPreviewPhoto(null)}
      />
    </AppShell>
  );
}
