'use client';

import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Phone, MessageCircle, UserPlus, Plus, MessageSquarePlus } from 'lucide-react';
import { EnquiryItem } from '@/types/dashboard';
import { apiFetch, ApiError } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/format';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, Skeleton } from '@/components/ui/Status';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/lib/auth-context';

interface PlanOption {
  id: string;
  name: string;
  price: number | string;
}

interface EnquiriesWidgetProps {
  enquiries: EnquiryItem[];
  plans: PlanOption[];
  loading?: boolean;
  onRefresh: () => void;
}

const STATUS_STYLE: Record<string, string> = {
  NEW: 'border-blue-200 bg-blue-50 text-blue-700',
  FOLLOW_UP: 'border-amber-200 bg-amber-50 text-amber-700',
  CONVERTED: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  LOST: 'border-[#CDB4DB]/[0.08] bg-slate-100 text-[#8996AD]',
};

export function EnquiriesWidget({
  enquiries,
  plans,
  loading,
  onRefresh,
}: EnquiriesWidgetProps) {
  const { toast } = useToast();
  const { user } = useAuth();
  const hidePhone = Boolean(user?.permissions?.restrictions?.hidePhone);
  const queryClient = useQueryClient();
  const [addOpen, setAddOpen] = useState(false);
  const [convertTarget, setConvertTarget] = useState<EnquiryItem | null>(null);
  const [saving, setSaving] = useState(false);

  // Add enquiry form
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [source, setSource] = useState('WALK_IN');
  const [interestedPlan, setInterestedPlan] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [notes, setNotes] = useState('');

  // Convert to member form
  const [planId, setPlanId] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');

  const todayIso = new Date().toISOString().slice(0, 10);

  const handleAddEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/dashboard/enquiries', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          source,
          interestedPlan: interestedPlan.trim() || undefined,
          followUpDate: followUpDate || undefined,
          notes: notes.trim() || undefined,
        }),
      });
      toast({ title: 'Enquiry added', variant: 'success' });
      setAddOpen(false);
      setFullName('');
      setPhone('');
      setEmail('');
      setNotes('');
      await queryClient.invalidateQueries();
      onRefresh();
    } catch (err) {
      toast({
        title: 'Failed to add enquiry',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: string, status: EnquiryItem['status']) => {
    try {
      await apiFetch(`/dashboard/enquiries/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast({ title: 'Enquiry status updated', variant: 'success' });
      onRefresh();
    } catch (err) {
      toast({
        title: 'Status update failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertTarget) return;
    setSaving(true);
    try {
      await apiFetch('/members', {
        method: 'POST',
        body: JSON.stringify({
          fullName: convertTarget.fullName,
          phone: convertTarget.phone,
          email: convertTarget.email || undefined,
          notes: convertTarget.notes || undefined,
          planId: planId || undefined,
          paymentMethod: planId ? paymentMethod : undefined,
          paidAmount: planId && paidAmount !== '' ? Number(paidAmount) : undefined,
        }),
      });
      await apiFetch(`/dashboard/enquiries/${convertTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'CONVERTED' }),
      });
      toast({ title: 'Enquiry converted to member', variant: 'success' });
      setConvertTarget(null);
      setPlanId('');
      setPaidAmount('');
      onRefresh();
    } catch (err) {
      toast({
        title: 'Conversion failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      id="enquiries"
      className="rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-slate-800 bg-[#1B2942] dark:bg-slate-900 shadow-sm overflow-hidden"
    >
      <div className="flex items-center justify-between border-b border-[#CDB4DB]/[0.08] dark:border-slate-800 px-5 py-4">
        <div>
          <h2 className="text-sm font-medium text-[#CDB4DB] dark:text-slate-100">
            New enquiries & leads
          </h2>
          <p className="text-xs text-[#8996AD] dark:text-slate-400">
            Walk-ins, Instagram, and referral follow-ups
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex items-center gap-1 rounded-lg bg-[#ffc8dd] px-3 py-1.5 text-xs font-medium text-[#0A1020] hover:opacity-90"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>Add enquiry</span>
        </button>
      </div>

      {loading ? (
        <div className="p-5 space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : enquiries.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={MessageSquarePlus}
            title="No enquiries yet"
            description="Add walk-in or social media leads to track conversions."
          />
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {enquiries.map((enq) => {
            const isFollowUpToday =
              enq.followUpDate && enq.followUpDate.slice(0, 10) === todayIso;
            return (
              <div
                key={enq.id}
                className={`flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between ${
                  isFollowUpToday ? 'bg-amber-50/40 dark:bg-amber-950/10' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-sm text-[#CDB4DB] dark:text-slate-100">
                      {enq.fullName}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                        STATUS_STYLE[enq.status] || STATUS_STYLE.NEW
                      }`}
                    >
                      {enq.status.replace('_', ' ')}
                    </span>
                    {isFollowUpToday && (
                      <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
                        Follow-up today
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#8996AD] tabular-nums">
                    {hidePhone ? `••••••${String(enq.phone || '').slice(-4)}` : enq.phone}
                    {enq.email ? ` · ${enq.email}` : ''}
                    {' · '}
                    {enq.source.replace('_', ' ')}
                    {enq.interestedPlan
                      ? ` · ${plans.find((p) => p.id === enq.interestedPlan)?.name ?? enq.interestedPlan}`
                      : ''}
                    {enq.followUpDate ? ` · Follow-up ${formatDate(enq.followUpDate)}` : ''}
                  </p>
                  {enq.notes && (
                    <p className="mt-1 text-xs text-[#CDB4DB]/80">{enq.notes}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={enq.status}
                    onChange={(e) =>
                      handleStatusChange(enq.id, e.target.value as EnquiryItem['status'])
                    }
                    aria-label={`Status for ${enq.fullName}`}
                    className="rounded-lg border border-[#CDB4DB]/[0.08] dark:border-slate-700 bg-[#1B2942] dark:bg-slate-800 px-2 py-1 text-xs text-[#CDB4DB] dark:text-slate-200"
                  >
                    <option value="NEW">New</option>
                    <option value="FOLLOW_UP">Follow-up</option>
                    <option value="CONVERTED">Converted</option>
                    <option value="LOST">Lost</option>
                  </select>

                  {enq.status !== 'CONVERTED' && (
                    <button
                      type="button"
                      onClick={() => setConvertTarget(enq)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-[#CDB4DB] hover:bg-emerald-700"
                    >
                      <UserPlus className="h-3 w-3" strokeWidth={1.5} />
                      <span>Convert</span>
                    </button>
                  )}

                  {!hidePhone && (
                    <>
                      <a
                        href={`tel:${enq.phone}`}
                        title="Call"
                        className="rounded-lg border border-[#CDB4DB]/[0.08] dark:border-slate-700 p-1.5 text-[#8996AD] dark:text-slate-300 hover:bg-[#151F35]"
                      >
                        <Phone className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </a>
                      <a
                        href={`https://wa.me/${enq.phone.replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noreferrer"
                        title="WhatsApp"
                        className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-1.5 text-emerald-700 dark:text-emerald-300"
                      >
                        <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </a>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Enquiry Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add new enquiry" maxWidth="md">
        <form onSubmit={handleAddEnquiry} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Full name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Phone</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Source</label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-2 text-sm"
              >
                <option value="WALK_IN">Walk-in</option>
                <option value="INSTAGRAM">Instagram</option>
                <option value="REFERRAL">Referral</option>
                <option value="CALL">Phone call</option>
                <option value="WEBSITE">Website</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Interested plan</label>
              <input
                type="text"
                value={interestedPlan}
                onChange={(e) => setInterestedPlan(e.target.value)}
                placeholder="Quarterly Pro"
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Follow-up date</label>
              <input
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#CDB4DB]">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-4 py-2 text-sm font-medium text-[#CDB4DB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020] hover:opacity-90 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save enquiry'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Convert to Member Modal */}
      <Modal
        open={Boolean(convertTarget)}
        onClose={() => setConvertTarget(null)}
        title={`Convert ${convertTarget?.fullName || ''} to member`}
        maxWidth="md"
      >
        <form onSubmit={handleConvert} className="space-y-4">
          <div className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#151F35] p-3 text-sm text-[#CDB4DB]">
            <p className="font-medium">{convertTarget?.fullName}</p>
            <p className="text-xs text-[#8996AD]">
              {hidePhone ? `••••••${String(convertTarget?.phone || '').slice(-4)}` : convertTarget?.phone}{' '}
              {convertTarget?.email ? `· ${convertTarget.email}` : ''}
            </p>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#CDB4DB]">Assign membership plan</label>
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
              <option value="">Create member without plan</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({formatCurrency(p.price)})
                </option>
              ))}
            </select>
          </div>
          {planId && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-[#CDB4DB]">Paid amount (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#CDB4DB]">Payment mode</label>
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
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setConvertTarget(null)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-4 py-2 text-sm font-medium text-[#CDB4DB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-[#CDB4DB] hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? 'Converting...' : 'Complete admission'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
