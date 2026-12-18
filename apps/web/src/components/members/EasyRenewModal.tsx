'use client';

import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Printer, MessageCircle } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { apiFetch, ApiError } from '@/lib/api';
import { addDaysToYmd, formatCurrency, formatDate, toIstDateInput } from '@/lib/format';
import { useToast } from '@/components/ui/Toast';

interface PlanOption {
  id: string;
  name: string;
  price: number | string;
  durationDays: number;
}

interface EasyRenewModalProps {
  open: boolean;
  onClose: () => void;
  member: {
    id: string;
    fullName: string;
    phone?: string;
    currentEndDate?: string | null;
  } | null;
  onSuccess: () => void;
}

export function EasyRenewModal({ open, onClose, member, onSuccess }: EasyRenewModalProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [planId, setPlanId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [discount, setDiscount] = useState('0');
  const [paidAmount, setPaidAmount] = useState('');
  const [paidManuallyEdited, setPaidManuallyEdited] = useState(false);
  const [paymentMode, setPaymentMode] = useState('UPI');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState<{
    fullName: string;
    phone?: string;
    planName: string;
    paidAmount: number;
    endDate: string;
    paymentMode: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    apiFetch<{ plans?: PlanOption[] }>('/plans?isActive=true')
      .then((res) => setPlans(res.plans || []))
      .catch(() => {});

    // Smart start date: day after old expiry if active/future, else today (in IST)
    const todayYmd = toIstDateInput(new Date());
    let smartStart = todayYmd;
    if (member?.currentEndDate) {
      const prevEndYmd = toIstDateInput(member.currentEndDate);
      if (prevEndYmd && prevEndYmd >= todayYmd) {
        smartStart = addDaysToYmd(prevEndYmd, 1) || todayYmd;
      }
    }
    setStartDate(smartStart);
    setEndDate('');
    setPlanId('');
    setDiscount('0');
    setPaidAmount('');
    setPaidManuallyEdited(false);
    setPaymentMode('UPI');
    setDueDate('');
    setNotes('');
    setReceipt(null);
  }, [open, member]);

  const selectedPlan = plans.find((p) => p.id === planId);
  const planFee = Number(selectedPlan?.price || 0);
  const clampedDiscount = Math.min(planFee, Math.max(0, Number(discount || 0)));
  const finalAmount = Math.max(0, planFee - clampedDiscount);

  useEffect(() => {
    if (!selectedPlan || !startDate) return;
    const nextEnd = addDaysToYmd(startDate, selectedPlan.durationDays);
    if (nextEnd) setEndDate(nextEnd);
  }, [selectedPlan, startDate]);

  useEffect(() => {
    if (selectedPlan && !paidManuallyEdited) {
      setPaidAmount(String(finalAmount));
    }
  }, [selectedPlan, finalAmount, paidManuallyEdited]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member || !planId) return;
    setSaving(true);
    try {
      await apiFetch(`/members/${member.id}/renew`, {
        method: 'POST',
        body: JSON.stringify({
          planId,
          startDate,
          endDate,
          discount: Number(discount) || 0,
          paidAmount: paidAmount !== '' ? Number(paidAmount) : finalAmount,
          paymentMode,
          dueDate: dueDate || undefined,
          notes: notes.trim() || undefined,
        }),
      });
      toast({ title: `Membership renewed for ${member.fullName}`, variant: 'success' });
      await queryClient.invalidateQueries();
      onSuccess();
      setReceipt({
        fullName: member.fullName,
        phone: member.phone,
        planName: selectedPlan?.name || 'Membership',
        paidAmount: paidAmount !== '' ? Number(paidAmount) : finalAmount,
        endDate,
        paymentMode,
      });
    } catch (err) {
      toast({
        title: 'Renewal failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={receipt ? 'Renewal receipt' : `Renew membership · ${member?.fullName || ''}`}
      maxWidth="md"
    >
      {receipt ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#151F35] dark:bg-[#151F35] p-4 text-sm space-y-2">
            <div className="flex justify-between">
              <span className="text-[#8996AD]">Member</span>
              <span className="font-medium">{receipt.fullName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8996AD]">Plan</span>
              <span>{receipt.planName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8996AD]">New expiry</span>
              <span className="tabular-nums">{formatDate(receipt.endDate)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8996AD]">Paid ({receipt.paymentMode})</span>
              <span className="font-semibold text-emerald-500 tabular-nums">
                {formatCurrency(receipt.paidAmount)}
              </span>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] px-3.5 py-2 text-sm font-medium"
            >
              <Printer className="h-4 w-4" strokeWidth={1.5} />
              <span>Print receipt</span>
            </button>
            {receipt.phone && (
              <a
                href={`https://wa.me/${receipt.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                  `Hi ${receipt.fullName}, your ${receipt.planName} renewal is confirmed until ${formatDate(
                    receipt.endDate
                  )}. Paid: ${formatCurrency(receipt.paidAmount)}.`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-[#CDB4DB]"
              >
                <MessageCircle className="h-4 w-4" strokeWidth={1.5} />
                <span>WhatsApp</span>
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020]"
            >
              Done
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
              Membership plan *
            </label>
            <select
              required
              value={planId}
              onChange={(e) => {
                setPlanId(e.target.value);
                setPaidManuallyEdited(false);
              }}
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
            >
              <option value="">Select plan</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {formatCurrency(p.price)} ({p.durationDays}d)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
                Start date
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
                New expiry date
              </label>
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
                Discount (₹)
              </label>
              <input
                type="number"
                min="0"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
                Paid now (₹)
              </label>
              <input
                type="number"
                min="0"
                value={paidAmount}
                onChange={(e) => {
                  setPaidManuallyEdited(true);
                  setPaidAmount(e.target.value);
                }}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
                Payment mode
              </label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
              >
                <option value="UPI">UPI</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
                <option value="BANK_TRANSFER">Bank transfer</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
                Due date (if partial)
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
              Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] px-4 py-2 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020] hover:bg-[#ffc8dd] disabled:opacity-50"
            >
              {saving ? 'Renewing...' : 'Renew & generate receipt'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
