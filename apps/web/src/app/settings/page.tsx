'use client';

import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Building2, Bell, Database, Download, RotateCcw, FileText, Mail, Receipt } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { LOGO_ASPECT_OPTIONS, PhotoUploadCropper } from '@/components/site/PhotoUploadCropper';
import { DateRangeFilter, DateRangeValue, getInitialDateRange } from '@/components/ui/DateRangeFilter';
import { apiFetch, ApiError, getStoredTokens } from '@/lib/api';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/format';
import { useAuth } from '@/lib/auth-context';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Status';
import { useToast } from '@/components/ui/Toast';

interface AlertWindowConfig {
  enabled: boolean;
  days: number;
}

interface FullSettingsPayload {
  gymProfile: {
    name: string;
    gymCode?: string;
    brandTitle: string;
    logoUrl: string;
    phone: string;
    email: string;
    address: string;
    gstNumber: string;
  };
  alertWindows: {
    expiringSoon: AlertWindowConfig;
    recentlyExpired: AlertWindowConfig;
    pendingDue: AlertWindowConfig;
    enquiryFollowUp: AlertWindowConfig;
  };
  recycleBinRetentionDays: number;
  gstEnabled: boolean;
  dailyDigestEmailEnabled: boolean;
  ownerDigestEmail: string;
  dailyDigestTime: string;
  whatsappReminderTemplate: string;
}

const DEFAULT_PAYLOAD: FullSettingsPayload = {
  gymProfile: {
    name: 'IronPulse Fitness',
    brandTitle: 'GYM OS',
    logoUrl: '',
    phone: '',
    email: '',
    address: '',
    gstNumber: '',
  },
  alertWindows: {
    expiringSoon: { enabled: true, days: 7 },
    recentlyExpired: { enabled: true, days: 7 },
    pendingDue: { enabled: true, days: 7 },
    enquiryFollowUp: { enabled: true, days: 3 },
  },
  recycleBinRetentionDays: 10,
  gstEnabled: true,
  dailyDigestEmailEnabled: true,
  ownerDigestEmail: '',
  dailyDigestTime: '23:50',
  whatsappReminderTemplate:
    'Hello {memberName}, your {planName} membership at {gymName} expired {daysExpired} day(s) ago. Pending due: {pendingDue}. Please renew or complete your payment at the reception. Thank you!',
};

const DAY_PRESETS = [3, 5, 7, 15, 30];

