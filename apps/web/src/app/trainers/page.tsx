'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Pencil,
  UserCheck,
  IndianRupee,
  PowerOff,
  Users,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { hasModulePermission, useAuth } from '@/lib/auth-context';
import { apiFetch, ApiError } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/format';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { MemberPicker } from '@/components/ui/MemberPicker';
import { EmptyState, Skeleton, StatusBadge } from '@/components/ui/Status';
import { useToast } from '@/components/ui/Toast';

interface TrainerPayout {
  id: string;
  amount: number;
  paidAt: string;
  mode: string;
  note?: string;
}

interface TrainerAssignedMember {
  id: string;
  memberCode: string;
  fullName: string;
  phone: string;
  status: string;
}

interface TrainerRecord {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  gender?: string;
  photoUrl?: string;
  specialization?: string;
  experienceYears?: number;
  joiningDate?: string;
  salaryType: 'FIXED' | 'PER_MEMBER';
  salaryAmount: number;
  idProofUrl?: string;
  status: 'ACTIVE' | 'INACTIVE';
  notes?: string;
  assignedMembers?: number;
  assignedMemberList?: TrainerAssignedMember[];
  expiringSoonCount?: number;
  renewedCount?: number;
  payouts?: TrainerPayout[];
}

interface SimpleMember {
  id: string;
  fullName: string;
  memberCode: string;
}

