'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Pencil, RefreshCw, CheckCircle2, Download } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Avatar } from '@/components/ui/Avatar';
import { Modal } from '@/components/ui/Modal';
import { PhotoPreviewModal } from '@/components/ui/PhotoPreviewModal';
import { EmptyState, Skeleton } from '@/components/ui/Status';
import { apiFetch, ApiError } from '@/lib/api';
import { addDaysToYmd, formatCurrency, formatDate, toIstDateInput } from '@/lib/format';
import { hasModulePermission, useAuth } from '@/lib/auth-context';
import { useToast } from '@/components/ui/Toast';

interface RunningMemberRow {
  id: string;
  membershipId: string;
  memberCode: string;
  fullName: string;
  phone: string;
  photoUrl?: string | null;
  planId: string;
  planName: string;
  durationDays: number;
  startDate: string;
  endDate: string;
  daysLeft: number;
  paidAmount: number;
  dueAmount: number;
}

export default function RunningMembersPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canEdit = hasModulePermission(user, 'members', 'edit');
  const canExport = hasModulePermission(user, 'members', 'export');
  const hidePhone = Boolean(user?.permissions?.restrictions?.hidePhone);
  const hideDues = Boolean(user?.permissions?.restrictions?.hideDues);

  const [search, setSearch] = useState('');
  const [previewPhoto, setPreviewPhoto] = useState<{ src: string; name: string; subtitle?: string } | null>(null);

  const [editTarget, setEditTarget] = useState<RunningMemberRow | null>(null);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [saving, setSaving] = useState(false);

  const {
    data: members = [],
    isLoading: loading,
    refetch: loadData,
  } = useQuery({
    queryKey: ['running-members'],
    queryFn: async () => {
      const res = await apiFetch<{ members: RunningMemberRow[] }>('/members/running');
      return res.members || [];
    },
  });

  const openEditDates = (m: RunningMemberRow) => {
    setEditTarget(m);
    setStartDate(toIstDateInput(m.startDate));
    setEndDate(toIstDateInput(m.endDate));
  };

  const handleStartDateChange = (val: string) => {
    setStartDate(val);
    if (editTarget && val) {
      setEndDate(addDaysToYmd(val, editTarget.durationDays || 30));
    }
  };

  const handleSaveDates = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSaving(true);
    try {
      await apiFetch(`/members/${editTarget.id}/memberships/${editTarget.membershipId}/dates`, {
        method: 'PATCH',
        body: JSON.stringify({
          startDate,
          endDate: endDate || undefined,
        }),
      });
      toast({ title: 'Membership dates updated', variant: 'success' });
      setEditTarget(null);
      queryClient.invalidateQueries({ queryKey: ['running-members'] });
      queryClient.invalidateQueries({ queryKey: ['expired-members'] });
      queryClient.invalidateQueries({ queryKey: ['members'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      loadData();
    } catch (err) {
      toast({
        title: 'Update failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const filtered = members.filter((m) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      m.fullName.toLowerCase().includes(q) ||
      m.memberCode.toLowerCase().includes(q) ||
      (!hidePhone && m.phone.toLowerCase().includes(q)) ||
      m.planName.toLowerCase().includes(q)
    );
  });

  return (
    <AppShell
      title="Currently running"
      subtitle="Active paid memberships with plan start and end dates"
      actions={
        <div className="flex items-center gap-2">
          {canExport && (
            <button
              type="button"
              onClick={() => {
                const rows = filtered.map((m) => [
                  m.memberCode,
                  m.fullName,
                  hidePhone ? 'Hidden' : m.phone,
                  m.planName,
                  formatDate(m.startDate),
                  formatDate(m.endDate),
                  String(m.daysLeft),
                  String(m.paidAmount),
                  hideDues ? '' : String(m.dueAmount),
                ]);
                const csv = [
                  ['Member ID', 'Name', 'Phone', 'Plan', 'Start Date', 'End Date', 'Days Left', 'Paid', 'Due'],
                  ...rows,
                ]
                  .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
                  .join('\n');
                const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `currently-running-${new Date().toISOString().slice(0, 10)}.csv`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-1.5 text-xs font-medium text-[#CDB4DB]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download CSV</span>
            </button>
          )}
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
            placeholder="Search by name, mobile, ID, or plan..."
            className="w-full max-w-md rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3.5 py-2 text-sm text-[#CDB4DB] placeholder:text-[#8996AD]"
          />
          <span className="text-xs text-[#8996AD] tabular-nums">
            {filtered.length} currently running
          </span>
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
                icon={CheckCircle2}
                title="No currently running memberships"
                description="Active memberships will appear here once assigned or paid."
              />
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#CDB4DB]/[0.06]">
                {filtered.map((m) => (
                  <div key={m.membershipId} className="p-4">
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
                      <span className="shrink-0 inline-flex rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300 tabular-nums">
                        {m.daysLeft} day{m.daysLeft === 1 ? '' : 's'}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#8996AD]">Plan</p>
                        <p className="font-medium text-[#CDB4DB] truncate">{m.planName}</p>
                      </div>
                      {!hidePhone && (
                        <div className="min-w-0">
                          <p className="text-[11px] text-[#8996AD]">Phone</p>
                          <p className="text-[#CDB4DB] tabular-nums truncate">{m.phone}</p>
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#8996AD]">Start date</p>
                        <p className="text-[#CDB4DB] tabular-nums">{formatDate(m.startDate)}</p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#8996AD]">End date</p>
                        <p className="text-[#CDB4DB] tabular-nums">{formatDate(m.endDate)}</p>
                      </div>
                      <div className="min-w-0 col-span-2">
                        <p className="text-[11px] text-[#8996AD]">Paid / Due</p>
                        <p className="tabular-nums">
                          <span className="text-emerald-400 font-medium">{formatCurrency(m.paidAmount)}</span>
                          {!hideDues && m.dueAmount > 0 && (
                            <span className="ml-2 text-amber-300">Due {formatCurrency(m.dueAmount)}</span>
                          )}
                        </p>
                      </div>
                    </div>

                    {canEdit && (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditDates(m)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.12] bg-[#151F35] px-3 py-1.5 text-xs font-medium text-[#CDB4DB] hover:border-[#ffc8dd]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit dates</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                <thead className="border-b border-[#CDB4DB]/[0.08] bg-[#151F35] text-xs text-[#8996AD]">
                  <tr>
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3">Plan</th>
                    <th className="px-4 py-3">Start date</th>
                    <th className="px-4 py-3">End date</th>
                    <th className="px-4 py-3">Days left</th>
                    <th className="px-4 py-3">Paid / Due</th>
                    {canEdit && <th className="px-4 py-3 text-right">Edit dates</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#CDB4DB]/[0.06]">
                  {filtered.map((m) => (
                    <tr key={m.membershipId} className="hover:bg-[#151F35]/60">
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
                            <p className="font-mono text-xs text-[#8996AD]">
                              {m.memberCode}{!hidePhone ? ` · ${m.phone}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-[#CDB4DB]">{m.planName}</td>
                      <td className="px-4 py-3 text-xs text-[#CDB4DB] tabular-nums">{formatDate(m.startDate)}</td>
                      <td className="px-4 py-3 text-xs text-[#CDB4DB] tabular-nums">{formatDate(m.endDate)}</td>
                      <td className="px-4 py-3">
                        <span className="inline-flex rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300 tabular-nums">
                          {m.daysLeft} day{m.daysLeft === 1 ? '' : 's'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums">
                        <span className="text-emerald-400 font-medium">{formatCurrency(m.paidAmount)}</span>
                        {!hideDues && m.dueAmount > 0 && (
                          <span className="ml-2 text-amber-300">Due {formatCurrency(m.dueAmount)}</span>
                        )}
                      </td>
                      {canEdit && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openEditDates(m)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#151F35] px-2.5 py-1 text-xs text-[#CDB4DB] hover:border-[#ffc8dd]"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Edit dates</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </div>
      </div>

      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Edit membership dates · ${editTarget?.fullName || ''}`}
        maxWidth="sm"
      >
        <form onSubmit={handleSaveDates} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#8996AD] mb-1">
              Starting date *
            </label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => handleStartDateChange(e.target.value)}
              className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#8996AD] mb-1">
              Ending date (auto-calculated from {editTarget?.durationDays || 30}-day plan, editable)
            </label>
            <input
              type="date"
              required
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] px-4 py-2 text-xs text-[#CDB4DB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#ffc8dd] px-4 py-2 text-xs font-semibold text-[#0A1020]"
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Save dates'}</span>
            </button>
          </div>
        </form>
      </Modal>

      <PhotoPreviewModal
        src={previewPhoto?.src ?? null}
        name={previewPhoto?.name || ''}
        subtitle={previewPhoto?.subtitle}
        onClose={() => setPreviewPhoto(null)}
      />
    </AppShell>
  );
}