export default function SettingsPage() {
  const { toast } = useToast();
  const { refreshUser } = useAuth();
  const queryClient = useQueryClient();

  const [form, setForm] = useState<FullSettingsPayload>(DEFAULT_PAYLOAD);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingDailyReport, setSendingDailyReport] = useState(false);

  // Backups & Data Safety (10-day FIFO)
  const [backups, setBackups] = useState<Array<{ filename: string; reason: string; sizeBytes: number; createdAt: string }>>([]);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<string | null>(null);
  const [restorePassword, setRestorePassword] = useState('');
  const [restoreConfirm, setRestoreConfirm] = useState('');
  const [restoring, setRestoring] = useState(false);

  // Universal PDF Report
  const [reportRange, setReportRange] = useState<DateRangeValue>(getInitialDateRange);
  const [exportingPdf, setExportingPdf] = useState(false);

  const loadBackups = async () => {
    try {
      const res = await apiFetch<{
        backups: Array<{ filename: string; reason: string; sizeBytes: number; createdAt: string }>;
        lastBackupAt: string | null;
      }>('/settings/backups');
      setBackups(res.backups || []);
      setLastBackupAt(res.lastBackupAt ?? null);
    } catch {
      // Ignore if non-owner
    }
  };

  useEffect(() => {
    apiFetch<{
      settings?: { expiringSoonDays?: number; expiredLookbackDays?: number };
      extendedSettings?: Partial<FullSettingsPayload>;
      gymProfile?: Partial<FullSettingsPayload['gymProfile']>;
    } & Partial<FullSettingsPayload>>('/settings/dashboard')
      .then((res) => {
        const ext = res.extendedSettings || (res as Partial<FullSettingsPayload>);
        const gp = res.gymProfile || ext.gymProfile;
        const base = res.settings;
        setForm({
          gymProfile: {
            name: gp?.name || DEFAULT_PAYLOAD.gymProfile.name,
            gymCode: gp?.gymCode || '482910',
            brandTitle: gp?.brandTitle || 'GYM OS',
            logoUrl: gp?.logoUrl || '',
            phone: gp?.phone || '',
            email: gp?.email || '',
            address: gp?.address || '',
            gstNumber: gp?.gstNumber || '',
          },
          alertWindows: {
            expiringSoon: ext.alertWindows?.expiringSoon || {
              enabled: true,
              days: base?.expiringSoonDays ?? 7,
            },
            recentlyExpired: ext.alertWindows?.recentlyExpired || {
              enabled: true,
              days: base?.expiredLookbackDays ?? 7,
            },
            pendingDue: ext.alertWindows?.pendingDue || { enabled: true, days: 7 },
            enquiryFollowUp: ext.alertWindows?.enquiryFollowUp || { enabled: true, days: 3 },
          },
          recycleBinRetentionDays: ext.recycleBinRetentionDays ?? 10,
          gstEnabled: (ext as { gstEnabled?: boolean }).gstEnabled !== false,
          dailyDigestEmailEnabled: (ext as { dailyDigestEmailEnabled?: boolean }).dailyDigestEmailEnabled !== false,
          ownerDigestEmail: (ext as { ownerDigestEmail?: string | null }).ownerDigestEmail || '',
          dailyDigestTime: (ext as { dailyDigestTime?: string }).dailyDigestTime || '23:50',
          whatsappReminderTemplate:
            (ext as { whatsappReminderTemplate?: string }).whatsappReminderTemplate ||
            DEFAULT_PAYLOAD.whatsappReminderTemplate,
        });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    loadBackups();
  }, []);

  const handleCreateBackup = async () => {
    setCreatingBackup(true);
    try {
      await apiFetch('/settings/backups', { method: 'POST' });
      toast({ title: 'Backup snapshot created', variant: 'success' });
      loadBackups();
    } catch (err) {
      toast({
        title: 'Backup failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleDownloadBackup = async (filename: string) => {
    try {
      const { accessToken } = getStoredTokens();
      const res = await fetch(`/api/settings/backups/${encodeURIComponent(filename)}/download`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast({ title: 'Failed to download backup', variant: 'error' });
    }
  };

  const handleExportAll = async () => {
    try {
      const res = await apiFetch<Record<string, unknown>>('/settings/export-all');
      const blob = new Blob([JSON.stringify(res, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gym-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: 'All data exported (JSON)', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Export failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  const handleRestoreConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restoreTarget) return;
    setRestoring(true);
    try {
      const res = await apiFetch<{ preRestoreBackup: string; restoredFrom: string }>(
        '/settings/backups/restore',
        {
          method: 'POST',
          body: JSON.stringify({
            filename: restoreTarget,
            adminPassword: restorePassword,
            confirmText: restoreConfirm,
          }),
        }
      );
      toast({
        title: 'Restore verified',
        description: `Pre-restore backup saved: ${res.preRestoreBackup}`,
        variant: 'success',
      });
      setRestoreTarget(null);
      setRestorePassword('');
      setRestoreConfirm('');
      loadBackups();
    } catch (err) {
      toast({
        title: 'Restore failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setRestoring(false);
    }
  };

  const handleDownloadUniversalPdf = async () => {
    setExportingPdf(true);
    try {
      const qs = `preset=${encodeURIComponent(reportRange.preset)}&from=${encodeURIComponent(
        reportRange.from
      )}&to=${encodeURIComponent(reportRange.to)}`;
      const report = await apiFetch<{
        range: { from: string; to: string };
        gymProfile?: { name?: string; gymCode?: string; phone?: string; address?: string };
        summary: {
          newMembersCount: number;
          totalCollected: number;
          totalSpend: number;
          netProfit: number;
          totalPendingDue: number;
        };
        newMembers: Array<{ memberCode: string; fullName: string; phone: string; status: string; joinedAt: string }>;
        payments: Array<{ memberName: string; memberCode: string; phone: string; amount: number; method: string; paidAt: string }>;
        spends: Array<{ categoryName: string; amount: number; paymentMode: string; vendor?: string; notes?: string; date: string }>;
        pendingDues: Array<{ invoiceNumber: string; memberName: string; phone: string; dueAmount: number; dueDate: string }>;
      }>(`/settings/universal-report?${qs}`);

      const win = window.open('', '_blank', 'width=960,height=800');
      if (!win) {
        toast({ title: 'Allow popups to download PDF report', variant: 'error' });
        return;
      }

      const escapeHtml = (value: unknown): string =>
        String(value ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');

      const memberRows = report.newMembers
        .map(
          (m) =>
            `<tr><td>${escapeHtml(m.memberCode)}</td><td>${escapeHtml(m.fullName)}</td><td>${escapeHtml(m.phone)}</td><td>${escapeHtml(m.status)}</td><td>${escapeHtml(formatDate(m.joinedAt))}</td></tr>`
        )
        .join('') || '<tr><td colspan="5">No new members in this period</td></tr>';

      const paymentRows = report.payments
        .map(
          (p) =>
            `<tr><td>${escapeHtml(p.memberName)} (${escapeHtml(p.memberCode)})</td><td>${escapeHtml(p.phone)}</td><td>${escapeHtml(formatCurrency(p.amount))}</td><td>${escapeHtml(p.method)}</td><td>${escapeHtml(formatDateTime(p.paidAt))}</td></tr>`
        )
        .join('') || '<tr><td colspan="5">No payments recorded in this period</td></tr>';

      const spendRows = report.spends
        .map(
          (s) =>
            `<tr><td>${escapeHtml(s.categoryName)}</td><td>${escapeHtml(s.vendor || s.notes || '-')}</td><td>${escapeHtml(formatCurrency(s.amount))}</td><td>${escapeHtml(s.paymentMode)}</td><td>${escapeHtml(formatDate(s.date))}</td></tr>`
        )
        .join('') || '<tr><td colspan="5">No spend recorded in this period</td></tr>';

      const dueRows = report.pendingDues
        .map(
          (d) =>
            `<tr><td>${escapeHtml(d.invoiceNumber)}</td><td>${escapeHtml(d.memberName)}</td><td>${escapeHtml(d.phone)}</td><td>${escapeHtml(formatCurrency(d.dueAmount))}</td><td>${escapeHtml(formatDate(d.dueDate))}</td></tr>`
        )
        .join('') || '<tr><td colspan="5">No pending dues</td></tr>';

      const safeGymName = escapeHtml(report.gymProfile?.name || 'GYM OS');
      const safeGymCode = report.gymProfile?.gymCode
        ? `(ID: ${escapeHtml(report.gymProfile.gymCode)})`
        : '';

      win.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>Universal Gym Report - ${safeGymName}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #111827; padding: 24px; font-size: 12px; }
    h1 { margin: 0 0 4px; font-size: 20px; }
    h2 { margin: 22px 0 8px; font-size: 14px; border-bottom: 1px solid #d1d5db; padding-bottom: 4px; }
    .meta { color: #4b5563; margin-bottom: 16px; }
    .grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-bottom: 16px; }
    .card { border: 1px solid #d1d5db; border-radius: 6px; padding: 8px; }
    .card .lbl { font-size: 10px; color: #6b7280; }
    .card .val { font-size: 14px; font-weight: bold; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
    th, td { border: 1px solid #e5e7eb; padding: 6px 8px; text-align: left; }
    th { background: #f3f4f6; font-size: 11px; }
    @media print { button { display: none; } }
  </style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:center;">
    <div>
      <h1>${safeGymName} ${safeGymCode}</h1>
      <div class="meta">Period: ${escapeHtml(formatDate(report.range.from))} to ${escapeHtml(formatDate(report.range.to))} · Generated ${escapeHtml(formatDateTime(new Date()))}</div>
    </div>
    <button onclick="window.print()" style="padding:8px 14px;background:#111827;color:#fff;border:none;border-radius:6px;cursor:pointer;">Save / Print PDF</button>
  </div>
  <div class="grid">
    <div class="card"><div class="lbl">New Members</div><div class="val">${escapeHtml(report.summary.newMembersCount)}</div></div>
    <div class="card"><div class="lbl">Total Collected</div><div class="val">${escapeHtml(formatCurrency(report.summary.totalCollected))}</div></div>
    <div class="card"><div class="lbl">Total Spend</div><div class="val">${escapeHtml(formatCurrency(report.summary.totalSpend))}</div></div>
    <div class="card"><div class="lbl">Net Profit</div><div class="val">${escapeHtml(formatCurrency(report.summary.netProfit))}</div></div>
    <div class="card"><div class="lbl">Pending Dues</div><div class="val">${escapeHtml(formatCurrency(report.summary.totalPendingDue))}</div></div>
  </div>
  <h2>New Members (${report.newMembers.length})</h2>
  <table><thead><tr><th>Code</th><th>Name</th><th>Phone</th><th>Status</th><th>Joined</th></tr></thead><tbody>${memberRows}</tbody></table>
  <h2>Payments Received (${report.payments.length})</h2>
  <table><thead><tr><th>Member</th><th>Phone</th><th>Amount</th><th>Mode</th><th>Date & Time</th></tr></thead><tbody>${paymentRows}</tbody></table>
  <h2>Spend / Expenses (${report.spends.length})</h2>
  <table><thead><tr><th>Category</th><th>Details</th><th>Amount</th><th>Mode</th><th>Date</th></tr></thead><tbody>${spendRows}</tbody></table>
  <h2>Pending Dues (${report.pendingDues.length})</h2>
  <table><thead><tr><th>Invoice</th><th>Member</th><th>Phone</th><th>Due Amount</th><th>Due Date</th></tr></thead><tbody>${dueRows}</tbody></table>
  <script>setTimeout(() => window.print(), 300);</script>
</body>
</html>`);
      win.document.close();
    } catch (err) {
      toast({
        title: 'Failed to generate PDF report',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanName = form.gymProfile.name.trim();
      const safeWindows = {
        expiringSoon: {
          enabled: form.alertWindows.expiringSoon.enabled,
          days: Math.max(1, Math.min(90, Number(form.alertWindows.expiringSoon.days) || 7)),
        },
        recentlyExpired: {
          enabled: form.alertWindows.recentlyExpired.enabled,
          days: Math.max(1, Math.min(180, Number(form.alertWindows.recentlyExpired.days) || 7)),
        },
        pendingDue: {
          enabled: form.alertWindows.pendingDue.enabled,
          days: Math.max(1, Math.min(90, Number(form.alertWindows.pendingDue.days) || 7)),
        },
        enquiryFollowUp: {
          enabled: form.alertWindows.enquiryFollowUp.enabled,
          days: Math.max(1, Math.min(90, Number(form.alertWindows.enquiryFollowUp.days) || 3)),
        },
      };
      const saved = await apiFetch<{
        gymProfile?: Partial<FullSettingsPayload['gymProfile']>;
      }>('/settings/dashboard', {
        method: 'PUT',
        body: JSON.stringify({
          gymProfile: {
            ...(cleanName.length >= 2 ? { name: cleanName } : {}),
            logoUrl: form.gymProfile.logoUrl.trim() || null,
            phone: form.gymProfile.phone.trim() || null,
            email: form.gymProfile.email.trim() || '',
            address: form.gymProfile.address.trim() || null,
            gstNumber: form.gymProfile.gstNumber.trim() || null,
          },
          alertWindows: safeWindows,
          expiringSoonDays: safeWindows.expiringSoon.days,
          expiredLookbackDays: safeWindows.recentlyExpired.days,
          recycleBinRetentionDays: Math.max(1, Math.min(365, Number(form.recycleBinRetentionDays) || 10)),
          gstEnabled: form.gstEnabled,
          dailyDigestEmailEnabled: form.dailyDigestEmailEnabled,
          ownerDigestEmail: form.ownerDigestEmail.trim() || null,
          dailyDigestTime: form.dailyDigestTime || '23:50',
          whatsappReminderTemplate: form.whatsappReminderTemplate.trim() || undefined,
        }),
      });
      if (saved?.gymProfile) {
        queryClient.setQueryData(['gym-branding'], { gymProfile: saved.gymProfile });
        if (typeof window !== 'undefined') {
          localStorage.removeItem('gymos_branding_cache');
          sessionStorage.setItem('gymos_branding_cache', JSON.stringify({ gymProfile: saved.gymProfile }));
        }
      }
      await refreshUser();
      queryClient.invalidateQueries({ queryKey: ['dashboard-money'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-members'] });
      toast({ title: 'Gym settings saved', variant: 'success' });
    } catch (err) {
      const detailText =
        err instanceof ApiError && Array.isArray(err.details)
          ? (err.details as Array<{ path?: string; message?: string }>)
              .map((d) => `${d.path || 'field'}: ${d.message || 'invalid'}`)
              .join(', ')
          : err instanceof Error
            ? err.message
            : String(err);
      toast({
        title: 'Save failed',
        description: detailText,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const renderWindowControl = (
    key: keyof FullSettingsPayload['alertWindows'],
    title: string,
    description: string
  ) => {
    const win = form.alertWindows[key];
    return (
      <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[#CDB4DB]">{title}</p>
            <p className="text-xs text-[#8996AD]">{description}</p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[#CDB4DB] cursor-pointer">
            <input
              type="checkbox"
              checked={win.enabled}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  alertWindows: {
                    ...f.alertWindows,
                    [key]: { ...win, enabled: e.target.checked },
                  },
                }))
              }
              className="rounded text-[#ffc8dd]"
            />
            <span>Enabled</span>
          </label>
        </div>

        {win.enabled && (
          <div className="flex flex-wrap items-center gap-2">
            {DAY_PRESETS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    alertWindows: {
                      ...f.alertWindows,
                      [key]: { ...win, days: d },
                    },
                  }))
                }
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                  win.days === d
                    ? 'border-[#D1F568]/50 bg-[#D1F568]/15 text-[#D1F568]'
                    : 'border-[#CDB4DB]/[0.08] bg-[#1B2942] text-[#8996AD]'
                }`}
              >
                {d} days
              </button>
            ))}
            <input
              type="number"
              min={1}
              max={180}
              value={win.days}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  alertWindows: {
                    ...f.alertWindows,
                    [key]: { ...win, days: Number(e.target.value) || 7 },
                  },
                }))
              }
              className="w-20 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-2.5 py-1 text-xs text-[#CDB4DB] tabular-nums"
              aria-label={`${title} custom days`}
            />
          </div>
        )}
      </div>
    );
  };

  return (
    <AppShell
      title="Settings"
      subtitle="Gym profile, configurable alert windows, recycle bin retention, and security"
    >
      {loading ? (
        <div className="max-w-4xl space-y-4">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : (
        <form onSubmit={handleSave} className="max-w-4xl space-y-6">
          {/* 1. Gym Profile */}
          <section className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#CDB4DB]">
                <Building2 className="h-4 w-4 text-[#ffc8dd]" strokeWidth={1.5} />
                <h2>Gym profile</h2>
              </div>
              {form.gymProfile.gymCode && (
                <div className="inline-flex items-center gap-2 rounded-xl border border-[#D1F568]/30 bg-[#D1F568]/10 px-3 py-1.5 text-xs">
                  <span className="text-[#8996AD]">Permanent 6-Digit Gym ID:</span>
                  <span className="font-mono font-bold tracking-widest text-[#D1F568]">
                    {form.gymProfile.gymCode}
                  </span>
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-4">
                <PhotoUploadCropper
                  label="Gym Logo"
                  value={form.gymProfile.logoUrl || ''}
                  aspectRatio={1}
                  aspectLabel="1:1"
                  aspectOptions={LOGO_ASPECT_OPTIONS}
                  preserveTransparency
                  uploadPurpose="gym_logo"
                  onChange={(nextUrl) =>
                    setForm((f) => ({
                      ...f,
                      gymProfile: { ...f.gymProfile, logoUrl: nextUrl },
                    }))
                  }
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#8996AD]">Gym name *</label>
                <input
                  type="text"
                  required
                  value={form.gymProfile.name}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      gymProfile: { ...f.gymProfile, name: e.target.value },
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#8996AD]">GST number</label>
                <input
                  type="text"
                  value={form.gymProfile.gstNumber}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      gymProfile: { ...f.gymProfile, gstNumber: e.target.value },
                    }))
                  }
                  placeholder="29ABCDE1234F1Z5"
                  className="mt-1 w-full rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 font-mono text-sm text-[#CDB4DB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#8996AD]">Phone</label>
                <input
                  type="tel"
                  value={form.gymProfile.phone}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      gymProfile: { ...f.gymProfile, phone: e.target.value },
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#8996AD]">Email</label>
                <input
                  type="email"
                  value={form.gymProfile.email}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      gymProfile: { ...f.gymProfile, email: e.target.value },
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#8996AD]">Address</label>
                <input
                  type="text"
                  value={form.gymProfile.address}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      gymProfile: { ...f.gymProfile, address: e.target.value },
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
                />
              </div>
            </div>
          </section>

          {/* 2. Alert Windows */}
          <section className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#CDB4DB]">
              <Bell className="h-4 w-4 text-[#D1F568]" strokeWidth={1.5} />
              <h2>Configurable alert windows</h2>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {renderWindowControl(
                'expiringSoon',
                'Expiring soon',
                'Show active memberships expiring within X days.'
              )}
              {renderWindowControl(
                'recentlyExpired',
                'Already expired (X+ days)',
                'Flag members whose plans expired at least X days ago.'
              )}
              {renderWindowControl(
                'pendingDue',
                'Pending due alerts',
                'Highlight unpaid balances overdue by X days.'
              )}
              {renderWindowControl(
                'enquiryFollowUp',
                'Enquiry follow-up',
                'Remind staff about open leads after X days.'
              )}
            </div>
          </section>

          {/* 3. Billing GST & Daily Email Report Preferences */}
          <section className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-6 space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-4 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#CDB4DB]">
                    <Receipt className="h-4 w-4 text-[#ffc8dd]" />
                    <span>GST Billing</span>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-[#CDB4DB] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.gstEnabled}
                      onChange={(e) => setForm((f) => ({ ...f, gstEnabled: e.target.checked }))}
                      className="rounded text-[#ffc8dd]"
                    />
                    <span>{form.gstEnabled ? 'Enabled' : 'Disabled'}</span>
                  </label>
                </div>
                <p className="text-xs text-[#8996AD]">
                  When enabled, GST (%) appears in Accept Payment, New Invoice, and Invoices table.
                </p>
              </div>

              <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#CDB4DB]">
                    <Mail className="h-4 w-4 text-[#D1F568]" />
                    <span>Daily Report Email</span>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-[#CDB4DB] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.dailyDigestEmailEnabled}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, dailyDigestEmailEnabled: e.target.checked }))
                      }
                      className="rounded text-[#ffc8dd]"
                    />
                    <span>Enabled</span>
                  </label>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="email"
                    value={form.ownerDigestEmail}
                    onChange={(e) => setForm((f) => ({ ...f, ownerDigestEmail: e.target.value }))}
                    placeholder="owner@gmail.com"
                    className="sm:col-span-2 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-1.5 text-xs text-[#CDB4DB]"
                  />
                  <input
                    type="time"
                    value={form.dailyDigestTime}
                    onChange={(e) => setForm((f) => ({ ...f, dailyDigestTime: e.target.value }))}
                    aria-label="Daily report time"
                    className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-1.5 text-xs text-[#CDB4DB] tabular-nums"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-[#8996AD]">
                    Scheduled daily report time stays unchanged; click to send today&apos;s report right now.
                  </span>
                  <button
                    type="button"
                    disabled={sendingDailyReport}
                    onClick={async () => {
                      setSendingDailyReport(true);
                      try {
                        const res = await apiFetch<{
                          sent: boolean;
                          recipient: string;
                          error?: string;
                          message?: string;
                          summary: {
                            todayRevenue: number;
                            pendingDueTotal: number;
                            expiredMembersCount: number;
                            newMembersCount: number;
                          };
                        }>('/dashboard/daily-report/send', {
                          method: 'POST',
                          body: JSON.stringify({
                            recipientEmail: form.ownerDigestEmail.trim() || undefined,
                          }),
                        });
                        if (res.sent) {
                          toast({
                            title: `Daily report sent to ${res.recipient}`,
                            description: `Today's Rev: Rs ${res.summary.todayRevenue} · Pending Due: Rs ${res.summary.pendingDueTotal} · Expired: ${res.summary.expiredMembersCount} · New: ${res.summary.newMembersCount}`,
                            variant: 'success',
                          });
                        } else {
                          toast({
                            title: 'Report generated, but email delivery failed',
                            description:
                              res.error ||
                              res.message ||
                              'Check Brevo sender/key in Super Admin Mail Center.',
                            variant: 'error',
                          });
                        }
                      } catch (err) {
                        toast({
                          title: 'Failed to send daily report',
                          description:
                            err instanceof ApiError
                              ? err.message
                              : err instanceof Error
                                ? err.message
                                : 'Could not reach email service. Please try again.',
                          variant: 'error',
                        });
                      } finally {
                        setSendingDailyReport(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#D1F568] px-3 py-1.5 text-xs font-semibold text-[#0A1020] disabled:opacity-50"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>{sendingDailyReport ? 'Sending...' : 'Send Daily Report Now'}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-4 space-y-2">
              <label className="block text-sm font-semibold text-[#CDB4DB]">
                Default WhatsApp Fee Reminder Message
              </label>
              <p className="text-xs text-[#8996AD]">
                Placeholders: <code className="text-[#ffc8dd]">{'{memberName}'}</code>,{' '}
                <code className="text-[#ffc8dd]">{'{daysExpired}'}</code>,{' '}
                <code className="text-[#ffc8dd]">{'{planName}'}</code>,{' '}
                <code className="text-[#ffc8dd]">{'{pendingDue}'}</code>,{' '}
                <code className="text-[#ffc8dd]">{'{gymName}'}</code>
              </p>
              <textarea
                rows={3}
                value={form.whatsappReminderTemplate}
                onChange={(e) =>
                  setForm((f) => ({ ...f, whatsappReminderTemplate: e.target.value }))
                }
                className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-xs text-[#CDB4DB]"
              />
            </div>
          </section>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#ffc8dd] px-6 py-2.5 text-sm font-medium text-[#0A1020] hover:opacity-90 disabled:opacity-50"
            >
              {saving ? 'Saving settings...' : 'Save all settings'}
            </button>
          </div>
        </form>
      )}

      {/* 4. Universal Gym Report (PDF by Date / Range) */}
      {!loading && (
        <section className="mt-6 rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#CDB4DB]">
                <FileText className="h-4 w-4 text-[#ffc8dd]" strokeWidth={1.5} />
                <h2>Universal gym report (PDF)</h2>
              </div>
              <p className="mt-1 text-xs text-[#8996AD]">
                Download a complete PDF for any date or period: New Members, Payments Received, Spend, and Pending Dues in one file.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <DateRangeFilter value={reportRange} onChange={setReportRange} showCompare={false} />
              <button
                type="button"
                disabled={exportingPdf}
                onClick={handleDownloadUniversalPdf}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#ffc8dd] px-4 py-2 text-xs font-semibold text-[#0A1020] hover:opacity-90 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{exportingPdf ? 'Generating...' : 'Download PDF report'}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 5. Backups & Data Safety (10-Day FIFO) */}
      {!loading && (
        <section className="mt-6 rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#CDB4DB]">
                <Database className="h-4 w-4 text-[#D1F568]" strokeWidth={1.5} />
                <h2>Backups &amp; data safety (10-day FIFO loop)</h2>
              </div>
              <p className="mt-1 text-xs text-[#8996AD]">
                Daily read-only backups keep the latest 10 days automatically. Last backup:{' '}
                <span className="text-[#CDB4DB] font-medium">
                  {lastBackupAt ? formatDateTime(lastBackupAt) : 'Not created yet'}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportAll}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] px-3.5 py-2 text-xs font-medium text-[#CDB4DB] hover:bg-[#0A1020]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export all data (JSON)</span>
              </button>
              <button
                type="button"
                disabled={creatingBackup}
                onClick={handleCreateBackup}
                className={`key-press inline-flex items-center gap-1.5 rounded-xl bg-[#D1F568] px-3.5 py-2 text-xs font-semibold text-[#0A1020] disabled:opacity-50 ${
                  creatingBackup ? 'scan-line' : ''
                }`}
              >
                <Database className="h-3.5 w-3.5" />
                <span>{creatingBackup ? 'Creating...' : 'Create backup now'}</span>
              </button>
            </div>
          </div>

          {backups.length === 0 ? (
            <p className="text-xs text-[#8996AD]">No backup files in /backups yet.</p>
          ) : (
            <div className="divide-y divide-[#CDB4DB]/[0.06] rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35]">
              {backups.slice(0, 12).map((b) => (
                <div key={b.filename} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                  <div>
                    <p className="font-mono text-[#CDB4DB]">{b.filename}</p>
                    <p className="text-[#8996AD]">
                      {b.reason} · {(b.sizeBytes / 1024).toFixed(1)} KB · {formatDateTime(b.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadBackup(b.filename)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-2.5 py-1 text-[#CDB4DB] hover:bg-[#0A1020]"
                    >
                      <Download className="h-3 w-3" />
                      <span>Download</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRestoreTarget(b.filename)}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-amber-300 hover:bg-amber-500/20"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Restore</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Restore Confirmation Modal */}
      <Modal
        open={Boolean(restoreTarget)}
        onClose={() => setRestoreTarget(null)}
        title="Confirm manual restore"
        maxWidth="sm"
      >
        <form onSubmit={handleRestoreConfirm} className="space-y-4">
          <p className="text-xs text-[#8996AD]">
            Restoring from <span className="font-mono text-[#CDB4DB]">{restoreTarget}</span> creates a
            pre-restore backup first. Enter your admin password and type{' '}
            <span className="font-semibold text-[#D1F568]">RESTORE</span> to confirm.
          </p>
          <div>
            <label className="block text-xs font-medium text-[#8996AD] mb-1">Admin password *</label>
            <input
              type="password"
              required
              value={restorePassword}
              onChange={(e) => setRestorePassword(e.target.value)}
              className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#8996AD] mb-1">
              Type RESTORE to confirm *
            </label>
            <input
              type="text"
              required
              value={restoreConfirm}
              onChange={(e) => setRestoreConfirm(e.target.value)}
              placeholder="RESTORE"
              className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRestoreTarget(null)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] px-4 py-2 text-xs text-[#CDB4DB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={restoring || restoreConfirm.trim().toUpperCase() !== 'RESTORE'}
              className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-[#0A1020] disabled:opacity-50"
            >
              {restoring ? 'Verifying...' : 'Confirm restore'}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
