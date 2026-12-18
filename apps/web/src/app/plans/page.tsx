'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, PowerOff, CreditCard } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { hasModulePermission, useAuth } from '@/lib/auth-context';
import { apiFetch, ApiError } from '@/lib/api';
import { formatCurrency } from '@/lib/format';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { EmptyState, Skeleton, StatusBadge } from '@/components/ui/Status';
import { useToast } from '@/components/ui/Toast';

interface MembershipPlan {
  id: string;
  name: string;
  description?: string | null;
  planType: string;
  durationDays: number;
  sessionLimit?: number | null;
  price: number | string;
  gstRate: number | string;
  isActive: boolean;
}

const PLAN_TYPES = [
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'QUARTERLY', label: 'Quarterly' },
  { value: 'HALF_YEARLY', label: 'Half-yearly' },
  { value: 'ANNUAL', label: 'Annual' },
  { value: 'PT', label: 'Personal training' },
  { value: 'GROUP', label: 'Group class' },
  { value: 'DAY_PASS', label: 'Day pass' },
  { value: 'SESSION_BASED', label: 'Session-based' },
  { value: 'CUSTOM', label: 'Custom' },
];

export default function PlansPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const canAddPlan = hasModulePermission(user, 'plans', 'add');
  const canEditPlan = hasModulePermission(user, 'plans', 'edit');
  const canDeletePlan = hasModulePermission(user, 'plans', 'delete');
  const [gstEnabled, setGstEnabled] = useState(true);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [includeInactive, setIncludeInactive] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MembershipPlan | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<MembershipPlan | null>(null);
  const [saving, setSaving] = useState(false);

  // Form
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [planType, setPlanType] = useState('MONTHLY');
  const [durationDays, setDurationDays] = useState('30');
  const [sessionLimit, setSessionLimit] = useState('');
  const [price, setPrice] = useState('');
  const [gstRate, setGstRate] = useState('18');

  const loadPlans = useCallback(async () => {
    setLoading(true);
    try {
      const query = includeInactive ? '' : '?isActive=true';
      const res = await apiFetch<{ plans: MembershipPlan[] }>(`/plans${query}`);
      setPlans(res.plans || []);
    } catch (err) {
      toast({
        title: 'Failed to load plans',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [includeInactive, toast]);

  useEffect(() => {
    loadPlans();
    apiFetch<{ extendedSettings?: { gstEnabled?: boolean } }>('/settings/dashboard')
      .then((res) => {
        const enabled = res.extendedSettings?.gstEnabled !== false;
        setGstEnabled(enabled);
        if (!enabled) setGstRate('0');
      })
      .catch(() => {});
  }, [loadPlans]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setPlanType('MONTHLY');
    setDurationDays('30');
    setSessionLimit('');
    setPrice('');
    setGstRate('18');
    setModalOpen(true);
  };

  const openEdit = (plan: MembershipPlan) => {
    setEditing(plan);
    setName(plan.name);
    setDescription(plan.description || '');
    setPlanType(plan.planType);
    setDurationDays(String(plan.durationDays));
    setSessionLimit(plan.sessionLimit ? String(plan.sessionLimit) : '');
    setPrice(String(plan.price));
    setGstRate(String(plan.gstRate ?? 18));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || undefined,
        planType,
        durationDays: Number(durationDays),
        sessionLimit: sessionLimit ? Number(sessionLimit) : null,
        price: Number(price),
        gstRate: Number(gstRate) || 0,
      };
      if (editing) {
        await apiFetch(`/plans/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        toast({ title: 'Plan updated', variant: 'success' });
      } else {
        await apiFetch('/plans', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast({ title: 'Plan created', variant: 'success' });
      }
      setModalOpen(false);
      loadPlans();
    } catch (err) {
      toast({
        title: 'Failed to save plan',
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
      await apiFetch(`/plans/${deactivateTarget.id}`, { method: 'DELETE' });
      toast({ title: 'Plan deactivated', variant: 'success' });
      setDeactivateTarget(null);
      loadPlans();
    } catch (err) {
      toast({
        title: 'Deactivation failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Membership plans"
      subtitle={
        gstEnabled
          ? 'Configure pricing, durations, session packs, and GST rates'
          : 'Configure pricing, durations, and session packs'
      }
      actions={
        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-2 text-sm text-[#8996AD] cursor-pointer">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(e) => setIncludeInactive(e.target.checked)}
              className="rounded border-slate-300 text-[#ffc8dd] focus:ring-[#2563EB]"
            />
            <span>Show inactive</span>
          </label>
          {canAddPlan && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#ffc8dd] px-3.5 py-2 text-sm font-medium text-[#0A1020] hover:opacity-90"
            >
              <Plus className="h-4 w-4" strokeWidth={1.5} />
              <span>New plan</span>
            </button>
          )}
        </div>
      }
    >
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : plans.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="No membership plans"
          description="Create your first membership plan so front-desk staff can enroll members."
          action={
            canAddPlan ? (
              <button
                type="button"
                onClick={openCreate}
                className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020] hover:opacity-90"
              >
                Create plan
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="flex flex-col justify-between rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 shadow-sm"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-medium text-[#CDB4DB]">{plan.name}</h2>
                    <p className="text-xs text-[#8996AD]">
                      {PLAN_TYPES.find((t) => t.value === plan.planType)?.label || plan.planType}
                    </p>
                  </div>
                  <StatusBadge status={plan.isActive ? 'ACTIVE' : 'INACTIVE'} />
                </div>

                <p className="mt-4 text-2xl font-semibold text-[#CDB4DB] tabular-nums">
                  {formatCurrency(plan.price)}
                </p>
                <p className="mt-1 text-xs text-[#8996AD] tabular-nums">
                  {plan.durationDays} days
                  {plan.sessionLimit ? ` · ${plan.sessionLimit} sessions` : ''}
                  {gstEnabled ? ` · ${plan.gstRate}% GST` : ''}
                </p>

                {plan.description && (
                  <p className="mt-3 text-sm text-[#8996AD] line-clamp-2">{plan.description}</p>
                )}
              </div>

              {(canEditPlan || canDeletePlan) && (
                <div className="mt-5 flex items-center justify-end gap-2 border-t border-[#CDB4DB]/[0.08] pt-3">
                  {canEditPlan && (
                    <button
                      type="button"
                      onClick={() => openEdit(plan)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-2.5 py-1.5 text-xs font-medium text-[#CDB4DB] hover:bg-[#151F35]"
                    >
                      <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>Edit</span>
                    </button>
                  )}
                  {canDeletePlan && plan.isActive && (
                    <button
                      type="button"
                      onClick={() => setDeactivateTarget(plan)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-2.5 py-1.5 text-xs font-medium text-rose-400 hover:bg-rose-500/10"
                    >
                      <PowerOff className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>Deactivate</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit membership plan' : 'Create membership plan'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#CDB4DB]">Plan name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Quarterly Pro"
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Plan type</label>
              <select
                value={planType}
                onChange={(e) => setPlanType(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-2 text-sm"
              >
                {PLAN_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Duration (days)</label>
              <input
                type="number"
                min="1"
                required
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Price (₹)</label>
              <input
                type="number"
                min="0"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            {gstEnabled && (
              <div>
                <label className="block text-sm font-medium text-[#CDB4DB]">GST rate (%)</label>
                <input
                  type="number"
                  min="0"
                  max="28"
                  value={gstRate}
                  onChange={(e) => setGstRate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm tabular-nums"
                />
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">
                Session limit (optional)
              </label>
              <input
                type="number"
                min="1"
                value={sessionLimit}
                onChange={(e) => setSessionLimit(e.target.value)}
                placeholder="Unlimited"
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#CDB4DB]">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-4 py-2 text-sm font-medium text-[#CDB4DB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020] hover:opacity-90 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editing ? 'Save plan' : 'Create plan'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={handleDeactivate}
        title="Deactivate plan"
        description={`Deactivate "${deactivateTarget?.name}"? Existing members on this plan will not be affected.`}
        confirmLabel="Deactivate"
        destructive
        loading={saving}
      />
    </AppShell>
  );
}
