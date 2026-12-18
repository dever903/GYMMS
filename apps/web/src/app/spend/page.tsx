'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Wallet,
  Trash2,
  Pencil,
  Download,
  AlertTriangle,
  FolderPlus,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { hasModulePermission, useAuth } from '@/lib/auth-context';
import { DateRangeFilter, DateRangeValue, getInitialDateRange } from '@/components/ui/DateRangeFilter';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, Skeleton } from '@/components/ui/Status';
import { apiFetch, ApiError } from '@/lib/api';
import { downloadCsv, formatCurrency, formatDate } from '@/lib/format';
import { useToast } from '@/components/ui/Toast';

interface SpendCategory {
  id: string;
  name: string;
  color: string;
  monthlyBudget?: number | null;
  enabled: boolean;
  spentInPeriod?: number;
}

interface SpendItem {
  id: string;
  title: string;
  categoryId?: string;
  categoryName: string;
  amount: number;
  incurredAt: string;
  paymentMode?: string;
  notes?: string;
}

export default function SpendPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const canAddSpend = hasModulePermission(user, 'spend', 'add');
  const canEditSpend = hasModulePermission(user, 'spend', 'edit');
  const canDeleteSpend = hasModulePermission(user, 'spend', 'delete');
  const canExportSpend = hasModulePermission(user, 'spend', 'export');
  const [dateRange, setDateRange] = useState<DateRangeValue>(getInitialDateRange);
  const [categories, setCategories] = useState<SpendCategory[]>([]);
  const [items, setItems] = useState<SpendItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Spend modal
  const [spendOpen, setSpendOpen] = useState(false);
  const [editingSpend, setEditingSpend] = useState<SpendItem | null>(null);
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [amount, setAmount] = useState('');
  const [incurredAt, setIncurredAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [paymentMode, setPaymentMode] = useState('UPI');
  const [notes, setNotes] = useState('');

  // Category modal
  const [catOpen, setCatOpen] = useState(false);
  const [catName, setCatName] = useState('');
  const [catColor, setCatColor] = useState('#ffc8dd');
  const [catBudget, setCatBudget] = useState('');
  const [saving, setSaving] = useState(false);

  const loadSpend = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ from: dateRange.from, to: dateRange.to });
      const [catRes, spendRes] = await Promise.all([
        apiFetch<{ categories: SpendCategory[] }>(`/spend/categories?${params.toString()}`),
        apiFetch<{
          entries?: Array<SpendItem & { date?: string; vendor?: string | null }>;
          items?: SpendItem[];
          expenses?: SpendItem[];
        }>(`/spend?${params.toString()}`),
      ]);
      const rawList = spendRes.entries || spendRes.items || spendRes.expenses || [];
      setCategories(catRes.categories || []);
      setItems(
        rawList.map((e) => ({
          ...e,
          title: e.title || (e as { vendor?: string | null }).vendor || e.categoryName || 'Spend',
          incurredAt: e.incurredAt || (e as { date?: string }).date || new Date().toISOString(),
        }))
      );
    } catch (err) {
      toast({
        title: 'Failed to load spend data',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [dateRange.from, dateRange.to, toast]);

  useEffect(() => {
    loadSpend();
  }, [loadSpend]);

  const openCreateSpend = () => {
    setEditingSpend(null);
    setTitle('');
    setCategoryId(categories.find((c) => c.enabled)?.id || '');
    setAmount('');
    setIncurredAt(new Date().toISOString().slice(0, 10));
    setPaymentMode('UPI');
    setNotes('');
    setSpendOpen(true);
  };

  const openEditSpend = (s: SpendItem) => {
    setEditingSpend(s);
    setTitle(s.title);
    setCategoryId(s.categoryId || '');
    setAmount(String(s.amount));
    setIncurredAt(s.incurredAt.slice(0, 10));
    setPaymentMode(s.paymentMode || 'UPI');
    setNotes(s.notes || '');
    setSpendOpen(true);
  };

  const handleSaveSpend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const cat = categories.find((c) => c.id === categoryId);
      const payload = {
        title: title.trim() || undefined,
        vendor: title.trim() || undefined,
        categoryId: categoryId || undefined,
        category: cat?.name || 'Misc',
        amount: Number(amount),
        date: incurredAt,
        incurredAt,
        paymentMode,
        notes: notes.trim() || '',
      };
      if (editingSpend) {
        await apiFetch(`/spend/${editingSpend.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        toast({ title: 'Spend entry updated', variant: 'success' });
      } else {
        await apiFetch('/spend', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast({ title: 'Spend entry added', variant: 'success' });
      }
      setSpendOpen(false);
      loadSpend();
    } catch (err) {
      toast({
        title: 'Save failed',
        description: err instanceof Error ? err.message : String(err),
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSoftDelete = async (item: SpendItem) => {
    try {
      const res = await apiFetch<{ recycleBinId?: string }>(`/spend/${item.id}`, {
        method: 'DELETE',
      });
      toast({
        title: `Moved "${item.title}" to Recycle Bin`,
        variant: 'info',
        action: res.recycleBinId
          ? {
              label: 'Undo',
              onClick: async () => {
                await apiFetch(`/recycle-bin/${res.recycleBinId}/restore`, { method: 'POST' });
                loadSpend();
              },
            }
          : undefined,
      });
      loadSpend();
    } catch (err) {
      toast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : String(err),
        variant: 'error',
      });
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/spend/categories', {
        method: 'POST',
        body: JSON.stringify({
          name: catName.trim(),
          color: catColor,
          enabled: true,
        }),
      });
      toast({ title: 'Category created', variant: 'success' });
      setCatOpen(false);
      setCatName('');
      setCatBudget('');
      loadSpend();
    } catch (err) {
      toast({
        title: 'Failed to create category',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    if (items.length === 0) return;
    const header = 'Title,Category,Amount,Date,Payment Mode,Notes\n';
    const body = items
      .map(
        (i) =>
          `"${i.title}","${i.categoryName}",${i.amount},"${formatDate(i.incurredAt)}","${
            i.paymentMode || ''
          }","${i.notes || ''}"`
      )
      .join('\n');
    downloadCsv(header + body, `spend-${dateRange.from}-to-${dateRange.to}.csv`);
    toast({ title: 'Spend CSV exported', variant: 'success' });
  };

  const totalSpend = items.reduce((sum, i) => sum + Number(i.amount || 0), 0);

  return (
    <AppShell
      title="Spend & categories"
      subtitle="Operating expenses and custom spend categories"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <DateRangeFilter value={dateRange} onChange={setDateRange} showCompare={false} />
          {canAddSpend && (
            <>
              <button
                type="button"
                onClick={() => setCatOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-1.5 text-xs font-medium text-[#CDB4DB] hover:bg-[#151F35]"
              >
                <FolderPlus className="h-3.5 w-3.5 text-[#D1F568]" strokeWidth={1.5} />
                <span>New category</span>
              </button>
              <button
                type="button"
                onClick={openCreateSpend}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#ffc8dd] px-3.5 py-1.5 text-xs font-medium text-[#0A1020] hover:bg-[#ffc8dd]"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Add spend</span>
              </button>
            </>
          )}
        </div>
      }
    >
      <div className="space-y-6">
        {/* Category Budget Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((cat) => {
            const spent =
              items
                .filter((i) => i.categoryId === cat.id || i.categoryName === cat.name)
                .reduce((sum, i) => sum + Number(i.amount || 0), 0) ||
              Number(cat.spentInPeriod || 0);
            return (
              <div
                key={cat.id}
                className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-4 shadow-sm"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: cat.color || '#ffc8dd' }}
                  />
                  <span className="truncate text-sm font-medium text-[#CDB4DB]">{cat.name}</span>
                </div>
                <p className="mt-2 text-lg font-semibold text-[#CDB4DB] tabular-nums">
                  {formatCurrency(spent)}
                </p>
              </div>
            );
          })}
        </div>

        {/* Spend Ledger */}
        <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] shadow-sm overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#CDB4DB]/[0.08] px-5 py-4">
            <div>
              <h2 className="text-sm font-medium text-[#CDB4DB]">
                Spend entries ({items.length})
              </h2>
              <p className="text-xs text-[#8996AD] tabular-nums">
                Total in range: {formatCurrency(totalSpend)}
              </p>
            </div>
            {canExportSpend && (
              <button
                type="button"
                onClick={handleExport}
                disabled={items.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] px-3 py-1.5 text-xs font-medium text-[#CDB4DB] disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Export CSV</span>
              </button>
            )}
          </div>

          {loading ? (
            <div className="p-5 space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : items.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Wallet}
                title="No spend entries"
                description="Record facility, equipment, utility, or salary expenses for this period."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#CDB4DB]/[0.08] bg-[#151F35] text-xs text-[#8996AD]">
                  <tr>
                    <th className="px-4 py-3">Title</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Mode</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#CDB4DB]/[0.06]">
                  {items.map((item) => (
                    <tr key={item.id} className="hover:bg-[#CDB4DB]/[0.03]">
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#CDB4DB]">{item.title}</p>
                        {item.notes && <p className="text-xs text-[#8996AD]">{item.notes}</p>}
                      </td>
                      <td className="px-4 py-3 text-[#8996AD]">{item.categoryName}</td>
                      <td className="px-4 py-3 text-[#8996AD] tabular-nums">
                        {formatDate(item.incurredAt)}
                      </td>
                      <td className="px-4 py-3 text-[#8996AD]">{item.paymentMode || '—'}</td>
                      <td className="px-4 py-3 text-right font-medium text-rose-400 tabular-nums">
                        {formatCurrency(item.amount)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {canEditSpend && (
                            <button
                              type="button"
                              onClick={() => openEditSpend(item)}
                              className="rounded-lg p-1.5 text-[#8996AD] hover:text-[#CDB4DB]"
                              title="Edit spend"
                            >
                              <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                            </button>
                          )}
                          {canDeleteSpend && (
                            <button
                              type="button"
                              onClick={() => handleSoftDelete(item)}
                              className="rounded-lg p-1.5 text-[#8996AD] hover:text-rose-400"
                              title="Move to Recycle Bin"
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Spend Modal */}
      <Modal
        open={spendOpen}
        onClose={() => setSpendOpen(false)}
        title={editingSpend ? 'Edit spend entry' : 'Add spend entry'}
        maxWidth="sm"
      >
        <form onSubmit={handleSaveSpend} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#8996AD]">Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-[#8996AD]">Category</label>
                <button
                  type="button"
                  onClick={() => setCatOpen(true)}
                  className="text-[11px] font-medium text-[#ffc8dd] hover:underline"
                >
                  + Custom category
                </button>
              </div>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8996AD]">Amount (₹) *</label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8996AD]">Date</label>
              <input
                type="date"
                value={incurredAt}
                onChange={(e) => setIncurredAt(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8996AD]">Payment mode</label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
              >
                <option value="UPI">UPI</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
                <option value="BANK_TRANSFER">Bank transfer</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#8996AD]">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSpendOpen(false)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020]"
            >
              {saving ? 'Saving...' : 'Save spend'}
            </button>
          </div>
        </form>
      </Modal>

      {/* New Category Modal */}
      <Modal open={catOpen} onClose={() => setCatOpen(false)} title="Create spend category" maxWidth="sm">
        <form onSubmit={handleCreateCategory} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#8996AD]">Category name *</label>
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Supplements"
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#8996AD]">Color</label>
            <input
              type="color"
              value={catColor}
              onChange={(e) => setCatColor(e.target.value)}
              className="mt-1 h-9 w-24 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] p-1"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCatOpen(false)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020]"
            >
              {saving ? 'Creating...' : 'Create category'}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
