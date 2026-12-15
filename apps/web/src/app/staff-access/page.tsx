'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  KeyRound,
  Plus,
  Copy,
  RefreshCw,
  Shield,
  LogOut,
  Monitor,
  Wand2,
  Eye,
  EyeOff,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, Skeleton, StatusBadge } from '@/components/ui/Status';
import { apiFetch, ApiError } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useToast } from '@/components/ui/Toast';

const MODULES = [
  'dashboardMoney',
  'dashboardMembers',
  'members',
  'plans',
  'payments',
  'spend',
  'enquiries',
  'trainers',
  'staffAccess',
  'activityLog',
  'recycleBin',
  'settings',
] as const;

const ACTIONS = ['view', 'add', 'edit', 'delete', 'export', 'restore'] as const;

interface StaffPermissions {
  modules: Record<string, Record<string, boolean>>;
  hidePhone: boolean;
  hideFinancials: boolean;
  hideDues: boolean;
  ownMembersOnly: boolean;
  maxDiscountPct: number;
}

interface StaffUser {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  role: string;
  isActive: boolean;
  permissions?: StaffPermissions;
  lastLoginAt?: string;
  visiblePassword?: string | null;
}

interface StaffSession {
  id: string;
  device?: string;
  ip?: string;
  createdAt: string;
  expiresAt?: string;
}

function buildTemplatePermissions(role: string): StaffPermissions {
  const modules: Record<string, Record<string, boolean>> = {};
  for (const mod of MODULES) {
    modules[mod] = {
      view: role === 'BRANCH_MANAGER' || ['members', 'enquiries', 'trainers'].includes(mod),
      add: role === 'BRANCH_MANAGER' || ['members', 'enquiries', 'payments'].includes(mod),
      edit: role === 'BRANCH_MANAGER' || ['members', 'enquiries'].includes(mod),
      delete: role === 'BRANCH_MANAGER',
      export: role === 'BRANCH_MANAGER',
      restore: role === 'BRANCH_MANAGER',
    };
  }
  return {
    modules,
    hidePhone: role === 'TRAINER',
    hideFinancials: role === 'TRAINER',
    hideDues: role === 'TRAINER',
    ownMembersOnly: role === 'TRAINER',
    maxDiscountPct: role === 'BRANCH_MANAGER' ? 25 : role === 'RECEPTIONIST' ? 10 : 0,
  };
}

function toApiPermissions(p: StaffPermissions) {
  return {
    modules: p.modules,
    restrictions: {
      hidePhone: Boolean(p.hidePhone),
      hideFinancials: Boolean(p.hideFinancials),
      hideDues: Boolean(p.hideDues),
      ownMembersOnly: Boolean(p.ownMembersOnly),
      maxDiscountPct: Number(p.maxDiscountPct ?? 10),
    },
  };
}

function fromApiPermissions(
  raw: (StaffPermissions & { restrictions?: Partial<StaffPermissions> }) | undefined,
  role: string
): StaffPermissions {
  const fallback = buildTemplatePermissions(role);
  if (!raw) return fallback;
  const r = raw.restrictions;
  return {
    modules: raw.modules || fallback.modules,
    hidePhone: r?.hidePhone ?? raw.hidePhone ?? fallback.hidePhone,
    hideFinancials: r?.hideFinancials ?? raw.hideFinancials ?? fallback.hideFinancials,
    hideDues: r?.hideDues ?? raw.hideDues ?? fallback.hideDues,
    ownMembersOnly: r?.ownMembersOnly ?? raw.ownMembersOnly ?? fallback.ownMembersOnly,
    maxDiscountPct: r?.maxDiscountPct ?? raw.maxDiscountPct ?? fallback.maxDiscountPct,
  };
}

