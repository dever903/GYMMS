'use client';

import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Modal } from '@/components/ui/Modal';
import { apiFetch, ApiError } from '@/lib/api';
import { formatCurrency } from '@/lib/format';
import { useToast } from '@/components/ui/Toast';

interface CollectDueModalProps {
  open: boolean;
  onClose: () => void;
  member: {
    id: string;
    fullName: string;
    dueAmount?: number;
    invoiceId?: string;
  } | null;
  onSuccess: () => void;
}

export function CollectDueModal({ open, onClose, member, onSuccess }: CollectDueModalProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('UPI');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && member) {
      setAmount(member.dueAmount ? String(member.dueAmount) : '');
      setPaymentMode('UPI');
      setNotes('');
    }
  }, [open, member]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member) return;
    setSaving(true);
    try {
      await apiFetch(`/members/${member.id}/collect-due`, {
        method: 'POST',
        body: JSON.stringify({
          invoiceId: member.invoiceId || undefined,
          amount: Number(amount),
          paymentMode,
          notes: notes.trim() || undefined,
        }),
      });
      toast({ title: `Collected ${formatCurrency(amount)} from ${member.fullName}`, variant: 'success' });
      await queryClient.invalidateQueries();
      onSuccess();
      onClose();
    } catch (err) {
      toast({
        title: 'Collection failed',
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
      title={`Collect due · ${member?.fullName || ''}`}
      maxWidth="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
            Amount (₹)
          </label>
          <input
            type="number"
            min="1"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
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
            Notes
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Balance settlement"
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
            {saving ? 'Recording...' : 'Collect payment'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
