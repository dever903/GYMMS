'use client';

import React, { useEffect, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { apiFetch, ApiError } from '@/lib/api';
import { DashboardSettings } from '@/types/dashboard';
import { useToast } from '@/components/ui/Toast';

interface AlertSettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: DashboardSettings;
  onSaved: (updated: DashboardSettings) => void;
}

const EXPIRY_PRESETS = [3, 7, 15, 30];
const EXPIRED_PRESETS = [7, 15, 30, 60];

export function AlertSettingsModal({
  open,
  onClose,
  settings,
  onSaved,
}: AlertSettingsModalProps) {
  const { toast } = useToast();
  const [form, setForm] = useState<DashboardSettings>(settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ settings: DashboardSettings }>('/dashboard/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      const updated = res.settings || form;
      onSaved(updated);
      toast({ title: 'Dashboard alert settings saved', variant: 'success' });
      onClose();
    } catch (err) {
      toast({
        title: 'Failed to save settings',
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
      title="Dashboard & alert settings"
      description="Configure expiry lookahead windows, inactivity thresholds, and reminder automation."
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="block text-sm font-medium text-slate-800">
            Expiring soon window (days)
          </label>
          <p className="text-xs text-[#8996AD]">
            Members whose plans expire within this many days appear in the Expiring Soon widget.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {EXPIRY_PRESETS.map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setForm((f) => ({ ...f, expiringSoonDays: days }))}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  form.expiringSoonDays === days
                    ? 'border-[#2563EB] bg-[#EFF6FF] text-[#ffc8dd]'
                    : 'border-[#CDB4DB]/[0.08] bg-[#1B2942] text-[#CDB4DB] hover:bg-[#151F35]'
                }`}
              >
                {days} days
              </button>
            ))}
            <input
              type="number"
              min={1}
              max={90}
              value={form.expiringSoonDays}
              onChange={(e) =>
                setForm((f) => ({ ...f, expiringSoonDays: Number(e.target.value) || 7 }))
              }
              className="w-20 rounded-lg border border-[#CDB4DB]/[0.08] px-2.5 py-1.5 text-xs tabular-nums"
              aria-label="Custom expiring soon days"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-800">
            Already expired lookback (days)
          </label>
          <p className="text-xs text-[#8996AD]">
            Show memberships that expired within the last X days for win-back follow-up.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {EXPIRED_PRESETS.map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setForm((f) => ({ ...f, expiredLookbackDays: days }))}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  form.expiredLookbackDays === days
                    ? 'border-[#2563EB] bg-[#EFF6FF] text-[#ffc8dd]'
                    : 'border-[#CDB4DB]/[0.08] bg-[#1B2942] text-[#CDB4DB] hover:bg-[#151F35]'
                }`}
              >
                {days} days
              </button>
            ))}
            <input
              type="number"
              min={1}
              max={180}
              value={form.expiredLookbackDays}
              onChange={(e) =>
                setForm((f) => ({ ...f, expiredLookbackDays: Number(e.target.value) || 15 }))
              }
              className="w-20 rounded-lg border border-[#CDB4DB]/[0.08] px-2.5 py-1.5 text-xs tabular-nums"
              aria-label="Custom expired lookback days"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-800">
            Inactive / absent threshold (days)
          </label>
          <input
            type="number"
            min={3}
            max={90}
            value={form.inactiveDays}
            onChange={(e) =>
              setForm((f) => ({ ...f, inactiveDays: Number(e.target.value) || 14 }))
            }
            className="mt-1.5 w-28 rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-1.5 text-sm tabular-nums"
          />
        </div>

        <div className="space-y-2.5 border-t border-[#CDB4DB]/[0.08] pt-4">
          <p className="text-sm font-medium text-slate-800">Alerts & reminder automation</p>
          <label className="flex items-center justify-between gap-3 text-sm text-[#CDB4DB] cursor-pointer">
            <span>Show low-stock & equipment maintenance alerts</span>
            <input
              type="checkbox"
              checked={form.showMaintenanceAlerts}
              onChange={(e) =>
                setForm((f) => ({ ...f, showMaintenanceAlerts: e.target.checked }))
              }
              className="rounded border-slate-300 text-[#ffc8dd]"
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm text-[#CDB4DB] cursor-pointer">
            <span>Auto WhatsApp reminder before expiry</span>
            <input
              type="checkbox"
              checked={form.autoWhatsappBeforeExpiry}
              onChange={(e) =>
                setForm((f) => ({ ...f, autoWhatsappBeforeExpiry: e.target.checked }))
              }
              className="rounded border-slate-300 text-[#ffc8dd]"
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm text-[#CDB4DB] cursor-pointer">
            <span>Auto WhatsApp reminder on expiry day</span>
            <input
              type="checkbox"
              checked={form.autoWhatsappOnExpiry}
              onChange={(e) =>
                setForm((f) => ({ ...f, autoWhatsappOnExpiry: e.target.checked }))
              }
              className="rounded border-slate-300 text-[#ffc8dd]"
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm text-[#CDB4DB] cursor-pointer">
            <span>Auto WhatsApp reminder for pending dues</span>
            <input
              type="checkbox"
              checked={form.autoWhatsappDues}
              onChange={(e) =>
                setForm((f) => ({ ...f, autoWhatsappDues: e.target.checked }))
              }
              className="rounded border-slate-300 text-[#ffc8dd]"
            />
          </label>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-4 py-2 text-sm font-medium text-[#CDB4DB] hover:bg-[#151F35]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020] hover:opacity-90 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save settings'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
