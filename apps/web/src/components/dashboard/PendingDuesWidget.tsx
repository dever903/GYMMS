'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { IndianRupee, MessageCircle, Printer, Receipt } from 'lucide-react';
import { PendingDueItem } from '@/types/dashboard';
import { formatCurrency, formatDate } from '@/lib/format';
import { apiFetch, ApiError } from '@/lib/api';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, Skeleton } from '@/components/ui/Status';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/lib/auth-context';

interface PendingDuesWidgetProps {
  dues: PendingDueItem[];
  loading?: boolean;
  restrictedFinancials?: boolean;
  onPaymentRecorded: () => void;
}

export function PendingDuesWidget({
  dues,
  loading,
  restrictedFinancials,
  onPaymentRecorded,
}: PendingDuesWidgetProps) {
  const { toast } = useToast();
  const { user } = useAuth();
  const hidePhone = Boolean(user?.permissions?.restrictions?.hidePhone);
  const [collectTarget, setCollectTarget] = useState<PendingDueItem | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('UPI');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState<{
    memberName: string;
    invoiceNumber: string;
    amount: number;
    method: string;
    date: string;
  } | null>(null);

  const openCollect = (item: PendingDueItem) => {
    setCollectTarget(item);
    setAmount(String(item.dueAmount));
    setMethod('UPI');
    setNotes('');
    setReceipt(null);
  };

  const handleCollect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget) return;
    setSaving(true);
    try {
      await apiFetch('/billing/payments', {
        method: 'POST',
        body: JSON.stringify({
          invoiceId: collectTarget.invoiceId,
          amount: Number(amount),
          method,
          notes: notes.trim() || undefined,
        }),
      });
      toast({ title: 'Payment collected', variant: 'success' });
      setReceipt({
        memberName: collectTarget.fullName,
        invoiceNumber: collectTarget.invoiceNumber,
        amount: Number(amount),
        method,
        date: new Date().toISOString(),
      });
      onPaymentRecorded();
    } catch (err) {
      toast({
        title: 'Payment failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      id="dues"
      className="rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-slate-800 bg-[#1B2942] dark:bg-slate-900 shadow-sm overflow-hidden"
    >
      <div className="flex items-center justify-between border-b border-[#CDB4DB]/[0.08] dark:border-slate-800 px-5 py-4">
        <div>
          <h2 className="text-sm font-medium text-[#CDB4DB] dark:text-slate-100">Pending dues</h2>
          <p className="text-xs text-[#8996AD] dark:text-slate-400">
            Unpaid and partially paid member invoices
          </p>
        </div>
        <Link
          href="/billing"
          className="text-xs font-medium text-[#ffc8dd] hover:text-[#1D4ED8]"
        >
          View all billing
        </Link>
      </div>

      {restrictedFinancials ? (
        <div className="p-6 text-sm text-[#8996AD]">
          Financial details are restricted for your role.
        </div>
      ) : loading ? (
        <div className="p-5 space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : dues.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={Receipt}
            title="No pending dues"
            description="All issued invoices are settled."
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#CDB4DB]/[0.08] dark:border-slate-800 bg-[#151F35] dark:bg-slate-800/50 text-xs font-medium text-[#8996AD]">
              <tr>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Due amount</th>
                <th className="px-4 py-3">Due date</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {dues.map((d) => {
                const overdue = d.daysOverdue > 0;
                const waText = encodeURIComponent(
                  `Hi ${d.fullName}, a balance of ${formatCurrency(
                    d.dueAmount
                  )} is pending on invoice ${d.invoiceNumber}. Please settle at your convenience.`
                );
                return (
                  <tr
                    key={d.invoiceId}
                    className={
                      overdue
                        ? 'bg-rose-50/40 dark:bg-rose-950/10 hover:bg-rose-50/70'
                        : 'hover:bg-[#151F35]/70 dark:hover:bg-slate-800/40'
                    }
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/members/${d.memberId}`}
                        className="font-medium text-[#CDB4DB] dark:text-slate-100 hover:text-[#ffc8dd]"
                      >
                        {d.fullName}
                      </Link>
                      <p className="text-xs text-[#8996AD] tabular-nums">
                        {hidePhone ? `••••••${String(d.phone || '').slice(-4)}` : d.phone}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#8996AD] dark:text-slate-400">
                      {d.invoiceNumber}
                    </td>
                    <td className="px-4 py-3 font-medium text-amber-700 dark:text-amber-400 tabular-nums">
                      {formatCurrency(d.dueAmount)}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums">
                      <span className={overdue ? 'font-medium text-rose-600' : 'text-[#8996AD]'}>
                        {formatDate(d.dueDate)}
                        {overdue ? ` (${d.daysOverdue}d overdue)` : ''}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openCollect(d)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#ffc8dd] px-2.5 py-1 text-xs font-medium text-[#0A1020] hover:opacity-90"
                        >
                          <IndianRupee className="h-3 w-3" strokeWidth={1.5} />
                          <span>Collect</span>
                        </button>
                        {!hidePhone && (
                          <a
                            href={`https://wa.me/${d.phone.replace(/\D/g, '')}?text=${waText}`}
                            target="_blank"
                            rel="noreferrer"
                            title="Send due reminder"
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300"
                          >
                            <MessageCircle className="h-3 w-3" strokeWidth={1.5} />
                            <span>Remind</span>
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(collectTarget)}
        onClose={() => {
          setCollectTarget(null);
          setReceipt(null);
        }}
        title={receipt ? 'Payment receipt' : `Collect payment · ${collectTarget?.invoiceNumber || ''}`}
        maxWidth="sm"
      >
        {receipt ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-4 text-sm space-y-2">
              <div className="flex justify-between">
                <span className="text-[#8996AD]">Member</span>
                <span className="font-medium text-[#CDB4DB]">{receipt.memberName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8996AD]">Invoice</span>
                <span className="font-mono text-xs text-[#CDB4DB]">{receipt.invoiceNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8996AD]">Amount paid</span>
                <span className="font-semibold text-emerald-700 tabular-nums">
                  {formatCurrency(receipt.amount)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8996AD]">Method</span>
                <span className="text-[#CDB4DB]">{receipt.method}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8996AD]">Date</span>
                <span className="text-[#CDB4DB]">{formatDate(receipt.date)}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3.5 py-2 text-sm font-medium text-[#CDB4DB] hover:bg-[#151F35]"
              >
                <Printer className="h-4 w-4" strokeWidth={1.5} />
                <span>Print receipt</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCollectTarget(null);
                  setReceipt(null);
                }}
                className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020] hover:opacity-90"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCollect} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Amount (₹)</label>
              <input
                type="number"
                min="1"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Payment mode</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-2 text-sm"
              >
                <option value="UPI">UPI</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
                <option value="BANK_TRANSFER">Bank transfer</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Collected at reception"
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCollectTarget(null)}
                className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-4 py-2 text-sm font-medium text-[#CDB4DB]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020] hover:opacity-90 disabled:opacity-50"
              >
                {saving ? 'Recording...' : 'Record payment'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
