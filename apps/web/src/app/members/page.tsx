'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Plus,
  Download,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Archive,
  Users,
  ArrowUpDown,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { hasModulePermission, useAuth } from '@/lib/auth-context';
import { apiFetch, ApiError } from '@/lib/api';
import {
  addDaysToYmd,
  downloadCsv,
  formatCurrency,
  formatDate,
  sanitizePhone10,
  toIstDateInput,
} from '@/lib/format';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { AddMemberModal } from '@/components/members/AddMemberModal';
import { Avatar } from '@/components/ui/Avatar';
import { PhotoPreviewModal } from '@/components/ui/PhotoPreviewModal';
import { EmptyState, Skeleton, StatusBadge } from '@/components/ui/Status';
import { useToast } from '@/components/ui/Toast';

interface MemberRow {
  id: string;
  memberCode: string;
  fullName: string;
  phone: string;
  email?: string | null;
  photoUrl?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  address?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  notes?: string | null;
  status: string;
  joinedAt: string;
  memberships?: Array<{
    id: string;
    planId?: string;
    status: string;
    startDate?: string;
    endDate: string;
    plan?: { id?: string; name: string };
  }>;
}

interface PlanOption {
  id: string;
  name: string;
  price: number | string;
  durationDays: number;
}

interface MembersResponse {
  members: MemberRow[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export default function MembersPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canAddMember = hasModulePermission(user, 'members', 'add');
  const canEditMember = hasModulePermission(user, 'members', 'edit');
  const canDeleteMember = hasModulePermission(user, 'members', 'delete');
  const canExportMember = hasModulePermission(user, 'members', 'export');
  const hidePhone = Boolean(user?.permissions?.restrictions?.hidePhone);
  const [previewPhoto, setPreviewPhoto] = useState<{ src: string; name: string; subtitle?: string } | null>(null);

  const [members, setMembers] = useState<MemberRow[]>([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [sortBy, setSortBy] = useState('joinedAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [plans, setPlans] = useState<PlanOption[]>([]);

  // Modal states
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<MemberRow | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<MemberRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Form fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [address, setAddress] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [planId, setPlanId] = useState('');
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editPhotoUrl, setEditPhotoUrl] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [paidAmount, setPaidAmount] = useState('');

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
        sortBy,
        sortOrder,
      });
      if (search.trim()) params.set('search', search.trim());
      if (status) params.set('status', status);

      const res = await apiFetch<MembersResponse>(`/members?${params.toString()}`);
      setMembers(res.members || []);
      if (res.pagination) setMeta(res.pagination);
    } catch (err) {
      toast({
        title: 'Failed to load members',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [page, search, status, sortBy, sortOrder, toast]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  useEffect(() => {
    apiFetch<{ plans?: PlanOption[] }>('/plans?isActive=true')
      .then((res) => setPlans(res.plans || []))
      .catch(() => {});
  }, []);

  const openCreateModal = () => {
    setAddModalOpen(true);
  };

  const openEditModal = (m: MemberRow) => {
    setEditingMember(m);
    setFullName(m.fullName || '');
    setPhone(m.phone || '');
    setEmail(m.email || '');
    setGender(m.gender || '');
    setDateOfBirth(m.dateOfBirth ? toIstDateInput(m.dateOfBirth) : '');
    setAddress(m.address || '');
    setEmergencyContactName(m.emergencyContactName || '');
    setEmergencyContactPhone(m.emergencyContactPhone || '');
    setNotes(m.notes || '');
    const currentMs = m.memberships?.[0];
    setPlanId(currentMs?.planId || currentMs?.plan?.id || '');
    setEditStartDate(currentMs?.startDate ? toIstDateInput(currentMs.startDate) : '');
    setEditEndDate(currentMs?.endDate ? toIstDateInput(currentMs.endDate) : '');
    setEditReason('');
    setEditPhotoUrl(m.photoUrl || '');
    setPaidAmount('');
    setModalOpen(true);
  };

  const invalidateSync = () => {
    queryClient.invalidateQueries({ queryKey: ['running-members'] });
    queryClient.invalidateQueries({ queryKey: ['expired-members'] });
    queryClient.invalidateQueries({ queryKey: ['members'] });
    queryClient.invalidateQueries({ queryKey: ['billing'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        gender: gender || undefined,
        dateOfBirth: dateOfBirth || undefined,
        address: address.trim() || undefined,
        emergencyContactName: emergencyContactName.trim() || undefined,
        emergencyContactPhone: emergencyContactPhone.trim() || undefined,
        notes: notes.trim() || undefined,
      };

      if (editingMember) {
        payload.photoUrl = editPhotoUrl || null;
        if (planId) payload.planId = planId;
        if (editStartDate) payload.startDate = editStartDate;
        if (editEndDate) payload.endDate = editEndDate;
        if (planId || editStartDate || editEndDate) {
          payload.reason = editReason.trim() || 'Updated by admin';
        }
        await apiFetch(`/members/${editingMember.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        toast({ title: 'Member updated', variant: 'success' });
      } else {
        if (planId) {
          payload.planId = planId;
          payload.paymentMethod = paymentMethod;
          if (paidAmount !== '') payload.paidAmount = Number(paidAmount);
        }
        await apiFetch('/members', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast({ title: 'Member added', variant: 'success' });
      }
      setModalOpen(false);
      invalidateSync();
      loadMembers();
    } catch (err) {
      toast({
        title: editingMember ? 'Update failed' : 'Creation failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    setSaving(true);
    try {
      await apiFetch(`/members/${archiveTarget.id}`, { method: 'DELETE' });
      toast({ title: 'Member archived', variant: 'success' });
      setArchiveTarget(null);
      invalidateSync();
      loadMembers();
    } catch (err) {
      toast({
        title: 'Archive failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const csv = await apiFetch<string>('/members/export');
      downloadCsv(csv, `members-${new Date().toISOString().slice(0, 10)}.csv`);
      toast({ title: 'CSV exported', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Export failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setExporting(false);
    }
  };

  const toggleSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
    setPage(1);
  };

  return (
    <AppShell
      title="Members"
      subtitle={`${meta.total} total members in directory`}
      actions={
        <div className="flex items-center gap-2">
          {canExportMember && (
            <button
              type="button"
              onClick={handleExport}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-2 text-sm font-medium text-[#CDB4DB] hover:bg-[#151F35] transition-colors disabled:opacity-50"
            >
              <Download className="h-4 w-4" strokeWidth={1.5} />
              <span className="hidden sm:inline">{exporting ? 'Exporting...' : 'Export CSV'}</span>
            </button>
          )}
          {canAddMember && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#ffc8dd] px-3.5 py-2 text-sm font-medium text-[#0A1020] hover:opacity-90 transition-colors"
            >
              <Plus className="h-4 w-4" strokeWidth={1.5} />
              <span>Add member</span>
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {/* Filter bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              strokeWidth={1.5}
            />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by name, phone, email, or code"
              className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] py-2 pl-9 pr-3.5 text-sm text-[#CDB4DB] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by status"
              className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-2 text-sm text-[#CDB4DB] focus:border-[#2563EB] focus:outline-none"
            >
              <option value="">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="FROZEN">Frozen</option>
              <option value="EXPIRED">Expired</option>
              <option value="INACTIVE">Inactive</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-hidden rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] shadow-sm">
          {loading ? (
            <div className="p-6 space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : members.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={Users}
                title="No members found"
                description="Try adjusting your search or status filter, or add a new member."
                action={
                  canAddMember ? (
                    <button
                      type="button"
                      onClick={openCreateModal}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#ffc8dd] px-3.5 py-2 text-sm font-medium text-[#0A1020] hover:opacity-90"
                    >
                      <Plus className="h-4 w-4" strokeWidth={1.5} />
                      <span>Add member</span>
                    </button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#CDB4DB]/[0.06]">
                {members.map((m) => {
                  const activePlan = m.memberships?.[0];
                  const hasActions = canEditMember || (canDeleteMember && m.status !== 'ARCHIVED');
                  return (
                    <div key={m.id} className="p-4">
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
                          title={m.photoUrl ? 'Click to view photo' : m.fullName}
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
                          <StatusBadge status={m.status} />
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="text-[11px] text-[#8996AD]">Contact</p>
                          <p className="text-[#CDB4DB] tabular-nums truncate">
                            {hidePhone ? `••••••${String(m.phone || '').slice(-4)}` : m.phone}
                          </p>
                          {m.email && <p className="text-[11px] text-[#8996AD] truncate">{m.email}</p>}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] text-[#8996AD]">Current plan</p>
                          {activePlan ? (
                            <>
                              <p className="font-medium text-[#CDB4DB] truncate">{activePlan.plan?.name || 'Plan'}</p>
                              <p className="text-[11px] text-[#8996AD] tabular-nums">
                                Ends {formatDate(activePlan.endDate)}
                              </p>
                            </>
                          ) : (
                            <p className="text-[#8996AD]">No active plan</p>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] text-[#8996AD]">Joined</p>
                          <p className="text-[#CDB4DB] tabular-nums">{formatDate(m.joinedAt)}</p>
                        </div>
                      </div>

                      {hasActions && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          {canEditMember && (
                            <button
                              type="button"
                              onClick={() => openEditModal(m)}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.12] bg-[#151F35] px-3 py-1.5 text-xs font-medium text-[#CDB4DB] hover:border-[#ffc8dd]"
                              aria-label={`Edit ${m.fullName}`}
                            >
                              <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                              <span>Edit</span>
                            </button>
                          )}
                          {canDeleteMember && m.status !== 'ARCHIVED' && (
                            <button
                              type="button"
                              onClick={() => setArchiveTarget(m)}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                              aria-label={`Archive ${m.fullName}`}
                            >
                              <Archive className="h-3.5 w-3.5" strokeWidth={1.5} />
                              <span>Archive</span>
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
                <thead className="border-b border-[#CDB4DB]/[0.08] bg-[#151F35] text-xs font-medium text-[#8996AD]">
                  <tr>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('fullName')}
                        className="inline-flex items-center gap-1 hover:text-slate-800"
                      >
                        <span>Member</span>
                        <ArrowUpDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                    </th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3">Current plan</th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('status')}
                        className="inline-flex items-center gap-1 hover:text-slate-800"
                      >
                        <span>Status</span>
                        <ArrowUpDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('joinedAt')}
                        className="inline-flex items-center gap-1 hover:text-slate-800"
                      >
                        <span>Joined</span>
                        <ArrowUpDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {members.map((m) => {
                    const activePlan = m.memberships?.[0];
                    return (
                      <tr key={m.id} className="hover:bg-[#151F35]/80 transition-colors">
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
                              title={m.photoUrl ? 'Click to view photo' : m.fullName}
                            >
                              <Avatar name={m.fullName} src={m.photoUrl} sizeClass="h-9 w-9" textClass="text-xs" />
                            </button>
                            <div className="min-w-0">
                              <Link
                                href={`/members/${m.id}`}
                                className="font-medium text-[#CDB4DB] hover:text-[#ffc8dd]"
                              >
                                {m.fullName}
                              </Link>
                              <p className="font-mono text-xs text-[#8996AD]">{m.memberCode}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-[#CDB4DB] tabular-nums">
                            {hidePhone ? `••••••${String(m.phone || '').slice(-4)}` : m.phone}
                          </p>
                          {m.email && <p className="text-xs text-[#8996AD]">{m.email}</p>}
                        </td>
                        <td className="px-4 py-3">
                          {activePlan ? (
                            <div>
                              <p className="font-medium text-[#CDB4DB]">{activePlan.plan?.name || 'Plan'}</p>
                              <p className="text-xs text-[#8996AD]">
                                Ends {formatDate(activePlan.endDate)}
                              </p>
                            </div>
                          ) : (
                            <span className="text-xs text-[#8996AD]">No active plan</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={m.status} />
                        </td>
                        <td className="px-4 py-3 text-[#8996AD] tabular-nums">
                          {formatDate(m.joinedAt)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            {canEditMember && (
                              <button
                                type="button"
                                onClick={() => openEditModal(m)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#CDB4DB]"
                                title="Edit member"
                                aria-label={`Edit ${m.fullName}`}
                              >
                                <Pencil className="h-4 w-4" strokeWidth={1.5} />
                              </button>
                            )}
                            {canDeleteMember && m.status !== 'ARCHIVED' && (
                              <button
                                type="button"
                                onClick={() => setArchiveTarget(m)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                title="Archive member"
                                aria-label={`Archive ${m.fullName}`}
                              >
                                <Archive className="h-4 w-4" strokeWidth={1.5} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </>
          )}

          {/* Pagination */}
          {meta.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-[#CDB4DB]/[0.08] px-4 py-3 text-sm text-[#8996AD]">
              <span className="tabular-nums">
                Page {meta.page} of {meta.totalPages} ({meta.total} members)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-2.5 py-1.5 text-xs font-medium text-[#CDB4DB] hover:bg-[#151F35] disabled:opacity-50"
                >
                  <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-2.5 py-1.5 text-xs font-medium text-[#CDB4DB] hover:bg-[#151F35] disabled:opacity-50"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Member Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingMember ? 'Edit member' : 'Add new member'}
        description={
          editingMember
            ? 'Update member contact and emergency details.'
            : 'Create a member profile and optionally assign an initial membership plan.'
        }
        maxWidth="xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {editingMember && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-3">
              <Avatar name={fullName || editingMember.fullName} src={editPhotoUrl || null} sizeClass="h-14 w-14" textClass="text-sm" />
              <div className="flex flex-wrap items-center gap-2">
                <label className="cursor-pointer rounded-lg border border-[#CDB4DB]/[0.12] bg-[#1B2942] px-3 py-1.5 text-xs font-medium text-[#CDB4DB] hover:border-[#ffc8dd]">
                  <span>Upload / change photo</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result !== 'string') return;
                        const img = new Image();
                        img.onload = () => {
                          const canvas = document.createElement('canvas');
                          canvas.width = 400;
                          canvas.height = 400;
                          const ctx = canvas.getContext('2d');
                          if (ctx) {
                            const size = Math.min(img.width, img.height);
                            const sx = (img.width - size) / 2;
                            const sy = (img.height - size) / 2;
                            ctx.drawImage(img, sx, sy, size, size, 0, 0, 400, 400);
                            setEditPhotoUrl(canvas.toDataURL('image/jpeg', 0.82));
                          } else {
                            setEditPhotoUrl(reader.result as string);
                          }
                        };
                        img.src = reader.result;
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
                {editPhotoUrl && (
                  <button
                    type="button"
                    onClick={() => setEditPhotoUrl('')}
                    className="rounded-lg border border-rose-500/30 px-2.5 py-1.5 text-xs text-rose-400 hover:bg-rose-500/10"
                  >
                    Remove photo
                  </button>
                )}
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Full name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Phone number</label>
              <input
                type="tel"
                required
                value={phone}
                maxLength={10}
                onChange={(e) => setPhone(sanitizePhone10(e.target.value))}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Gender</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
              >
                <option value="">Select</option>
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Date of birth</label>
              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Emergency contact</label>
              <input
                type="text"
                value={emergencyContactName}
                onChange={(e) => setEmergencyContactName(e.target.value)}
                placeholder="Contact name"
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Emergency phone</label>
              <input
                type="tel"
                value={emergencyContactPhone}
                onChange={(e) => setEmergencyContactPhone(e.target.value)}
                placeholder="Contact phone"
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          {editingMember && (
            <div className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#151F35] p-4 space-y-3">
              <p className="text-sm font-medium text-[#CDB4DB]">Plan &amp; expiry dates</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-[#8996AD]">Plan</label>
                  <select
                    value={planId}
                    onChange={(e) => {
                      const pid = e.target.value;
                      setPlanId(pid);
                      const found = plans.find((p) => p.id === pid);
                      if (found && editStartDate) {
                        setEditEndDate(addDaysToYmd(editStartDate, found.durationDays || 30));
                      }
                    }}
                    className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-2 text-sm text-[#CDB4DB]"
                  >
                    <option value="">Keep current</option>
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatCurrency(p.price)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#8996AD]">Start date</label>
                  <input
                    type="date"
                    value={editStartDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditStartDate(val);
                      const found = plans.find((p) => p.id === planId);
                      if (found && val) {
                        setEditEndDate(addDaysToYmd(val, found.durationDays || 30));
                      }
                    }}
                    className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-2 text-sm text-[#CDB4DB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#8996AD]">Plan end date</label>
                  <input
                    type="date"
                    value={editEndDate}
                    onChange={(e) => setEditEndDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-2 text-sm text-[#CDB4DB]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#8996AD]">
                  Reason for plan/date change (optional)
                </label>
                <input
                  type="text"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="e.g. Adjusted start date or upgraded plan"
                  className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-2 text-sm text-[#CDB4DB]"
                />
              </div>
            </div>
          )}

          {!editingMember && plans.length > 0 && (
            <div className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#151F35] p-4 space-y-3">
              <p className="text-sm font-medium text-slate-800">Initial membership (optional)</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-[#8996AD]">Plan</label>
                  <select
                    value={planId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setPlanId(id);
                      const found = plans.find((p) => p.id === id);
                      if (found) setPaidAmount(String(found.price));
                    }}
                    className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-2 text-sm"
                  >
                    <option value="">None</option>
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatCurrency(p.price)})
                      </option>
                    ))}
                  </select>
                </div>
                {planId && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-[#8996AD]">
                        Payment method
                      </label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-2 text-sm"
                      >
                        <option value="UPI">UPI</option>
                        <option value="CASH">Cash</option>
                        <option value="CARD">Card</option>
                        <option value="BANK_TRANSFER">Bank transfer</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#8996AD]">
                        Paid amount
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={paidAmount}
                        onChange={(e) => setPaidAmount(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-[#CDB4DB]">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-4 py-2 text-sm font-medium text-[#CDB4DB] hover:bg-[#151F35]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020] hover:opacity-90 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingMember ? 'Save changes' : 'Create member'}
            </button>
          </div>
        </form>
      </Modal>

      <AddMemberModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onSuccess={loadMembers}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleArchive}
        title="Archive member"
        description={`Are you sure you want to archive ${archiveTarget?.fullName}? Historical invoices and attendance records will be preserved.`}
        confirmLabel="Archive member"
        destructive
        loading={saving}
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
