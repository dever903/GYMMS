'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  RefreshCw,
  IndianRupee,
  Pencil,
  Phone,
  MessageCircle,
  CalendarPlus,
  PauseCircle,
  PlayCircle,
  History,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { hasModulePermission, useAuth } from '@/lib/auth-context';
import { apiFetch, ApiError } from '@/lib/api';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/format';
import { EmptyState, Skeleton, StatusBadge } from '@/components/ui/Status';
import { Modal } from '@/components/ui/Modal';
import { PhotoPreviewModal } from '@/components/ui/PhotoPreviewModal';
import { EasyRenewModal } from '@/components/members/EasyRenewModal';
import { CollectDueModal } from '@/components/members/CollectDueModal';
import { useToast } from '@/components/ui/Toast';

type TabKey = 'overview' | 'payments' | 'renewals' | 'notes';

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'payments', label: 'Payments & dues' },
  { key: 'renewals', label: 'Renewal history' },
  { key: 'notes', label: 'Notes & audit' },
];

interface PlanOption {
  id: string;
  name: string;
  price: number | string;
  durationDays: number;
}

interface MemberDetailResponse {
  member: {
    id: string;
    memberCode: string;
    fullName: string;
    email?: string | null;
    phone: string;
    gender?: string | null;
    dateOfBirth?: string | null;
    address?: string | null;
    emergencyContactName?: string | null;
    emergencyContactPhone?: string | null;
    emergencyContactRelation?: string | null;
    photoUrl?: string | null;
    notes?: string | null;
    status: string;
    isLongInactive?: boolean;
    inactiveDueAmount?: number;
    joinedAt: string;
    memberships: Array<{
      id: string;
      planId: string;
      status: string;
      startDate: string;
      endDate: string;
      freezeDaysUsed: number;
      priceAtPurchase: number | string;
      plan?: { id: string; name: string; planType: string; durationDays: number };
    }>;
    invoices: Array<{
      id: string;
      invoiceNumber: string;
      totalAmount: number | string;
      paidAmount: number | string;
      dueAmount: number | string;
      status: string;
      issuedAt: string;
      payments?: Array<{
        id: string;
        amount: number | string;
        method: string;
        status: string;
        paidAt: string;
        referenceNumber?: string | null;
      }>;
    }>;
  };
  renewals?: Array<{
    id: string;
    planName?: string;
    startDate: string;
    endDate: string;
    amountPaid?: number;
    createdAt: string;
  }>;
  timeline?: Array<{
    id: string;
    action: string;
    entityType: string;
    createdAt: string;
    metadata?: Record<string, unknown>;
  }>;
  auditLogs?: Array<{
    id: string;
    action: string;
    entityType: string;
    createdAt: string;
    metadata?: Record<string, unknown>;
  }>;
}

