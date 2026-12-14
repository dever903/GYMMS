'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Trash2, RotateCcw } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, Skeleton } from '@/components/ui/Status';
import { apiFetch, ApiError } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useToast } from '@/components/ui/Toast';

interface RecycleItem {
  id: string;
  entityType: string;
  entityId: string;
  label: string;
  deletedBy?: string;
  deletedAt: string;
  expiresAt?: string;
  snapshot?: Record<string, unknown>;
}

export default function RecycleBinPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<RecycleItem[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [purgeTarget, setPurgeTarget] = useState<RecycleItem | null>(null);
  const [confirmText, setConfirmText] = useState('');
  const [processing, setProcessing] = useState(false);

  const loadBin = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: RecycleItem[] }>('/recycle-bin');
      setItems(res.items || []);
    } catch (err) {
      toast({
        title: 'Failed to load recycle bin',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadBin();
  }, [loadBin]);

  const handleRestore = async (id: string) => {
    setProcessing(true);
    try {
      await apiFetch(`/recycle-bin/${id}/restore`, { method: 'POST' });
      toast({ title: 'Record restored', variant: 'success' });
      loadBin();
    } catch (err) {
      toast({
        title: 'Restore failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleBulkRestore = async () => {
    if (selected.length === 0) return;
    setProcessing(true);
    try {
      await apiFetch('/recycle-bin/bulk-restore', {
        method: 'POST',
        body: JSON.stringify({ ids: selected }),
      });
      toast({ title: `Restored ${selected.length} records`, variant: 'success' });
      setSelected([]);
      loadBin();
    } catch (err) {
      toast({
        title: 'Bulk restore failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setProcessing(false);
    }
  };

  const handlePurge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!purgeTarget || confirmText !== 'DELETE') return;
    setProcessing(true);
    try {
      await apiFetch(`/recycle-bin/${purgeTarget.id}/purge`, {
        method: 'DELETE',
        body: JSON.stringify({ confirmText: 'DELETE' }),
      });
      toast({ title: 'Record permanently deleted', variant: 'success' });
      setPurgeTarget(null);
      setConfirmText('');
      loadBin();
    } catch (err) {
      toast({
        title: 'Purge failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <AppShell
      title="Recycle bin"
      subtitle="Restore soft-deleted members, spend entries, plans, and enquiries"
      actions={
        selected.length > 0 ? (
          <button
            type="button"
            onClick={handleBulkRestore}
            disabled={processing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#D1F568] px-3.5 py-1.5 text-xs font-semibold text-[#0A1020]"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Restore selected ({selected.length})</span>
          </button>
        ) : undefined
      }
    >
      <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-5 space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : items.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={Trash2}
              title="Recycle bin is empty"
              description="Soft-deleted items appear here before permanent removal."
            />
          </div>
        ) : (
          <div className="divide-y divide-[#CDB4DB]/[0.06]">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={selected.includes(item.id)}
                    onChange={() =>
                      setSelected((prev) =>
                        prev.includes(item.id)
                          ? prev.filter((x) => x !== item.id)
                          : [...prev, item.id]
                      )
                    }
                    className="mt-1 rounded text-[#ffc8dd]"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[#CDB4DB]">{item.label}</span>
                      <span className="rounded bg-[#151F35] px-2 py-0.5 text-xs text-[#8996AD]">
                        {item.entityType}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#8996AD]">
                      Deleted {formatDateTime(item.deletedAt)}
                      {item.deletedBy ? ` by ${item.deletedBy}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => handleRestore(item.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#ffc8dd] px-3 py-1.5 text-xs font-medium text-[#0A1020]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>Restore</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPurgeTarget(item);
                      setConfirmText('');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>Delete forever</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(purgeTarget)}
        onClose={() => setPurgeTarget(null)}
        title="Permanently delete record"
        maxWidth="sm"
      >
        <form onSubmit={handlePurge} className="space-y-4">
          <p className="text-sm text-[#8996AD]">
            Type <span className="font-mono font-semibold text-rose-400">DELETE</span> to permanently
            remove <strong className="text-[#CDB4DB]">{purgeTarget?.label}</strong>. This cannot be
            undone.
          </p>
          <input
            type="text"
            required
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="Type DELETE"
            className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 font-mono text-sm text-[#CDB4DB]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPurgeTarget(null)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={processing || confirmText !== 'DELETE'}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-[#CDB4DB] disabled:opacity-40"
            >
              {processing ? 'Deleting...' : 'Delete forever'}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