export default function StaffAccessPage() {
  const { toast } = useToast();
  const [staff, setStaff] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(true);

  // 8-digit Security Code
  const [securityCodeStatus, setSecurityCodeStatus] = useState<{
    generated: boolean;
    maskedCode?: string;
    revealedCode?: string;
    generatedAt?: string;
  }>({ generated: false });
  const [resetCodeOpen, setResetCodeOpen] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');

  // Create Staff Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('RECEPTIONIST');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  // Permission Matrix Modal
  const [permTarget, setPermTarget] = useState<StaffUser | null>(null);
  const [permForm, setPermForm] = useState<StaffPermissions>(() =>
    buildTemplatePermissions('RECEPTIONIST')
  );

  // Sessions Modal
  const [sessionsTarget, setSessionsTarget] = useState<StaffUser | null>(null);
  const [sessions, setSessions] = useState<StaffSession[]>([]);

  // Staff / Trainer Password Visibility & Change Modal
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, boolean>>({});
  const [passwordTarget, setPasswordTarget] = useState<StaffUser | null>(null);
  const [newStaffPassword, setNewStaffPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const handleChangeStaffPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTarget || newStaffPassword.length < 6) return;
    setSavingPassword(true);
    try {
      await apiFetch(`/staff/${passwordTarget.id}/password`, {
        method: 'PATCH',
        body: JSON.stringify({ password: newStaffPassword }),
      });
      toast({ title: `Password updated for ${passwordTarget.fullName}`, variant: 'success' });
      setPasswordTarget(null);
      setNewStaffPassword('');
      await loadData();
    } catch (err) {
      toast({
        title: 'Failed to update password',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [staffRes, codeRes] = await Promise.all([
        apiFetch<{ staff: StaffUser[] }>('/staff'),
        apiFetch<{
          generated?: boolean;
          isGenerated?: boolean;
          code?: string | null;
          revealedCode?: string | null;
          maskedCode?: string;
          generatedAt?: string;
        }>('/staff/security-code').catch(
          () =>
            ({
              generated: false,
            }) as {
              generated?: boolean;
              isGenerated?: boolean;
              code?: string | null;
              revealedCode?: string | null;
              maskedCode?: string;
              generatedAt?: string;
            }
        ),
      ]);
      setStaff(staffRes.staff || []);
      const isGen = Boolean(codeRes.generated ?? codeRes.isGenerated);
      setSecurityCodeStatus((prev) => ({
        ...prev,
        generated: isGen,
        revealedCode: codeRes.revealedCode || codeRes.code || prev.revealedCode,
        maskedCode: codeRes.maskedCode || codeRes.code || prev.maskedCode,
        generatedAt: codeRes.generatedAt || prev.generatedAt,
      }));
    } catch (err) {
      toast({
        title: 'Failed to load staff & access',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const generatePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$';
    let out = '';
    for (let i = 0; i < 12; i++) {
      out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setPassword(out);
  };

  const passwordStrength =
    password.length >= 10 && /[A-Z]/.test(password) && /\d/.test(password)
      ? 'Strong'
      : password.length >= 6
      ? 'Medium'
      : 'Weak';

  const handleGenerateSecurityCode = async () => {
    setSaving(true);
    try {
      const res = await apiFetch<{ code: string; generatedAt?: string }>(
        '/staff/security-code/generate',
        { method: 'POST' }
      );
      setSecurityCodeStatus({
        generated: true,
        revealedCode: res.code,
        maskedCode: res.code,
        generatedAt: res.generatedAt,
      });
      toast({
        title: '8-digit Gym Security Code generated',
        description: 'Copy and store this code safely for staff first-device login.',
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Failed to generate code',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetSecurityCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ code: string; generatedAt?: string }>(
        '/staff/security-code/reset',
        {
          method: 'POST',
          body: JSON.stringify({ adminPassword }),
        }
      );
      setSecurityCodeStatus({
        generated: true,
        revealedCode: res.code,
        maskedCode: res.code,
        generatedAt: res.generatedAt,
      });
      setResetCodeOpen(false);
      setAdminPassword('');
      toast({ title: 'Security code reset', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Reset failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/staff', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          role,
          password,
          permissions: toApiPermissions(buildTemplatePermissions(role)),
        }),
      });
      toast({ title: 'Staff account created', variant: 'success' });
      setCreateOpen(false);
      setFullName('');
      setEmail('');
      setPhone('');
      setPassword('');
      loadData();
    } catch (err) {
      toast({
        title: 'Failed to create staff',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const openPermissions = (u: StaffUser) => {
    setPermTarget(u);
    setPermForm(fromApiPermissions(u.permissions, u.role));
  };

  const handleSavePermissions = async () => {
    if (!permTarget) return;
    setSaving(true);
    try {
      await apiFetch(`/staff/${permTarget.id}`, {
        method: 'PUT',
        body: JSON.stringify({ permissions: toApiPermissions(permForm) }),
      });
      toast({ title: `Permissions updated for ${permTarget.fullName}`, variant: 'success' });
      setPermTarget(null);
      loadData();
    } catch (err) {
      toast({
        title: 'Update failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const openSessions = async (u: StaffUser) => {
    setSessionsTarget(u);
    try {
      const res = await apiFetch<{ sessions: StaffSession[] }>(`/staff/${u.id}/sessions`);
      setSessions(res.sessions || []);
    } catch {
      setSessions([]);
    }
  };

  const handleForceLogout = async (userId: string) => {
    try {
      await apiFetch(`/staff/${userId}/force-logout`, { method: 'POST' });
      toast({ title: 'All active sessions revoked', variant: 'success' });
      if (sessionsTarget) openSessions(sessionsTarget);
    } catch (err) {
      toast({
        title: 'Force logout failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  return (
    <AppShell
      title="Staff & access control"
      subtitle="Manage staff accounts, sidebar & module permissions, and active sessions"
      actions={
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#ffc8dd] px-3.5 py-1.5 text-xs font-medium text-[#0A1020] hover:bg-[#ffc8dd]"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>Add staff account</span>
        </button>
      }
    >
      <div className="space-y-6">
        {/* Staff List */}
        <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] shadow-sm overflow-hidden">
          <div className="border-b border-[#CDB4DB]/[0.08] px-5 py-4">
            <h2 className="text-sm font-medium text-[#CDB4DB]">
              Staff &amp; trainer accounts ({staff.length})
            </h2>
          </div>
          {loading ? (
            <div className="p-5 space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : staff.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Shield}
                title="No staff accounts"
                description="Create accounts for branch managers, receptionists, or trainers."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#CDB4DB]/[0.08] bg-[#151F35] text-xs text-[#8996AD]">
                  <tr>
                    <th className="px-4 py-3">Staff member</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Password</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Last login</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#CDB4DB]/[0.06]">
                  {staff.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#CDB4DB]">{u.fullName}</p>
                        <p className="text-xs text-[#8996AD]">{u.email}</p>
                      </td>
                      <td className="px-4 py-3 text-[#8996AD]">{u.role.replace('_', ' ')}</td>
                      <td className="px-4 py-3">
                        <div className="inline-flex items-center gap-1.5">
                          {u.visiblePassword ? (
                            <>
                              <code className="rounded bg-[#0A1020] px-2 py-0.5 text-xs text-[#CDB4DB]">
                                {revealedPasswords[u.id] ? u.visiblePassword : '••••••••'}
                              </code>
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedPasswords((prev) => ({ ...prev, [u.id]: !prev[u.id] }))
                                }
                                title={revealedPasswords[u.id] ? 'Hide password' : 'Show password'}
                                className="rounded p-1 text-[#8996AD] hover:text-[#CDB4DB]"
                              >
                                {revealedPasswords[u.id] ? (
                                  <EyeOff className="h-3.5 w-3.5" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(u.visiblePassword || '');
                                  toast({ title: 'Password copied', variant: 'success' });
                                }}
                                title="Copy password"
                                className="rounded p-1 text-[#8996AD] hover:text-[#CDB4DB]"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                            </>
                          ) : (
                            <span className="text-xs text-[#8996AD]">Not recorded</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={u.isActive ? 'ACTIVE' : 'INACTIVE'} />
                      </td>
                      <td className="px-4 py-3 text-xs text-[#8996AD] tabular-nums">
                        {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openPermissions(u)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#ffc8dd] px-2.5 py-1 text-xs font-medium text-[#0A1020]"
                          >
                            <Shield className="h-3 w-3" />
                            <span>Permissions</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPasswordTarget(u);
                              setNewStaffPassword('');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#151F35] px-2.5 py-1 text-xs font-medium text-[#CDB4DB]"
                          >
                            <KeyRound className="h-3 w-3" />
                            <span>Password</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openSessions(u)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#151F35] px-2.5 py-1 text-xs font-medium text-[#CDB4DB]"
                          >
                            <Monitor className="h-3 w-3" />
                            <span>Sessions</span>
                          </button>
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

      {/* Create Staff Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create staff account" maxWidth="md">
        <form onSubmit={handleCreateStaff} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#8996AD]">Full name *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8996AD]">Role *</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
              >
                <option value="BRANCH_MANAGER">Branch Manager</option>
                <option value="RECEPTIONIST">Receptionist</option>
                <option value="TRAINER">Trainer</option>
                <option value="ACCOUNTANT">Accountant</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8996AD]">Email *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8996AD]">Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-[#8996AD]">
                Password * ({passwordStrength})
              </label>
              <button
                type="button"
                onClick={generatePassword}
                className="inline-flex items-center gap-1 text-xs text-[#D1F568]"
              >
                <Wand2 className="h-3 w-3" />
                <span>Generate</span>
              </button>
            </div>
            <input
              type="text"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 font-mono text-sm text-[#CDB4DB]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020]"
            >
              {saving ? 'Creating...' : 'Create account'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Permission Matrix Modal */}
      <Modal
        open={Boolean(permTarget)}
        onClose={() => setPermTarget(null)}
        title={`Permission matrix · ${permTarget?.fullName || ''}`}
        maxWidth="xl"
      >
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-xl border border-[#CDB4DB]/[0.08]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#151F35] text-[#8996AD]">
                <tr>
                  <th className="px-3 py-2">Module</th>
                  {ACTIONS.map((a) => (
                    <th key={a} className="px-2 py-2 text-center capitalize">
                      {a}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#CDB4DB]/[0.06]">
                {MODULES.map((mod) => (
                  <tr key={mod}>
                    <td className="px-3 py-2 font-medium capitalize text-[#CDB4DB]">{mod}</td>
                    {ACTIONS.map((act) => (
                      <td key={act} className="px-2 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(permForm.modules?.[mod]?.[act])}
                          onChange={(e) =>
                            setPermForm((prev) => ({
                              ...prev,
                              modules: {
                                ...prev.modules,
                                [mod]: {
                                  ...(prev.modules?.[mod] || {}),
                                  [act]: e.target.checked,
                                },
                              },
                            }))
                          }
                          className="rounded text-[#ffc8dd]"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-3 text-xs">
            <label className="flex items-center justify-between cursor-pointer">
              <span>Hide member phone numbers</span>
              <input
                type="checkbox"
                checked={permForm.hidePhone}
                onChange={(e) => setPermForm((p) => ({ ...p, hidePhone: e.target.checked }))}
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Hide financial totals</span>
              <input
                type="checkbox"
                checked={permForm.hideFinancials}
                onChange={(e) => setPermForm((p) => ({ ...p, hideFinancials: e.target.checked }))}
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Hide pending dues</span>
              <input
                type="checkbox"
                checked={permForm.hideDues}
                onChange={(e) => setPermForm((p) => ({ ...p, hideDues: e.target.checked }))}
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Restrict to own assigned members</span>
              <input
                type="checkbox"
                checked={permForm.ownMembersOnly}
                onChange={(e) => setPermForm((p) => ({ ...p, ownMembersOnly: e.target.checked }))}
              />
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPermTarget(null)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSavePermissions}
              className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020]"
            >
              {saving ? 'Saving...' : 'Save permissions'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Sessions Modal */}
      <Modal
        open={Boolean(sessionsTarget)}
        onClose={() => setSessionsTarget(null)}
        title={`Active sessions · ${sessionsTarget?.fullName || ''}`}
        maxWidth="md"
      >
        <div className="space-y-4">
          {sessions.length === 0 ? (
            <p className="text-sm text-[#8996AD]">No active sessions.</p>
          ) : (
            <div className="divide-y divide-[#CDB4DB]/[0.06] rounded-xl border border-[#CDB4DB]/[0.08]">
              {sessions.map((s) => (
                <div key={s.id} className="p-3 text-xs flex justify-between">
                  <div>
                    <p className="font-medium text-[#CDB4DB]">{s.device || 'Web Browser'}</p>
                    <p className="text-[#8996AD]">IP: {s.ip || 'Unknown'}</p>
                  </div>
                  <span className="text-[#8996AD] tabular-nums">{formatDateTime(s.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
          <div className="flex justify-end gap-2">
            {sessionsTarget && (
              <button
                type="button"
                onClick={() => handleForceLogout(sessionsTarget.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-medium text-[#CDB4DB]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Force logout all devices</span>
              </button>
            )}
          </div>
        </div>
      </Modal>

      {/* Change Staff / Trainer Password Modal */}
      <Modal
        open={Boolean(passwordTarget)}
        onClose={() => setPasswordTarget(null)}
        title={`Change password: ${passwordTarget?.fullName ?? ''}`}
        maxWidth="sm"
      >
        <form onSubmit={handleChangeStaffPassword} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#8996AD]">
              New password (min 6 characters)
            </label>
            <input
              type="text"
              required
              minLength={6}
              value={newStaffPassword}
              onChange={(e) => setNewStaffPassword(e.target.value)}
              placeholder="Enter new password"
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPasswordTarget(null)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-1.5 text-xs text-[#8996AD]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingPassword}
              className="rounded-lg bg-[#ffc8dd] px-4 py-1.5 text-xs font-medium text-[#0A1020] disabled:opacity-50"
            >
              {savingPassword ? 'Saving...' : 'Update password'}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