export default function MemberProfilePage() {
  const params = useParams<{ id: string }>();
  const memberId = params.id;
  const { toast } = useToast();
  const { user } = useAuth();
  const canEditMember = hasModulePermission(user, 'members', 'edit');
  const canCollectDue = hasModulePermission(user, 'payments', 'add');
  const hidePhone = Boolean(user?.permissions?.restrictions?.hidePhone);
  const hideDues = Boolean(user?.permissions?.restrictions?.hideDues);
  const [photoZoomOpen, setPhotoZoomOpen] = useState(false);

  const [tab, setTab] = useState<TabKey>('overview');
  const [data, setData] = useState<MemberDetailResponse | null>(null);
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [renewOpen, setRenewOpen] = useState(false);
  const [collectOpen, setCollectOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [extendOpen, setExtendOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Edit form (personal + plan/dates + required reason)
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [editPlanId, setEditPlanId] = useState('');
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editReason, setEditReason] = useState('');
  const [notes, setNotes] = useState('');

  // Extend form
  const [extendDays, setExtendDays] = useState('7');
  const [extendReason, setExtendReason] = useState('');

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<MemberDetailResponse>(`/members/${memberId}`);
      setData(res);
    } catch (err) {
      toast({
        title: 'Failed to load member profile',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [memberId, toast]);

  useEffect(() => {
    loadProfile();
    apiFetch<{ plans?: PlanOption[] }>('/plans?isActive=true')
      .then((res) => setPlans(res.plans || []))
      .catch(() => {});
  }, [loadProfile]);

  const member = data?.member;
  const memberships = member?.memberships || [];
  const activeMembership =
    memberships.find((m) => m.status === 'ACTIVE' || m.status === 'FROZEN') || memberships[0];
  const invoices = member?.invoices || [];
  const payments = invoices.flatMap((inv) => inv.payments || []);
  const totalDue = invoices.reduce((acc, inv) => acc + Number(inv.dueAmount || 0), 0);

  const openEditModal = () => {
    if (!member) return;
    setFullName(member.fullName);
    setPhone(member.phone);
    setEmail(member.email || '');
    setGender(member.gender || '');
    setEmergencyContactName(member.emergencyContactName || '');
    setEmergencyContactPhone(member.emergencyContactPhone || '');
    setEditPlanId(activeMembership?.planId || '');
    setEditStartDate(activeMembership?.startDate ? activeMembership.startDate.slice(0, 10) : '');
    setEditEndDate(activeMembership?.endDate ? activeMembership.endDate.slice(0, 10) : '');
    setEditReason('');
    setNotes(member.notes || '');
    setEditOpen(true);
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member) return;
    setSubmitting(true);
    try {
      await apiFetch(`/members/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          gender: gender || undefined,
          emergencyContactName: emergencyContactName.trim() || undefined,
          emergencyContactPhone: emergencyContactPhone.trim() || undefined,
          notes: notes.trim() || undefined,
          planId: editPlanId || undefined,
          startDate: editStartDate || undefined,
          endDate: editEndDate || undefined,
          reason: editReason.trim(),
        }),
      });
      toast({ title: 'Member profile updated', variant: 'success' });
      setEditOpen(false);
      loadProfile();
    } catch (err) {
      toast({
        title: 'Update failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleExtend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member) return;
    setSubmitting(true);
    try {
      await apiFetch(`/members/${member.id}/extend`, {
        method: 'POST',
        body: JSON.stringify({
          days: Number(extendDays),
          reason: extendReason.trim(),
        }),
      });
      toast({ title: 'Membership extended', variant: 'success' });
      setExtendOpen(false);
      setExtendReason('');
      loadProfile();
    } catch (err) {
      toast({
        title: 'Extension failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleFreezeToggle = async (membershipId: string, frozen: boolean) => {
    setSubmitting(true);
    try {
      await apiFetch(
        `/members/${memberId}/memberships/${membershipId}/${frozen ? 'unfreeze' : 'freeze'}`,
        { method: 'POST' }
      );
      toast({ title: frozen ? 'Membership unfrozen' : 'Membership frozen', variant: 'success' });
      loadProfile();
    } catch (err) {
      toast({
        title: 'Action failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title={member ? member.fullName : 'Member profile'}
      subtitle={
        member
          ? `${member.memberCode} · ${
              hidePhone ? `••••••${String(member.phone || '').slice(-4)}` : member.phone
            }`
          : 'Loading member details'
      }
      actions={
        <Link
          href="/members"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] px-3 py-1.5 text-xs font-medium"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>Directory</span>
        </Link>
      }
    >
      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : !member ? (
        <EmptyState
          icon={History}
          title="Member not found"
          description="The requested member record could not be loaded."
        />
      ) : (
        <div className="space-y-6">
          {/* Header Card */}
          <div className="rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] p-5 shadow-sm flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              {member.photoUrl ? (
                <button
                  type="button"
                  onClick={() => setPhotoZoomOpen(true)}
                  className="cursor-zoom-in shrink-0"
                  title="Click to enlarge photo"
                >
                  <img
                    src={member.photoUrl}
                    alt={member.fullName}
                    className="h-14 w-14 rounded-2xl object-cover border border-[#CDB4DB]/[0.08]"
                  />
                </button>
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#151F35] text-base font-semibold text-[#F4F7FF]">
                  {member.fullName
                    .split(' ')
                    .slice(0, 2)
                    .map((n) => n[0]?.toUpperCase())
                    .join('')}
                </div>
              )}
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-lg font-semibold text-[#CDB4DB] dark:text-[#F4F7FF]">
                    {member.fullName}
                  </h2>
                  <StatusBadge status={member.status} />
                </div>
                <p className="text-xs text-[#8996AD] dark:text-[#8996AD] tabular-nums">
                  {member.memberCode} ·{' '}
                  {hidePhone ? `••••••${String(member.phone || '').slice(-4)}` : member.phone}
                  {activeMembership?.plan?.name ? ` · ${activeMembership.plan.name}` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canEditMember && (
                <button
                  type="button"
                  onClick={() => setRenewOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#ffc8dd] px-3 py-1.5 text-xs font-medium text-[#0A1020] hover:bg-[#ffc8dd]"
                >
                  <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Renew</span>
                </button>
              )}
              {member.isLongInactive && (member.inactiveDueAmount ?? totalDue) > 0 && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300">
                  Inactive due ({formatCurrency(member.inactiveDueAmount ?? totalDue)}) · not counted in totals
                </span>
              )}
              {totalDue > 0 && canCollectDue && !hideDues && (
                <button
                  type="button"
                  onClick={() => setCollectOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-600 dark:text-amber-300"
                >
                  <IndianRupee className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Collect due ({formatCurrency(totalDue)})</span>
                </button>
              )}
              {canEditMember && (
                <button
                  type="button"
                  onClick={openEditModal}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#151F35] px-3 py-1.5 text-xs font-medium"
                >
                  <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Edit</span>
                </button>
              )}
              {!hidePhone && (
                <>
                  <a
                    href={`tel:${member.phone}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#151F35] px-3 py-1.5 text-xs font-medium"
                  >
                    <Phone className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>Call</span>
                  </a>
                  <a
                    href={`https://wa.me/${member.phone.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"
                  >
                    <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>WhatsApp</span>
                  </a>
                </>
              )}
            </div>
          </div>

          {/* 4-Tab Strip */}
          <div className="flex items-center gap-1 overflow-x-auto border-b border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08]">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                  tab === t.key
                    ? 'border-[#ffc8dd] text-[#ffc8dd]'
                    : 'border-transparent text-[#8996AD] dark:text-[#8996AD] hover:text-[#CDB4DB] dark:hover:text-[#F4F7FF]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'overview' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7 rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] p-6 shadow-sm">
                <h3 className="text-sm font-semibold text-[#CDB4DB] dark:text-[#F4F7FF] mb-4">
                  Personal &amp; emergency details
                </h3>
                <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
                  <div>
                    <dt className="text-xs text-[#8996AD]">Phone</dt>
                    <dd className="mt-0.5 tabular-nums">
                      {hidePhone ? `••••••${String(member.phone || '').slice(-4)}` : member.phone}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#8996AD]">Email</dt>
                    <dd className="mt-0.5">{member.email || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#8996AD]">Gender</dt>
                    <dd className="mt-0.5">{member.gender || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#8996AD]">Joined date</dt>
                    <dd className="mt-0.5 tabular-nums">{formatDate(member.joinedAt)}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-[#8996AD]">Emergency contact</dt>
                    <dd className="mt-0.5">
                      {member.emergencyContactName || '—'}
                      {member.emergencyContactRelation ? ` (${member.emergencyContactRelation})` : ''}
                      {member.emergencyContactPhone
                        ? ` · ${hidePhone ? `••••••${String(member.emergencyContactPhone).slice(-4)}` : member.emergencyContactPhone}`
                        : ''}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="lg:col-span-5 rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] p-6 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-semibold text-[#CDB4DB] dark:text-[#F4F7FF]">
                    Current membership
                  </h3>
                  {activeMembership && <StatusBadge status={activeMembership.status} />}
                </div>
                {activeMembership ? (
                  <div className="space-y-4 text-sm">
                    <div>
                      <p className="text-base font-medium">{activeMembership.plan?.name}</p>
                      <p className="text-xs text-[#8996AD] tabular-nums">
                        {formatDate(activeMembership.startDate)} to{' '}
                        {formatDate(activeMembership.endDate)} ·{' '}
                        {formatCurrency(activeMembership.priceAtPurchase)}
                      </p>
                    </div>
                    {canEditMember && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setExtendOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#151F35] px-3 py-1.5 text-xs font-medium"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" strokeWidth={1.5} />
                          <span>Extend</span>
                        </button>
                        {(activeMembership.status === 'ACTIVE' ||
                          activeMembership.status === 'FROZEN') && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() =>
                              handleFreezeToggle(
                                activeMembership.id,
                                activeMembership.status === 'FROZEN'
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#151F35] px-3 py-1.5 text-xs font-medium"
                          >
                            {activeMembership.status === 'FROZEN' ? (
                              <>
                                <PlayCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
                                <span>Unfreeze</span>
                              </>
                            ) : (
                              <>
                                <PauseCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
                                <span>Freeze</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-[#8996AD]">No active membership.</p>
                )}
              </div>
            </div>
          )}

          {tab === 'payments' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] shadow-sm overflow-hidden">
                <div className="border-b border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] px-5 py-3.5">
                  <h3 className="text-sm font-medium">Invoices</h3>
                </div>
                {invoices.length === 0 ? (
                  <div className="p-6 text-sm text-[#8996AD]">No invoices generated.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#151F35] dark:bg-[#151F35] text-xs text-[#8996AD]">
                        <tr>
                          <th className="px-4 py-2.5">Invoice</th>
                          <th className="px-4 py-2.5">Issued</th>
                          <th className="px-4 py-2.5">Total</th>
                          <th className="px-4 py-2.5">Paid</th>
                          <th className="px-4 py-2.5">Due</th>
                          <th className="px-4 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                        {invoices.map((inv) => (
                          <tr key={inv.id}>
                            <td className="px-4 py-2.5 font-mono text-xs">{inv.invoiceNumber}</td>
                            <td className="px-4 py-2.5 text-[#8996AD]">{formatDate(inv.issuedAt)}</td>
                            <td className="px-4 py-2.5 tabular-nums">{formatCurrency(inv.totalAmount)}</td>
                            <td className="px-4 py-2.5 tabular-nums text-emerald-500">
                              {formatCurrency(inv.paidAmount)}
                            </td>
                            <td className="px-4 py-2.5 tabular-nums text-amber-500">
                              {formatCurrency(inv.dueAmount)}
                            </td>
                            <td className="px-4 py-2.5">
                              <StatusBadge status={inv.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] shadow-sm overflow-hidden">
                <div className="border-b border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] px-5 py-3.5">
                  <h3 className="text-sm font-medium">Payment history</h3>
                </div>
                {payments.length === 0 ? (
                  <div className="p-6 text-sm text-[#8996AD]">No payments recorded.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#151F35] dark:bg-[#151F35] text-xs text-[#8996AD]">
                        <tr>
                          <th className="px-4 py-2.5">Date</th>
                          <th className="px-4 py-2.5">Method</th>
                          <th className="px-4 py-2.5">Amount</th>
                          <th className="px-4 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                        {payments.map((p) => (
                          <tr key={p.id}>
                            <td className="px-4 py-2.5 text-[#8996AD]">{formatDateTime(p.paidAt)}</td>
                            <td className="px-4 py-2.5">{p.method}</td>
                            <td className="px-4 py-2.5 font-medium tabular-nums">
                              {formatCurrency(p.amount)}
                            </td>
                            <td className="px-4 py-2.5">
                              <StatusBadge status={p.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'renewals' && (
            <div className="space-y-3">
              {memberships.length === 0 ? (
                <EmptyState
                  icon={RefreshCw}
                  title="No renewal history"
                  description="Assign or renew a membership plan to track history."
                />
              ) : (
                memberships.map((ms) => (
                  <div
                    key={ms.id}
                    className="rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] p-5 flex items-center justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{ms.plan?.name || 'Membership'}</span>
                        <StatusBadge status={ms.status} />
                      </div>
                      <p className="mt-1 text-xs text-[#8996AD] tabular-nums">
                        {formatDate(ms.startDate)} to {formatDate(ms.endDate)} ·{' '}
                        {formatCurrency(ms.priceAtPurchase)}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'notes' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] p-5">
                <h3 className="text-sm font-medium mb-2">Member notes</h3>
                <p className="text-sm text-[#8996AD]">{member.notes || 'No notes recorded.'}</p>
              </div>
              <div className="rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] p-5">
                <h3 className="text-sm font-medium mb-4">Audit log</h3>
                {(data.timeline || data.auditLogs || []).length === 0 ? (
                  <p className="text-sm text-[#8996AD]">No audit events recorded.</p>
                ) : (
                  <div className="space-y-3">
                    {(data.timeline || data.auditLogs || []).map((log) => (
                      <div
                        key={log.id}
                        className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-[#CDB4DB]/[0.06] pb-3 last:border-0 text-sm"
                      >
                        <div>
                          <p className="font-medium">{log.action.replace(/_/g, ' ')}</p>
                          {log.metadata && (
                            <p className="text-xs text-[#8996AD]">
                              {JSON.stringify(log.metadata)}
                            </p>
                          )}
                        </div>
                        <span className="text-xs text-[#8996AD] tabular-nums">
                          {formatDateTime(log.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <EasyRenewModal
        open={renewOpen}
        onClose={() => setRenewOpen(false)}
        member={
          member
            ? {
                id: member.id,
                fullName: member.fullName,
                phone: member.phone,
                currentEndDate: activeMembership?.endDate,
              }
            : null
        }
        onSuccess={loadProfile}
      />

      <CollectDueModal
        open={collectOpen}
        onClose={() => setCollectOpen(false)}
        member={
          member
            ? {
                id: member.id,
                fullName: member.fullName,
                dueAmount: totalDue,
              }
            : null
        }
        onSuccess={loadProfile}
      />

      {/* Edit Member + Plan/Dates with required Reason */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit member & plan dates"
        maxWidth="lg"
      >
        <form onSubmit={handleEditSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#8996AD]">Full name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8996AD]">Phone</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8996AD]">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8996AD]">Gender</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
              >
                <option value="">Select</option>
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8996AD]">Plan</label>
              <select
                value={editPlanId}
                onChange={(e) => setEditPlanId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
              >
                <option value="">Keep current</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-[#8996AD]">Start date</label>
                <input
                  type="date"
                  value={editStartDate}
                  onChange={(e) => setEditStartDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#8996AD]">End date</label>
                <input
                  type="date"
                  value={editEndDate}
                  onChange={(e) => setEditEndDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-2.5 py-2 text-xs"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-amber-500">
              Reason for edit (logged in Audit Log) *
            </label>
            <input
              type="text"
              required
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              placeholder="e.g. Corrected phone number / adjusted expiry date"
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] px-4 py-2 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020]"
            >
              {submitting ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Extend Membership Modal */}
      <Modal
        open={extendOpen}
        onClose={() => setExtendOpen(false)}
        title="Extend membership"
        maxWidth="sm"
      >
        <form onSubmit={handleExtend} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#8996AD]">Extra days</label>
            <input
              type="number"
              min="1"
              max="365"
              required
              value={extendDays}
              onChange={(e) => setExtendDays(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#8996AD]">Reason *</label>
            <input
              type="text"
              required
              value={extendReason}
              onChange={(e) => setExtendReason(e.target.value)}
              placeholder="Holiday closure compensation"
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setExtendOpen(false)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] px-4 py-2 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020]"
            >
              {submitting ? 'Extending...' : 'Extend'}
            </button>
          </div>
        </form>
      </Modal>
      <PhotoPreviewModal
        src={photoZoomOpen && member?.photoUrl ? member.photoUrl : null}
        name={member?.fullName || 'Member'}
        subtitle={member?.memberCode}
        onClose={() => setPhotoZoomOpen(false)}
      />
    </AppShell>
  );
}