export default function TrainersPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const canAddTrainer = hasModulePermission(user, 'trainers', 'add');
  const canEditTrainer = hasModulePermission(user, 'trainers', 'edit');
  const canDeleteTrainer = hasModulePermission(user, 'trainers', 'delete');
  const [trainers, setTrainers] = useState<TrainerRecord[]>([]);
  const [allMembers, setAllMembers] = useState<SimpleMember[]>([]);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TrainerRecord | null>(null);
  const [detailTrainer, setDetailTrainer] = useState<TrainerRecord | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<TrainerRecord | null>(null);
  const [saving, setSaving] = useState(false);

  // Add/Edit Trainer Form
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState('MALE');
  const [specialization, setSpecialization] = useState('');
  const [experienceYears, setExperienceYears] = useState('3');
  const [joiningDate, setJoiningDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [salaryType, setSalaryType] = useState<'FIXED' | 'PER_MEMBER'>('FIXED');
  const [salaryAmount, setSalaryAmount] = useState('25000');
  const [notes, setNotes] = useState('');

  // Assign member form
  const [assignMemberId, setAssignMemberId] = useState('');

  // Payout form
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutMode, setPayoutMode] = useState('BANK_TRANSFER');
  const [payoutNote, setPayoutNote] = useState('');

  const loadTrainers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ trainers: TrainerRecord[] }>('/trainers');
      setTrainers(res.trainers || []);
      if (detailTrainer) {
        const refreshed = (res.trainers || []).find((t) => t.id === detailTrainer.id);
        if (refreshed) setDetailTrainer(refreshed);
      }
    } catch (err) {
      toast({
        title: 'Failed to load trainers',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [detailTrainer, toast]);

  useEffect(() => {
    loadTrainers();
    apiFetch<{ members?: SimpleMember[] }>('/members?limit=100')
      .then((res) => setAllMembers(res.members || []))
      .catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const openCreate = () => {
    setEditing(null);
    setFullName('');
    setPhone('');
    setEmail('');
    setGender('MALE');
    setSpecialization('');
    setExperienceYears('3');
    setJoiningDate(new Date().toISOString().slice(0, 10));
    setSalaryType('FIXED');
    setSalaryAmount('25000');
    setNotes('');
    setFormOpen(true);
  };

  const openEdit = (t: TrainerRecord) => {
    setEditing(t);
    setFullName(t.fullName);
    setPhone(t.phone);
    setEmail(t.email || '');
    setGender(t.gender || 'MALE');
    setSpecialization(t.specialization || '');
    setExperienceYears(String(t.experienceYears ?? 2));
    setJoiningDate(t.joiningDate ? t.joiningDate.slice(0, 10) : '');
    setSalaryType(t.salaryType || 'FIXED');
    setSalaryAmount(String(t.salaryAmount || 0));
    setNotes(t.notes || '');
    setFormOpen(true);
  };

  const handleSaveTrainer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        gender,
        specialization: specialization.trim() || undefined,
        experienceYears: Number(experienceYears) || 0,
        joiningDate: joiningDate || undefined,
        salaryType,
        salaryAmount: Number(salaryAmount) || 0,
        notes: notes.trim() || undefined,
      };
      if (editing) {
        await apiFetch(`/trainers/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        toast({ title: 'Trainer updated', variant: 'success' });
      } else {
        await apiFetch('/trainers', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast({ title: 'Trainer added', variant: 'success' });
      }
      setFormOpen(false);
      loadTrainers();
    } catch (err) {
      toast({
        title: 'Save failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAssignMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailTrainer || !assignMemberId) return;
    setSaving(true);
    try {
      await apiFetch(`/trainers/${detailTrainer.id}/assign`, {
        method: 'POST',
        body: JSON.stringify({ memberId: assignMemberId, action: 'assign' }),
      });
      toast({ title: 'Member assigned to trainer', variant: 'success' });
      setAssignMemberId('');
      loadTrainers();
    } catch (err) {
      toast({
        title: 'Assignment failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleUnassignMember = async (memberId: string) => {
    if (!detailTrainer) return;
    setSaving(true);
    try {
      await apiFetch(`/trainers/${detailTrainer.id}/assign`, {
        method: 'POST',
        body: JSON.stringify({ memberId, action: 'unassign' }),
      });
      toast({ title: 'Member removed from trainer', variant: 'success' });
      loadTrainers();
    } catch (err) {
      toast({
        title: 'Remove failed',
        description: err instanceof Error ? err.message : String(err),
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTransferMember = async (memberId: string, targetTrainerId: string) => {
    if (!detailTrainer || !targetTrainerId) return;
    setSaving(true);
    try {
      await apiFetch(`/trainers/${detailTrainer.id}/assign`, {
        method: 'POST',
        body: JSON.stringify({ memberId, action: 'transfer', targetTrainerId }),
      });
      toast({ title: 'Member transferred', variant: 'success' });
      loadTrainers();
    } catch (err) {
      toast({
        title: 'Transfer failed',
        description: err instanceof Error ? err.message : String(err),
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailTrainer) return;
    setSaving(true);
    try {
      await apiFetch(`/trainers/${detailTrainer.id}/payout`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(payoutAmount),
          mode: payoutMode,
          note: payoutNote.trim() || undefined,
        }),
      });
      toast({
        title: 'Salary payout recorded',
        description: 'An expense entry was automatically created.',
        variant: 'success',
      });
      setPayoutAmount('');
      setPayoutNote('');
      loadTrainers();
    } catch (err) {
      toast({
        title: 'Payout failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async () => {
    if (!deactivateTarget) return;
    setSaving(true);
    try {
      await apiFetch(`/trainers/${deactivateTarget.id}/deactivate`, {
        method: 'PATCH',
      });
      toast({ title: 'Trainer deactivated', variant: 'success' });
      setDeactivateTarget(null);
      setDetailTrainer(null);
      loadTrainers();
    } catch (err) {
      toast({
        title: 'Cannot deactivate trainer',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Trainers"
      subtitle="Trainer profiles, assigned members, and salary payouts"
      actions={
        canAddTrainer ? (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#ffc8dd] px-3.5 py-2 text-xs font-medium text-[#0A1020] hover:bg-[#ffc8dd]"
          >
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            <span>Add trainer</span>
          </button>
        ) : undefined
      }
    >
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : trainers.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title="No trainers added"
          description="Add your gym trainers to assign clients and track salary payouts."
          action={
            canAddTrainer ? (
              <button
                type="button"
                onClick={openCreate}
                className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020]"
              >
                Add trainer
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {trainers.map((t) => {
            const memberCount = t.assignedMembers ?? t.assignedMemberList?.length ?? 0;
            return (
              <div
                key={t.id}
                className="rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] p-5 shadow-sm flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base font-semibold text-[#CDB4DB] dark:text-[#F4F7FF]">
                        {t.fullName}
                      </h2>
                      <p className="text-xs text-[#8996AD]">
                        {t.specialization || 'General fitness'} · {t.experienceYears ?? 0} yrs exp
                      </p>
                    </div>
                    <StatusBadge status={t.status} />
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-slate-100 dark:border-[#CDB4DB]/[0.06] bg-[#151F35] dark:bg-[#151F35] p-3 text-center">
                    <div>
                      <p className="text-base font-semibold tabular-nums">{memberCount}</p>
                      <p className="text-[11px] text-[#8996AD]">Members</p>
                    </div>
                    <div>
                      <p className="text-base font-semibold tabular-nums text-amber-500">
                        {t.expiringSoonCount ?? 0}
                      </p>
                      <p className="text-[11px] text-[#8996AD]">Expiring</p>
                    </div>
                    <div>
                      <p className="text-base font-semibold tabular-nums text-emerald-500">
                        {t.renewedCount ?? 0}
                      </p>
                      <p className="text-[11px] text-[#8996AD]">Renewed</p>
                    </div>
                  </div>

                  <p className="mt-3 text-xs text-[#8996AD] tabular-nums">
                    Salary: {formatCurrency(t.salaryAmount)}{' '}
                    {t.salaryType === 'PER_MEMBER' ? '/ member' : '/ month'}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 dark:border-[#CDB4DB]/[0.06] pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setDetailTrainer(t);
                      setPayoutAmount(String(t.salaryAmount || ''));
                    }}
                    className="text-xs font-medium text-[#ffc8dd] hover:underline"
                  >
                    Manage &amp; payouts
                  </button>
                  <div className="flex items-center gap-1.5">
                    {canEditTrainer && (
                      <button
                        type="button"
                        onClick={() => openEdit(t)}
                        className="rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] p-1.5 text-[#8996AD] dark:text-[#8996AD]"
                        title="Edit trainer"
                      >
                        <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                    )}
                    {canDeleteTrainer && t.status === 'ACTIVE' && (
                      <button
                        type="button"
                        onClick={() => setDeactivateTarget(t)}
                        className="rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] p-1.5 text-rose-500 hover:bg-rose-500/10"
                        title="Deactivate trainer"
                      >
                        <PowerOff className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Trainer Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit trainer' : 'Add new trainer'}
        maxWidth="lg"
      >
        <form onSubmit={handleSaveTrainer} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#8996AD]">Full name *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8996AD]">Phone *</label>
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
              <label className="block text-xs font-medium text-[#8996AD]">Specialization</label>
              <input
                type="text"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                placeholder="Strength & Conditioning"
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8996AD]">Experience (years)</label>
              <input
                type="number"
                min="0"
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8996AD]">Joining date</label>
              <input
                type="date"
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8996AD]">Salary type</label>
              <select
                value={salaryType}
                onChange={(e) => setSalaryType(e.target.value as 'FIXED' | 'PER_MEMBER')}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
              >
                <option value="FIXED">Fixed monthly</option>
                <option value="PER_MEMBER">Per member</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8996AD]">Salary amount (₹)</label>
              <input
                type="number"
                min="0"
                required
                value={salaryAmount}
                onChange={(e) => setSalaryAmount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#8996AD]">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] px-4 py-2 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020]"
            >
              {saving ? 'Saving...' : 'Save trainer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Trainer Detail & Payouts Modal */}
      <Modal
        open={Boolean(detailTrainer)}
        onClose={() => setDetailTrainer(null)}
        title={detailTrainer ? `${detailTrainer.fullName} · Details & Payouts` : ''}
        maxWidth="xl"
      >
        {detailTrainer && (
          <div className="space-y-6">
            {/* Assign member */}
            {canEditTrainer && (
              <form onSubmit={handleAssignMember} className="flex flex-wrap gap-2">
                <MemberPicker
                  members={allMembers}
                  value={assignMemberId}
                  onChange={setAssignMemberId}
                  placeholder={`Search member by name, mobile, or ID to assign to ${detailTrainer.fullName}...`}
                  className="flex-1 min-w-[220px]"
                />
                <button
                  type="submit"
                  disabled={saving || !assignMemberId}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#ffc8dd] px-4 py-2 text-xs font-medium text-[#0A1020] disabled:opacity-50"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>Assign</span>
                </button>
              </form>
            )}

            {/* Assigned members list */}
            <div className="rounded-xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] overflow-hidden">
              <div className="bg-[#151F35] dark:bg-[#151F35] px-4 py-2.5 text-xs font-medium text-[#8996AD]">
                Assigned members ({detailTrainer.assignedMemberList?.length ?? 0})
              </div>
              {(detailTrainer.assignedMemberList?.length ?? 0) === 0 ? (
                <div className="p-4 text-xs text-[#8996AD]">No members assigned yet.</div>
              ) : (
                <div className="divide-y divide-[#CDB4DB]/[0.06] max-h-56 overflow-y-auto">
                  {detailTrainer.assignedMemberList!.map((m) => (
                    <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                      <div className="min-w-0">
                        <a
                          href={`/members/${m.id}`}
                          className="font-medium text-[#CDB4DB] hover:text-[#ffc8dd]"
                        >
                          {m.fullName}
                        </a>{' '}
                        <span className="text-xs text-[#8996AD]">({m.memberCode})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={m.status} />
                        {canEditTrainer && trainers.filter((t) => t.id !== detailTrainer.id && t.status === 'ACTIVE').length > 0 && (
                          <select
                            defaultValue=""
                            disabled={saving}
                            onChange={(e) => {
                              if (e.target.value) handleTransferMember(m.id, e.target.value);
                            }}
                            aria-label={`Transfer ${m.fullName}`}
                            className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-2 py-1 text-[11px] text-[#8996AD]"
                          >
                            <option value="">Transfer...</option>
                            {trainers
                              .filter((t) => t.id !== detailTrainer.id && t.status === 'ACTIVE')
                              .map((t) => (
                                <option key={t.id} value={t.id}>
                                  → {t.fullName}
                                </option>
                              ))}
                          </select>
                        )}
                        {canEditTrainer && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleUnassignMember(m.id)}
                            className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={handleDeactivate}
        title="Deactivate trainer"
        description={`Deactivate ${deactivateTarget?.fullName}? Trainers with active assigned members must be reassigned first.`}
        confirmLabel="Deactivate"
        destructive
        loading={saving}
      />
    </AppShell>
  );
}
