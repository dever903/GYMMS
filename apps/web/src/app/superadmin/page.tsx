'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  Building2,
  Users,
  Search,
  Sliders,
  HardDrive,
  Database,
  Mail,
  History,
  Settings,
  LogOut,
  Eye,
  EyeOff,
  KeyRound,
  Download,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  ArrowLeft,
  Trash2,
  Save,
  Lock,
  Unlock,
  Fingerprint,
  Menu,
  X,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { DateRangeFilter, DateRangeValue, getInitialDateRange } from '@/components/ui/DateRangeFilter';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/Status';
import { useToast } from '@/components/ui/Toast';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/format';
import { useMotionPrefs, useScrollProgress } from '@/lib/motion-prefs';

const SA_TOKEN_KEY = 'gymos_superadmin_token';

type TabKey =
  | 'overview'
  | 'gyms'
  | 'owners'
  | 'search'
  | 'features'
  | 'storage'
  | 'problems'
  | 'passwords'
  | 'locks'
  | 'backups'
  | 'mail'
  | 'biometric'
  | 'audit'
  | 'settings';

const NAV: Array<{ key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'overview', label: 'Overview', icon: ShieldCheck },
  { key: 'gyms', label: 'Gyms', icon: Building2 },
  { key: 'owners', label: 'Gym Owners', icon: Users },
  { key: 'search', label: 'Universal Search', icon: Search },
  { key: 'features', label: 'Feature Control', icon: Sliders },
  { key: 'biometric', label: 'Biometric', icon: Fingerprint },
  { key: 'storage', label: 'Storage', icon: HardDrive },
  { key: 'problems', label: 'Problems', icon: AlertTriangle },
  { key: 'passwords', label: 'Passwords', icon: KeyRound },
  { key: 'locks', label: 'Locks & Plans', icon: Lock },
  { key: 'backups', label: 'Backups', icon: Database },
  { key: 'mail', label: 'Mail Center', icon: Mail },
  { key: 'audit', label: 'Audit Log', icon: History },
  { key: 'settings', label: 'Settings', icon: Settings },
];

async function saFetch<T = any>(path: string, opts: RequestInit = {}): Promise<T> {
  const token = typeof window !== 'undefined' ? sessionStorage.getItem(SA_TOKEN_KEY) : null;
  const headers: Record<string, string> = {
    ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(opts.headers as Record<string, string> | undefined),
  };
  const res = await fetch(`/api/superadmin${path}`, { ...opts, headers });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error?.message || json?.message || `Request failed (${res.status})`);
  }
  return (json?.data ?? json) as T;
}

async function bioSaFetch<T = any>(path: string, opts: RequestInit = {}): Promise<T> {
  const token = typeof window !== 'undefined' ? sessionStorage.getItem(SA_TOKEN_KEY) : null;
  const headers: Record<string, string> = {
    ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(opts.headers as Record<string, string> | undefined),
  };
  const res = await fetch(`/api/biometric/superadmin${path}`, { ...opts, headers });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error?.message || json?.message || `Request failed (${res.status})`);
  }
  return (json?.data ?? json) as T;
}

export default function SuperAdminPage() {
  const { toast } = useToast();
  const { reduceAnimations, toggleReduceAnimations } = useMotionPrefs();
  const { progress, scrolled } = useScrollProgress();
  const [token, setToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<{
    id: string;
    email: string;
    mustChangePassword: boolean;
    totpEnabled: boolean;
  } | null>(null);
  const [tab, setTab] = useState<TabKey>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [dateRange, setDateRange] = useState<DateRangeValue>(getInitialDateRange);

  // Biometric SuperAdmin state
  const [bioDevices, setBioDevices] = useState<any[]>([]);
  const [bioCommands, setBioCommands] = useState<any[]>([]);
  const [bioGymId, setBioGymId] = useState('');
  const [bioDevName, setBioDevName] = useState('');
  const [bioDevSn, setBioDevSn] = useState('');
  const [bioDevBrand, setBioDevBrand] = useState<'ESSL' | 'ZKTECO' | 'OTHER'>('ESSL');
  const [bioDevConn, setBioDevConn] = useState<'ADMS' | 'LAN_BRIDGE' | 'USB'>('ADMS');
  const [bioMembers, setBioMembers] = useState<any[]>([]);
  const [bioMemberId, setBioMemberId] = useState('');
  const [bioExpiryDate, setBioExpiryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [bioBusy, setBioBusy] = useState(false);

  // Auth / 2FA / Password Change
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginTotp, setLoginTotp] = useState('');
  const [needs2FA, setNeeds2FA] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [setup2faData, setSetup2faData] = useState<{
    secret: string;
    otpauthUri: string;
    recoveryCodes: string[];
  } | null>(null);
  const [verify2faCode, setVerify2faCode] = useState('');

  // Module Data
  const [overview, setOverview] = useState<any>(null);
  const [gyms, setGyms] = useState<any[]>([]);
  const [owners, setOwners] = useState<any[]>([]);
  const [searchQ, setSearchQ] = useState('');
  const [searchRes, setSearchRes] = useState<any>(null);
  const [selectedGymId, setSelectedGymId] = useState('');
  const [gymFeatures, setGymFeatures] = useState<any>(null);
  const [allModules, setAllModules] = useState<string[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [storage, setStorage] = useState<any>(null);
  const [storageFrom, setStorageFrom] = useState('');
  const [storageTo, setStorageTo] = useState('');
  const [storageGymId, setStorageGymId] = useState('');
  const [storagePreviewImg, setStoragePreviewImg] = useState<{ url: string; title: string } | null>(null);
  const [problems, setProblems] = useState<any[]>([]);
  const [problemFilter, setProblemFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [passwordUsers, setPasswordUsers] = useState<any[]>([]);
  const [passwordGymFilter, setPasswordGymFilter] = useState('');
  const [passwordRoleFilter, setPasswordRoleFilter] = useState('');
  const [passwordSearch, setPasswordSearch] = useState('');
  const [revealedSaPasswords, setRevealedSaPasswords] = useState<Record<string, boolean>>({});
  const [editingPwUserId, setEditingPwUserId] = useState<string | null>(null);
  const [editingPwValue, setEditingPwValue] = useState('');
  const [savingSaPw, setSavingSaPw] = useState(false);
  const [lockGyms, setLockGyms] = useState<any[]>([]);
  const [websiteArchives, setWebsiteArchives] = useState<any[]>([]);
  const [lockDrafts, setLockDrafts] = useState<Record<string, any>>({});
  const [selectedLockGymIds, setSelectedLockGymIds] = useState<string[]>([]);
  const [selectedMaintGymIds, setSelectedMaintGymIds] = useState<string[]>([]);
  const [bulkMaintForm, setBulkMaintForm] = useState({
    maintenanceEnabled: true,
    maintenanceTarget: 'WEBSITE' as 'WEBSITE' | 'ADMIN' | 'BOTH',
    maintenanceFrom: '',
    maintenanceUntil: '',
    maintenanceMessage: '',
  });
  const [bulkPlanForm, setBulkPlanForm] = useState({
    planCategory: 'Monthly',
    planName: 'Monthly',
    planStartsAt: new Date().toISOString().slice(0, 10),
    planEndsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    unlockFrom: '',
    unlockUntil: '',
  });
  const [backups, setBackups] = useState<any[]>([]);
  const [mailData, setMailData] = useState<any>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [platformSettings, setPlatformSettings] = useState<any>(null);
  const [settingsForm, setSettingsForm] = useState({
    neonPlanLimitGb: 0.5,
    cloudinaryPlanLimitGb: 25,
    storageWarningPct: 80,
    mailDailyQuota: 100,
    mailRetentionDays: 30,
    mailPurgeCycleDays: 90,
    backupDailyRetention: 14,
    backupMonthlyRetention: 6,
    sessionTimeoutMinutes: 60,
    enforce2FA: false,
    maintenanceMode: false,
  });
  const [savingSettings, setSavingSettings] = useState(false);

  // Permanent gym delete modal
  const [deleteGymTarget, setDeleteGymTarget] = useState<{ id: string; name: string } | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  // Re-auth modal for reveal code / impersonate / restore
  const [reauthAction, setReauthAction] = useState<{
    label: string;
    run: () => Promise<void>;
  } | null>(null);
  const [reauthPass, setReauthPass] = useState('');
  const [reauthTotp, setReauthTotp] = useState('');
  const [revealedCode, setRevealedCode] = useState<{ gymId: string; code: string } | null>(null);

  // Full Gym Inspector & Impersonation (Complete Admin Panel)
  const [inspectedGym, setInspectedGym] = useState<any>(null);
  const [inspectTab, setInspectTab] = useState<'overview' | 'members' | 'staff' | 'payments' | 'spend' | 'enquiries' | 'activity'>('overview');
  const [inspectLoading, setInspectLoading] = useState(false);

  const openGymInspector = async (gymId: string) => {
    setInspectLoading(true);
    try {
      const detail = await saFetch(`/gyms/${gymId}`);
      setInspectedGym(detail);
      setInspectTab('overview');
    } catch (err) {
      toast({
        title: 'Failed to load gym data',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setInspectLoading(false);
    }
  };

  const openGymAdminPanel = (gymId: string, gymName: string) => {
    setReauthAction({
      label: `Open Complete Admin Panel for ${gymName}`,
      run: async () => {
        const res = await saFetch<{ accessToken: string; owner: { email: string; fullName: string } }>(
          `/gyms/${gymId}/impersonate`,
          { method: 'POST' }
        );
        if (typeof window !== 'undefined') {
          window.open(
            `/dashboard#impersonate_token=${encodeURIComponent(res.accessToken)}`,
            '_blank',
            'noopener,noreferrer'
          );
        }
        toast({ title: `Opened ${gymName} Admin Panel`, variant: 'success' });
      },
    });
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(SA_TOKEN_KEY);
    const saved = sessionStorage.getItem(SA_TOKEN_KEY);
    if (saved) {
      setToken(saved);
      saFetch<{ user: any }>('/auth/me')
        .then((r) => setAdminUser(r.user))
        .catch(() => {
          sessionStorage.removeItem(SA_TOKEN_KEY);
          setToken(null);
        });
    }
  }, []);

  const loadTabData = useCallback(async () => {
    if (!token || adminUser?.mustChangePassword) return;
    try {
      if (tab === 'overview') {
        const qs = `preset=${encodeURIComponent(dateRange.preset)}&from=${encodeURIComponent(dateRange.from)}&to=${encodeURIComponent(dateRange.to)}`;
        setOverview(await saFetch(`/overview?${qs}`));
      } else if (tab === 'gyms') {
        const r = await saFetch<{ gyms: any[] }>('/gyms');
        setGyms(r.gyms || []);
      } else if (tab === 'owners') {
        const r = await saFetch<{ owners: any[] }>('/owners');
        setOwners(r.owners || []);
      } else if (tab === 'features') {
        const [g, w] = await Promise.all([
          saFetch<{ gyms: any[] }>('/gyms'),
          saFetch<{ sites: any[] }>('/websites').catch(() => ({ sites: [] })),
        ]);
        setGyms(g.gyms || []);
        setSites(w.sites || []);
        const gid = selectedGymId || g.gyms?.[0]?.id;
        if (gid) {
          setSelectedGymId(gid);
          const f = await saFetch<{ features: any; allModules: string[] }>(`/features/${gid}`);
          setGymFeatures(f.features);
          setAllModules(f.allModules || []);
        }
      } else if (tab === 'biometric') {
        const [bRes, gRes] = await Promise.all([
          bioSaFetch<{ devices?: any[]; commands?: any[] }>('/overview'),
          saFetch<{ gyms: any[] }>('/gyms'),
        ]);
        setBioDevices(bRes.devices || []);
        setBioCommands(bRes.commands || []);
        setGyms(gRes.gyms || []);
        if (!bioGymId && gRes.gyms?.[0]?.id) {
          setBioGymId(gRes.gyms[0].id);
        }
      } else if (tab === 'storage') {
        const sp = new URLSearchParams();
        if (storageFrom) sp.set('from', storageFrom);
        if (storageTo) sp.set('to', storageTo);
        if (storageGymId) sp.set('gymId', storageGymId);
        const q = sp.toString();
        const [sRes, gRes] = await Promise.all([
          saFetch(`/storage${q ? `?${q}` : ''}`),
          gyms.length === 0 ? saFetch<{ gyms: any[] }>('/gyms') : Promise.resolve(null),
        ]);
        setStorage(sRes);
        if (gRes?.gyms) setGyms(gRes.gyms);
      } else if (tab === 'problems') {
        const p = await saFetch<{ problems: any[] }>(`/problems?status=${problemFilter}`);
        setProblems(p.problems || []);
      } else if (tab === 'passwords') {
        const [pwRes, gRes] = await Promise.all([
          saFetch<{ users: any[] }>('/passwords'),
          gyms.length === 0 ? saFetch<{ gyms: any[] }>('/gyms') : Promise.resolve(null),
        ]);
        setPasswordUsers(pwRes.users || []);
        if (gRes?.gyms) setGyms(gRes.gyms);
      } else if (tab === 'locks') {
        const [lRes, aRes] = await Promise.all([
          saFetch<{ gyms: any[] }>('/locks'),
          saFetch<{ archives: any[] }>('/website-recycle-bin'),
        ]);
        setLockGyms(lRes.gyms || []);
        setWebsiteArchives(aRes.archives || []);
      } else if (tab === 'backups') {
        const b = await saFetch<{ backups: any[] }>('/backups');
        setBackups(b.backups || []);
      } else if (tab === 'mail') {
        setMailData(await saFetch('/mail-logs'));
      } else if (tab === 'audit') {
        const a = await saFetch<{ logs: any[] }>('/audit-logs');
        setAuditLogs(a.logs || []);
      } else if (tab === 'settings') {
        const s = await saFetch<{ settings: any }>('/settings');
        setPlatformSettings(s.settings);
        if (s.settings) {
          setSettingsForm({
            neonPlanLimitGb: Number(s.settings.neonPlanLimitGb ?? 0.5),
            cloudinaryPlanLimitGb: Number(s.settings.cloudinaryPlanLimitGb ?? 25),
            storageWarningPct: Number(s.settings.storageWarningPct ?? 80),
            mailDailyQuota: Number(s.settings.mailDailyQuota ?? 100),
            mailRetentionDays: Number(s.settings.mailRetentionDays ?? 30),
            mailPurgeCycleDays: Number(s.settings.mailPurgeCycleDays ?? 90),
            backupDailyRetention: Number(s.settings.backupDailyRetention ?? 14),
            backupMonthlyRetention: Number(s.settings.backupMonthlyRetention ?? 6),
            sessionTimeoutMinutes: Number(s.settings.sessionTimeoutMinutes ?? 60),
            enforce2FA: Boolean(s.settings.enforce2FA),
            maintenanceMode: Boolean(s.settings.maintenanceMode),
          });
        }
      }
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : 'Load failed', variant: 'error' });
    }
  }, [token, adminUser?.mustChangePassword, tab, dateRange, selectedGymId, bioGymId, storageFrom, storageTo, storageGymId, problemFilter, gyms.length, toast]);

  useEffect(() => {
    if (!token || adminUser?.mustChangePassword || tab !== 'biometric' || !bioGymId) return;
    bioSaFetch<{ members?: any[] }>(`/members/${bioGymId}`)
      .then((r) => {
        setBioMembers(r.members || []);
        setBioMemberId('');
      })
      .catch(() => setBioMembers([]));
  }, [token, adminUser?.mustChangePassword, tab, bioGymId]);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      const res = await saFetch<{ requires2FA?: boolean; accessToken?: string; user?: any }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: loginEmail.trim(),
          password: loginPassword,
          totpCode: loginTotp.trim() || undefined,
        }),
      });
      if (res.requires2FA) {
        setNeeds2FA(true);
        toast({ title: 'Enter your 6-digit 2FA authenticator code', variant: 'info' });
        return;
      }
      if (res.accessToken && res.user) {
        localStorage.removeItem(SA_TOKEN_KEY);
        sessionStorage.setItem(SA_TOKEN_KEY, res.accessToken);
        setToken(res.accessToken);
        setAdminUser(res.user);
        toast({ title: 'Super Admin signed in', variant: 'success' });
      }
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : 'Sign in failed', variant: 'error' });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      await saFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setAdminUser((u) => (u ? { ...u, mustChangePassword: false } : u));
      setCurrentPassword('');
      setNewPassword('');
      toast({ title: 'Permanent password set', variant: 'success' });
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : 'Password change failed', variant: 'error' });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleReauthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reauthAction) return;
    try {
      const res = await saFetch<{ accessToken: string }>('/auth/reauth', {
        method: 'POST',
        body: JSON.stringify({ password: reauthPass, totpCode: reauthTotp || undefined }),
      });
      localStorage.removeItem(SA_TOKEN_KEY);
      sessionStorage.setItem(SA_TOKEN_KEY, res.accessToken);
      setToken(res.accessToken);
      await reauthAction.run();
      setReauthAction(null);
      setReauthPass('');
      setReauthTotp('');
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : 'Re-auth failed', variant: 'error' });
    }
  };

  if (!token || !adminUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0A1020] px-4 text-[#CDB4DB]">
        <div className="w-full max-w-md rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-7 shadow-2xl">
          <div className="mb-5 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#ffc8dd] text-[#0A1020]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-[#CDB4DB]">GYM OS Super Admin</h1>
              <p className="text-xs text-[#8996AD]">Isolated platform control plane</p>
            </div>
          </div>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#8996AD] mb-1">Super Admin Email</label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="jaatshab11223315@gmail.com"
                className="w-full rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3.5 py-2 text-sm text-[#CDB4DB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8996AD] mb-1">Password</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3.5 py-2 text-sm text-[#CDB4DB]"
              />
            </div>
            {needs2FA && (
              <div>
                <label className="block text-xs font-medium text-[#D1F568] mb-1">6-digit 2FA Code</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={loginTotp}
                  onChange={(e) => setLoginTotp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full rounded-xl border border-[#D1F568]/40 bg-[#0A1020] px-3.5 py-2 font-mono text-sm tracking-widest text-[#D1F568]"
                />
              </div>
            )}
            <button
              type="submit"
              disabled={authBusy}
              className="w-full rounded-xl bg-[#ffc8dd] py-2.5 text-sm font-semibold text-[#0A1020] disabled:opacity-50"
            >
              {authBusy ? 'Signing in...' : 'Sign in to Super Admin'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (adminUser.mustChangePassword) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0A1020] px-4 text-[#CDB4DB]">
        <div className="w-full max-w-md rounded-2xl border border-amber-500/30 bg-[#1B2942] p-7 space-y-4">
          <h1 className="text-lg font-semibold text-[#CDB4DB]">Mandatory Password Update</h1>
          <p className="text-xs text-[#8996AD]">
            Bootstrap passwords cannot be used permanently. Set a strong password (12+ chars with uppercase, lowercase, and numbers).
          </p>
          <form onSubmit={handleChangePassword} className="space-y-3">
            <input
              type="password"
              required
              placeholder="Current bootstrap password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3.5 py-2 text-sm text-[#CDB4DB]"
            />
            <input
              type="password"
              required
              minLength={12}
              placeholder="New permanent password (12+ chars)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3.5 py-2 text-sm text-[#CDB4DB]"
            />
            <button
              type="submit"
              disabled={authBusy}
              className="w-full rounded-xl bg-[#D1F568] py-2.5 text-sm font-semibold text-[#0A1020]"
            >
              Save permanent password
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div
      data-motion={reduceAnimations ? 'off' : 'calm'}
      className="flex min-h-screen bg-[#0A1020] text-[#CDB4DB]"
    >
      <div
        aria-hidden="true"
        className="scroll-progress-bar"
        style={{ transform: `scaleX(${progress})` }}
      />
      <aside className="hidden lg:flex w-60 shrink-0 border-r border-[#CDB4DB]/[0.08] bg-[#151F35] flex-col">
        <div className="nav-drop flex h-16 items-center gap-2.5 border-b border-[#CDB4DB]/[0.08] px-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#ffc8dd] text-[#0A1020]">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#CDB4DB]">Super Admin</p>
            <p className="text-[11px] text-[#8996AD] truncate max-w-[140px]">{adminUser.email}</p>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`key-press flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                  active ? 'bg-[#ffc8dd] text-[#0A1020]' : 'text-[#8996AD] hover:bg-[#1B2942] hover:text-[#CDB4DB]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="border-t border-[#CDB4DB]/[0.08] p-3 space-y-1">
          <button
            type="button"
            onClick={toggleReduceAnimations}
            className="key-press flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs text-[#8996AD] hover:bg-[#1B2942] hover:text-[#CDB4DB]"
          >
            <span>Reduce animations</span>
            <span className={`font-semibold ${reduceAnimations ? 'text-[#D1F568]' : 'text-[#8996AD]'}`}>
              {reduceAnimations ? 'ON' : 'OFF'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              sessionStorage.removeItem(SA_TOKEN_KEY);
              localStorage.removeItem(SA_TOKEN_KEY);
              setToken(null);
              setAdminUser(null);
            }}
            className="key-press flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs text-rose-400 hover:bg-rose-500/10"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0A1020]/75 backdrop-blur-sm"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-50 flex w-64 max-w-[82vw] flex-col border-r border-[#CDB4DB]/[0.08] bg-[#151F35]">
            <div className="flex h-16 items-center justify-between border-b border-[#CDB4DB]/[0.08] px-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#ffc8dd] text-[#0A1020]">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#CDB4DB]">Super Admin</p>
                  <p className="text-[11px] text-[#8996AD] truncate">{adminUser.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation"
                className="rounded-lg p-1.5 text-[#8996AD] hover:text-[#CDB4DB]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV.map((item) => {
                const Icon = item.icon;
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setTab(item.key);
                      setMobileNavOpen(false);
                    }}
                    className={`key-press flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                      active ? 'bg-[#ffc8dd] text-[#0A1020]' : 'text-[#8996AD] hover:bg-[#1B2942] hover:text-[#CDB4DB]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-[#CDB4DB]/[0.08] p-3 space-y-1">
              <button
                type="button"
                onClick={toggleReduceAnimations}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs text-[#8996AD]"
              >
                <span>Reduce animations</span>
                <span className={`font-semibold ${reduceAnimations ? 'text-[#D1F568]' : 'text-[#8996AD]'}`}>
                  {reduceAnimations ? 'ON' : 'OFF'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  sessionStorage.removeItem(SA_TOKEN_KEY);
                  localStorage.removeItem(SA_TOKEN_KEY);
                  setToken(null);
                  setAdminUser(null);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs text-rose-400 hover:bg-rose-500/10"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      <main className="flex-1 p-4 sm:p-6 space-y-6 overflow-x-hidden min-w-0">
        <div
          className={`sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-[#CDB4DB]/[0.08] bg-[#0A1020]/90 backdrop-blur-md pb-4 transition-shadow ${
            scrolled ? 'header-scrolled' : ''
          }`}
        >
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg border border-[#CDB4DB]/[0.1] bg-[#151F35] p-2 text-[#CDB4DB]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="text-lg font-semibold text-[#CDB4DB] capitalize">{tab.replace('-', ' ')}</h1>
          </div>
          {tab === 'overview' && <DateRangeFilter value={dateRange} onChange={setDateRange} showCompare={false} />}
        </div>

        {tab === 'overview' && overview && (
          <div className="space-y-6">
            {overview.alerts?.length > 0 && (
              <div className="space-y-2">
                {overview.alerts.map((a: any, i: number) => (
                  <div key={i} className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{a.message}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-4">
                <p className="text-xs text-[#8996AD]">Total Gyms</p>
                <p className="mt-1 text-2xl font-bold text-[#CDB4DB] tabular-nums">{overview.kpis.totalGyms}</p>
                <p className="text-[11px] text-[#D1F568]">{overview.kpis.activeGyms} active · {overview.kpis.suspendedGyms} suspended</p>
              </div>
              <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-4">
                <p className="text-xs text-[#8996AD]">Total Members</p>
                <p className="mt-1 text-2xl font-bold text-[#CDB4DB] tabular-nums">{overview.kpis.totalMembers}</p>
                <p className="text-[11px] text-[#8996AD]">{overview.kpis.totalStaffAndTrainers} staff &amp; trainers</p>
              </div>
              <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-4">
                <p className="text-xs text-[#8996AD]">Platform Collection</p>
                <p className="mt-1 text-2xl font-bold text-[#D1F568] tabular-nums">{formatCurrency(overview.kpis.platformCollection)}</p>
              </div>
              <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-4">
                <p className="text-xs text-[#8996AD]">Mail Quota Today</p>
                <p className="mt-1 text-2xl font-bold text-[#CDB4DB] tabular-nums">{overview.kpis.emailsToday} / {overview.kpis.mailDailyQuota}</p>
                <p className="text-[11px] text-[#8996AD]">Storage: {overview.kpis.storageUsedPct}%</p>
              </div>
            </div>
            <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5">
              <h2 className="mb-3 text-sm font-semibold text-[#CDB4DB]">Top Gyms by Members</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overview.charts?.topGyms || []}>
                    <XAxis dataKey="name" stroke="#8996AD" fontSize={11} />
                    <YAxis stroke="#8996AD" fontSize={11} />
                    <Tooltip />
                    <Bar dataKey="members" fill="#ffc8dd" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {tab === 'gyms' && (
          <div className="overflow-x-auto rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#CDB4DB]/[0.08] bg-[#151F35] text-[#8996AD]">
                <tr>
                  <th className="px-4 py-3">Gym</th>
                  <th className="px-4 py-3">6-Digit Code</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Members</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#CDB4DB]/[0.06]">
                {gyms.map((g) => (
                  <tr key={g.id}>
                    <td className="px-4 py-3 font-medium text-[#CDB4DB]">{g.name}</td>
                    <td className="px-4 py-3 font-mono">
                      {revealedCode?.gymId === g.id ? (
                        <span className="text-[#D1F568] font-bold">{revealedCode?.code}</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setReauthAction({
                              label: `Reveal Gym Code for ${g.name}`,
                              run: async () => {
                                const r = await saFetch<{ gymCode: string }>(`/gyms/${g.id}/reveal-code`, { method: 'POST' });
                                setRevealedCode({ gymId: g.id, code: r.gymCode });
                              },
                            })
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#CDB4DB]/[0.1] px-2 py-0.5 text-[#8996AD] hover:text-[#CDB4DB]"
                        >
                          <Eye className="h-3 w-3" />
                          <span>Reveal</span>
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#8996AD]">{g.owner?.email || '—'}</td>
                    <td className="px-4 py-3 tabular-nums">{g.totalMembers} ({g.activeMembers} active)</td>
                    <td className="px-4 py-3"><StatusBadge status={g.status} /></td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => openGymInspector(g.id)}
                        className="rounded border border-[#CDB4DB]/[0.12] bg-[#151F35] px-2.5 py-1 text-[#CDB4DB] hover:border-[#3985FF]/50"
                      >
                        Inspect
                      </button>
                      <button
                        type="button"
                        onClick={() => openGymAdminPanel(g.id, g.name)}
                        className="inline-flex items-center gap-1 rounded bg-[#D1F568] px-2.5 py-1 font-semibold text-[#0A1020]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Admin Panel</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setReauthAction({
                            label: `Toggle status for ${g.name}`,
                            run: async () => {
                              await saFetch(`/gyms/${g.id}/status`, {
                                method: 'POST',
                                body: JSON.stringify({ status: g.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' }),
                              });
                              loadTabData();
                            },
                          })
                        }
                        className="rounded border border-[#CDB4DB]/[0.1] px-2 py-1 text-[#CDB4DB]"
                      >
                        {g.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteGymTarget({ id: g.id, name: g.name });
                          setDeleteConfirmText('');
                        }}
                        className="inline-flex items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-rose-300 hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Delete Permanently</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'owners' && (
          <div className="overflow-x-auto rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#CDB4DB]/[0.08] bg-[#151F35] text-[#8996AD]">
                <tr>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Email &amp; Phone</th>
                  <th className="px-4 py-3">Gym</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3">Last Login</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#CDB4DB]/[0.06]">
                {owners.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-3 font-medium text-[#CDB4DB]">{o.fullName}</td>
                    <td className="px-4 py-3 text-[#8996AD]">{o.email} · {o.phone || '—'}</td>
                    <td className="px-4 py-3">{o.gym?.name || '—'}</td>
                    <td className="px-4 py-3 tabular-nums">{formatDate(o.createdAt)}</td>
                    <td className="px-4 py-3 tabular-nums">{o.lastLoginAt ? formatDateTime(o.lastLoginAt) : 'Never'}</td>
                    <td className="px-4 py-3 text-right space-x-2">
                      {o.gym?.id && (
                        <>
                          <button
                            type="button"
                            onClick={() => openGymInspector(o.gym.id)}
                            className="rounded border border-[#CDB4DB]/[0.12] bg-[#151F35] px-2.5 py-1 text-[#CDB4DB]"
                          >
                            Inspect Data
                          </button>
                          <button
                            type="button"
                            onClick={() => openGymAdminPanel(o.gym.id, o.gym.name)}
                            className="inline-flex items-center gap-1 rounded bg-[#D1F568] px-2.5 py-1 font-semibold text-[#0A1020]"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>Admin Panel</span>
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'search' && (
          <div className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSearchRes(await saFetch(`/search?q=${encodeURIComponent(searchQ)}`));
              }}
              className="flex gap-2"
            >
              <input
                type="search"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search across all gyms by name, 6-digit Gym Code, phone, email, or member ID..."
                className="flex-1 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-4 py-2 text-sm text-[#CDB4DB]"
              />
              <button type="submit" className="rounded-xl bg-[#ffc8dd] px-5 py-2 text-xs font-semibold text-[#0A1020]">
                Search
              </button>
            </form>
            {searchRes && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-4 space-y-2">
                  <h3 className="text-xs font-semibold text-[#D1F568]">Gyms ({searchRes.gyms?.length || 0})</h3>
                  {searchRes.gyms?.length === 0 && <p className="text-xs text-[#8996AD]">No matching gyms</p>}
                  {searchRes.gyms?.map((g: any) => (
                    <div key={g.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#CDB4DB]/[0.06] bg-[#151F35] px-3 py-2 text-xs">
                      <div>
                        <p className="font-medium text-[#CDB4DB]">{g.name}</p>
                        <p className="text-[11px] text-[#8996AD]">{g.status} · {g.city || 'India'}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openGymInspector(g.id)}
                          className="rounded border border-[#CDB4DB]/[0.12] px-2 py-1 text-[11px] text-[#CDB4DB]"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() => openGymAdminPanel(g.id, g.name)}
                          className="rounded bg-[#D1F568] px-2 py-1 text-[11px] font-semibold text-[#0A1020]"
                        >
                          Admin Panel
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-4 space-y-2">
                  <h3 className="text-xs font-semibold text-[#D1F568]">Gym Owners ({searchRes.owners?.length || 0})</h3>
                  {searchRes.owners?.length === 0 && <p className="text-xs text-[#8996AD]">No matching owners</p>}
                  {searchRes.owners?.map((o: any) => (
                    <div key={o.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#CDB4DB]/[0.06] bg-[#151F35] px-3 py-2 text-xs">
                      <div>
                        <p className="font-medium text-[#CDB4DB]">{o.fullName}</p>
                        <p className="text-[11px] text-[#8996AD]">{o.email} · {o.phone || '—'} · {o.gym?.name || '—'}</p>
                      </div>
                      {o.gym?.id && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openGymInspector(o.gym.id)}
                            className="rounded border border-[#CDB4DB]/[0.12] px-2 py-1 text-[11px] text-[#CDB4DB]"
                          >
                            Inspect
                          </button>
                          <button
                            type="button"
                            onClick={() => openGymAdminPanel(o.gym.id, o.gym.name)}
                            className="rounded bg-[#D1F568] px-2 py-1 text-[11px] font-semibold text-[#0A1020]"
                          >
                            Admin Panel
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-4 space-y-2">
                  <h3 className="text-xs font-semibold text-[#D1F568]">Members ({searchRes.members?.length || 0})</h3>
                  {searchRes.members?.length === 0 && <p className="text-xs text-[#8996AD]">No matching members</p>}
                  {searchRes.members?.map((m: any) => (
                    <div key={m.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#CDB4DB]/[0.06] bg-[#151F35] px-3 py-2 text-xs">
                      <div>
                        <p className="font-medium text-[#CDB4DB]">{m.fullName} ({m.memberCode})</p>
                        <p className="text-[11px] text-[#8996AD]">{m.phone} · {m.gym?.name || '—'}</p>
                      </div>
                      {m.gymId && (
                        <button
                          type="button"
                          onClick={() => openGymInspector(m.gymId)}
                          className="rounded border border-[#CDB4DB]/[0.12] px-2 py-1 text-[11px] text-[#CDB4DB]"
                        >
                          Open Gym
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-4 space-y-2">
                  <h3 className="text-xs font-semibold text-[#D1F568]">Staff &amp; Trainers ({searchRes.staff?.length || 0})</h3>
                  {searchRes.staff?.length === 0 && <p className="text-xs text-[#8996AD]">No matching staff</p>}
                  {searchRes.staff?.map((s: any) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#CDB4DB]/[0.06] bg-[#151F35] px-3 py-2 text-xs">
                      <div>
                        <p className="font-medium text-[#CDB4DB]">{s.fullName} · {s.role}</p>
                        <p className="text-[11px] text-[#8996AD]">{s.email} · {s.phone || '—'} · {s.gym?.name || '—'}</p>
                      </div>
                      {s.gym?.id && (
                        <button
                          type="button"
                          onClick={() => openGymInspector(s.gym.id)}
                          className="rounded border border-[#CDB4DB]/[0.12] px-2 py-1 text-[11px] text-[#CDB4DB]"
                        >
                          Open Gym
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'features' && gymFeatures && (
          <div className="space-y-6">
            <div className="space-y-4 rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <select
                  value={selectedGymId}
                  onChange={(e) => setSelectedGymId(e.target.value)}
                  className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-xs text-[#CDB4DB]"
                >
                  {gyms.map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </select>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await saFetch<{ features: any }>(`/features/${selectedGymId}`, {
                        method: 'PUT',
                        body: JSON.stringify({
                          planTemplate: gymFeatures.planTemplate || 'Custom',
                          modules: gymFeatures.modules || {},
                          limits: gymFeatures.limits || {},
                        }),
                      });
                      setGymFeatures(r.features);
                      saFetch<{ sites: any[] }>('/websites').then((w) => setSites(w.sites || [])).catch(() => {});
                      toast({ title: 'Feature controls saved', variant: 'success' });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#D1F568] px-3 py-1.5 text-xs font-semibold text-[#0A1020]"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Save Features</span>
                  </button>
                  {(['Basic', 'Pro', 'Premium'] as const).map((tpl) => (
                    <button
                      key={tpl}
                      type="button"
                      onClick={async () => {
                        const r = await saFetch<{ features: any }>(`/features/${selectedGymId}`, {
                          method: 'PUT',
                          body: JSON.stringify({ planTemplate: tpl }),
                        });
                        setGymFeatures(r.features);
                        saFetch<{ sites: any[] }>('/websites').then((w) => setSites(w.sites || [])).catch(() => {});
                        toast({ title: `Applied ${tpl} template`, variant: 'success' });
                      }}
                      className="rounded-lg border border-[#CDB4DB]/[0.1] bg-[#151F35] px-3 py-1.5 text-xs"
                    >
                      Apply {tpl}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {allModules.filter((m) => !m.startsWith('wb')).map((mod) => (
                  <label key={mod} className="flex items-center justify-between rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] px-3 py-2 text-xs cursor-pointer">
                    <span>{mod}</span>
                    <input
                      type="checkbox"
                      checked={gymFeatures.modules?.[mod] !== false}
                      onChange={async (e) => {
                        const next = { ...gymFeatures.modules, [mod]: e.target.checked };
                        const r = await saFetch<{ features: any }>(`/features/${selectedGymId}`, {
                          method: 'PUT',
                          body: JSON.stringify({ planTemplate: 'Custom', modules: next }),
                        });
                        setGymFeatures(r.features);
                        if (mod === 'websiteBuilder') {
                          saFetch<{ sites: any[] }>('/websites').then((w) => setSites(w.sites || [])).catch(() => {});
                        }
                      }}
                    />
                  </label>
                ))}
              </div>
              <div className="mt-4 border-t border-[#CDB4DB]/[0.08] pt-4">
                <p className="mb-2 text-xs font-semibold text-[#D1F568]">Website Builder Granular Features (Per Gym)</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {(
                    [
                      ['wbTemplates', 'Templates Switching'],
                      ['wbThemeColors', 'Colors, Fonts & Mode'],
                      ['wbHeroEditor', 'Hero Text, Image & Layout'],
                      ['wbStickersShapes', 'Shapes, Stickers & Image Text'],
                      ['wbAboutEditor', 'About, Owner & Trainers'],
                      ['wbMachinesEditor', 'Machines Catalog'],
                      ['wbGalleryEditor', 'Gallery Photos'],
                      ['wbContactTimings', 'Contact, Map & Timings'],
                      ['wbSeoDomain', 'SEO & Custom Domain'],
                      ['wbPublish', 'Publish Live Site'],
                    ] as const
                  ).map(([mod, label]) => (
                    <label key={mod} className="flex items-center justify-between rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] px-3 py-2 text-xs cursor-pointer">
                      <span>{label}</span>
                      <input
                        type="checkbox"
                        checked={gymFeatures.modules?.[mod] !== false}
                        onChange={async (e) => {
                          const next = { ...gymFeatures.modules, [mod]: e.target.checked };
                          const r = await saFetch<{ features: any }>(`/features/${selectedGymId}`, {
                            method: 'PUT',
                            body: JSON.stringify({ planTemplate: 'Custom', modules: next }),
                          });
                          setGymFeatures(r.features);
                          toast({ title: `${label}: ${e.target.checked ? 'Enabled' : 'Disabled'}`, variant: 'success' });
                        }}
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-[#CDB4DB]">Gym Websites Overview</h3>
                  <p className="text-xs text-[#8996AD]">Multi-tenant public websites, templates, and custom domains</p>
                </div>
                <span className="rounded-full bg-[#151F35] px-2.5 py-1 text-[11px] text-[#8996AD]">
                  {sites.length} gym(s)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#CDB4DB]/[0.08] text-[#8996AD]">
                      <th className="py-2 pr-3 font-medium">Gym</th>
                      <th className="py-2 pr-3 font-medium">Template</th>
                      <th className="py-2 pr-3 font-medium">Feature</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2 pr-3 font-medium">Edit Access</th>
                      <th className="py-2 pr-3 font-medium">Custom Domain</th>
                      <th className="py-2 font-medium">Public URL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#CDB4DB]/[0.06]">
                    {sites.map((site) => (
                      <tr key={site.gymId} className="hover:bg-[#151F35]/60">
                        <td className="py-2.5 pr-3 font-medium text-[#CDB4DB]">{site.gymName}</td>
                        <td className="py-2.5 pr-3 text-[#8996AD]">{site.templateId}</td>
                        <td className="py-2.5 pr-3">
                          <span className={`rounded-full px-2 py-0.5 text-[11px] ${site.websiteEnabled ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'}`}>
                            {site.websiteEnabled ? 'Enabled' : 'Disabled'}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className={`rounded-full px-2 py-0.5 text-[11px] ${site.isPublished ? 'bg-[#D1F568]/15 text-[#D1F568]' : 'bg-amber-500/15 text-amber-300'}`}>
                            {site.isPublished ? 'Published' : 'Draft'}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3">
                          <button
                            type="button"
                            onClick={async () => {
                              const nextAllow = !site.editUnlockedAfterPublish;
                              const res = await saFetch<{ editUnlockedAfterPublish: boolean; isLocked: boolean }>(
                                `/websites/${site.gymId}/edit-access`,
                                {
                                  method: 'PUT',
                                  body: JSON.stringify({ allowEditAfterPublish: nextAllow }),
                                }
                              );
                              setSites((prev) =>
                                prev.map((s) =>
                                  s.gymId === site.gymId
                                    ? { ...s, editUnlockedAfterPublish: res.editUnlockedAfterPublish, isLocked: res.isLocked }
                                    : s
                                )
                              );
                              toast({
                                title: res.editUnlockedAfterPublish
                                  ? `Unlocked website editing for ${site.gymName}`
                                  : `Locked website editing for ${site.gymName}`,
                                variant: 'success',
                              });
                            }}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                              site.editUnlockedAfterPublish
                                ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                                : 'border-amber-500/30 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                            }`}
                          >
                            {site.editUnlockedAfterPublish
                              ? 'Unlocked (Click to Lock)'
                              : site.isPublished
                                ? 'Locked (Allow Edit)'
                                : 'First Setup Open'}
                          </button>
                        </td>
                        <td className="py-2.5 pr-3 text-[#8996AD]">{site.customDomain || '—'}</td>
                        <td className="py-2.5">
                          <a
                            href={site.publicUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#3985FF] hover:underline"
                          >
                            {site.publicUrl}
                          </a>
                        </td>
                      </tr>
                    ))}
                    {sites.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-[#8996AD]">
                          No gym websites configured yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === 'biometric' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!bioGymId) return;
                  setBioBusy(true);
                  try {
                    await bioSaFetch('/devices', {
                      method: 'POST',
                      body: JSON.stringify({
                        gymId: bioGymId,
                        name: bioDevName.trim(),
                        serialNumber: bioDevSn.trim().toUpperCase(),
                        brand: bioDevBrand,
                        connectionType: bioDevConn,
                      }),
                    });
                    toast({ title: 'Biometric machine registered', variant: 'success' });
                    setBioDevName('');
                    setBioDevSn('');
                    loadTabData();
                  } catch (err) {
                    toast({ title: err instanceof Error ? err.message : 'Failed to register machine', variant: 'error' });
                  } finally {
                    setBioBusy(false);
                  }
                }}
                className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 space-y-3"
              >
                <h2 className="text-sm font-semibold text-[#CDB4DB]">Add machine to any gym</h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <select
                    required
                    value={bioGymId}
                    onChange={(e) => setBioGymId(e.target.value)}
                    className="sm:col-span-2 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-xs text-[#CDB4DB]"
                  >
                    <option value="">Select gym...</option>
                    {gyms.map((g) => (
                      <option key={g.id} value={g.id}>{g.name}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={bioDevName}
                    onChange={(e) => setBioDevName(e.target.value)}
                    placeholder="Machine name (e.g. Main Gate)"
                    className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-xs text-[#CDB4DB]"
                  />
                  <input
                    type="text"
                    required
                    value={bioDevSn}
                    onChange={(e) => setBioDevSn(e.target.value.toUpperCase())}
                    placeholder="Serial Number (SN)"
                    className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 font-mono text-xs text-[#CDB4DB]"
                  />
                  <select
                    value={bioDevBrand}
                    onChange={(e) => setBioDevBrand(e.target.value as 'ESSL' | 'ZKTECO' | 'OTHER')}
                    className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-xs text-[#CDB4DB]"
                  >
                    <option value="ESSL">eSSL</option>
                    <option value="ZKTECO">ZKTeco</option>
                    <option value="OTHER">Other</option>
                  </select>
                  <select
                    value={bioDevConn}
                    onChange={(e) => setBioDevConn(e.target.value as 'ADMS' | 'LAN_BRIDGE' | 'USB')}
                    className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-xs text-[#CDB4DB]"
                  >
                    <option value="ADMS">ADMS Cloud</option>
                    <option value="LAN_BRIDGE">LAN Bridge</option>
                    <option value="USB">USB</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={bioBusy || !bioGymId}
                  className="rounded-xl bg-[#ffc8dd] px-4 py-2 text-xs font-semibold text-[#0A1020] disabled:opacity-40"
                >
                  {bioBusy ? 'Registering...' : 'Register Machine'}
                </button>
              </form>

              <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 space-y-3">
                <h2 className="text-sm font-semibold text-[#CDB4DB]">Push command to member</h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <select
                    value={bioGymId}
                    onChange={(e) => setBioGymId(e.target.value)}
                    className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-xs text-[#CDB4DB]"
                  >
                    <option value="">Select gym...</option>
                    {gyms.map((g) => (
                      <option key={g.id} value={g.id}>{g.name}</option>
                    ))}
                  </select>
                  <select
                    value={bioMemberId}
                    onChange={(e) => setBioMemberId(e.target.value)}
                    className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-xs text-[#CDB4DB]"
                  >
                    <option value="">Select member ({bioMembers.length})...</option>
                    {bioMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.fullName} ({m.memberCode}) · {m.status}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={bioExpiryDate}
                    onChange={(e) => setBioExpiryDate(e.target.value)}
                    className="sm:col-span-2 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-xs text-[#CDB4DB]"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {(['ENABLE', 'SET_EXPIRY', 'BLOCK', 'DELETE'] as const).map((act) => (
                    <button
                      key={act}
                      type="button"
                      disabled={bioBusy || !bioGymId || !bioMemberId}
                      onClick={async () => {
                        setBioBusy(true);
                        try {
                          await bioSaFetch('/sync-member', {
                            method: 'POST',
                            body: JSON.stringify({
                              gymId: bioGymId,
                              memberId: bioMemberId,
                              action: act,
                              endDate: act === 'SET_EXPIRY' ? bioExpiryDate : undefined,
                            }),
                          });
                          toast({ title: `Queued ${act} command`, variant: 'success' });
                          loadTabData();
                        } catch (err) {
                          toast({ title: err instanceof Error ? err.message : 'Command failed', variant: 'error' });
                        } finally {
                          setBioBusy(false);
                        }
                      }}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium disabled:opacity-40 ${
                        act === 'BLOCK' || act === 'DELETE'
                          ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                          : act === 'ENABLE'
                            ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                            : 'border-[#CDB4DB]/[0.12] bg-[#151F35] text-[#CDB4DB]'
                      }`}
                    >
                      {act === 'ENABLE' ? 'Enable / Unblock' : act === 'SET_EXPIRY' ? 'Set Expiry' : act === 'BLOCK' ? 'Block' : 'Delete'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942]">
              <div className="border-b border-[#CDB4DB]/[0.08] px-4 py-3 text-sm font-semibold text-[#CDB4DB]">
                Registered machines ({bioDevices.length})
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#CDB4DB]/[0.08] bg-[#151F35] text-[#8996AD]">
                  <tr>
                    <th className="px-4 py-2.5">Machine</th>
                    <th className="px-4 py-2.5">Gym</th>
                    <th className="px-4 py-2.5">SN</th>
                    <th className="px-4 py-2.5">Brand / Type</th>
                    <th className="px-4 py-2.5">Last Seen</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#CDB4DB]/[0.06]">
                  {bioDevices.length === 0 ? (
                    <tr><td colSpan={6} className="px-4 py-6 text-center text-[#8996AD]">No biometric devices registered yet.</td></tr>
                  ) : bioDevices.map((d) => (
                    <tr key={d.id}>
                      <td className="px-4 py-2.5 font-medium text-[#CDB4DB]">{d.name}</td>
                      <td className="px-4 py-2.5 text-[#8996AD]">{d.gymName || d.gymId}</td>
                      <td className="px-4 py-2.5 font-mono text-[#D1F568]">{d.serialNumber}</td>
                      <td className="px-4 py-2.5 text-[#8996AD]">{d.brand} · {d.connectionType}</td>
                      <td className="px-4 py-2.5 text-[#8996AD] tabular-nums">{d.lastSeenAt ? formatDateTime(d.lastSeenAt) : 'Never'}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await bioSaFetch(`/devices/${d.id}`, { method: 'DELETE' });
                              toast({ title: 'Machine deleted', variant: 'success' });
                              loadTabData();
                            } catch (err) {
                              toast({ title: err instanceof Error ? err.message : 'Delete failed', variant: 'error' });
                            }
                          }}
                          className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-rose-300 hover:bg-rose-500/20"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] overflow-hidden">
              <div className="border-b border-[#CDB4DB]/[0.08] px-4 py-3 text-sm font-semibold text-[#CDB4DB]">
                Recent command queue ({bioCommands.length})
              </div>
              <div className="divide-y divide-[#CDB4DB]/[0.06] max-h-72 overflow-y-auto">
                {bioCommands.length === 0 ? (
                  <p className="px-4 py-5 text-xs text-[#8996AD]">No commands queued yet.</p>
                ) : bioCommands.slice(0, 40).map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-[#CDB4DB] truncate">{c.action} · PIN {c.pin}</p>
                      <p className="font-mono text-[11px] text-[#8996AD] truncate">SN {c.deviceSn} · {formatDateTime(c.createdAt)}</p>
                    </div>
                    <span className="shrink-0 rounded-md border border-[#CDB4DB]/[0.12] bg-[#151F35] px-2 py-0.5 text-[10px] font-semibold text-[#CDB4DB]">
                      {c.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'storage' && storage && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5">
                <p className="text-xs text-[#8996AD]">Neon PostgreSQL Storage</p>
                <p className="mt-1 text-xl font-bold text-[#CDB4DB]">{storage.neon.usedMb} MB / {storage.neon.limitGb} GB ({storage.neon.usedPct}%)</p>
              </div>
              <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5">
                <p className="text-xs text-[#8996AD]">Cloudinary Media Storage</p>
                <p className="mt-1 text-xl font-bold text-[#CDB4DB]">{storage.cloudinary.usedMb} MB / {storage.cloudinary.limitGb} GB ({storage.cloudinary.usedPct}%)</p>
              </div>
            </div>

            {/* Date Range + Gym Filter for Daily Members & Images */}
            <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-4 text-xs">
              <label className="space-y-1">
                <span className="text-[#8996AD] block">From Date</span>
                <input
                  type="date"
                  value={storageFrom}
                  onChange={(e) => setStorageFrom(e.target.value)}
                  className="rounded-lg border border-[#CDB4DB]/[0.12] bg-[#151F35] px-2.5 py-1.5 text-[#CDB4DB]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#8996AD] block">To Date</span>
                <input
                  type="date"
                  value={storageTo}
                  onChange={(e) => setStorageTo(e.target.value)}
                  className="rounded-lg border border-[#CDB4DB]/[0.12] bg-[#151F35] px-2.5 py-1.5 text-[#CDB4DB]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#8996AD] block">Filter Gym</span>
                <select
                  value={storageGymId}
                  onChange={(e) => setStorageGymId(e.target.value)}
                  className="rounded-lg border border-[#CDB4DB]/[0.12] bg-[#151F35] px-2.5 py-1.5 text-[#CDB4DB]"
                >
                  <option value="">All Gyms</option>
                  {gyms.map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </select>
              </label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const today = new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
                    setStorageFrom(today);
                    setStorageTo(today);
                  }}
                  className="rounded-lg border border-[#3985FF]/40 bg-[#3985FF]/15 px-3 py-1.5 font-medium text-[#CDB4DB]"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const toD = new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
                    const fromD = new Date(Date.now() + 330 * 60 * 1000 - 6 * 86400000).toISOString().slice(0, 10);
                    setStorageFrom(fromD);
                    setStorageTo(toD);
                  }}
                  className="rounded-lg border border-[#CDB4DB]/15 bg-[#151F35] px-3 py-1.5 font-medium text-[#CDB4DB]"
                >
                  7 Days
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStorageFrom('');
                    setStorageTo('');
                    setStorageGymId('');
                  }}
                  className="rounded-lg border border-[#CDB4DB]/15 bg-[#151F35] px-3 py-1.5 font-medium text-[#8996AD]"
                >
                  All
                </button>
              </div>
            </div>

            {/* Daily Breakdown */}
            <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-4 space-y-2">
              <p className="text-xs font-semibold text-[#D1F568]">Daily Summary (Members Added &amp; Images Added/Deleted)</p>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#CDB4DB]/[0.08] text-[#8996AD]">
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">New Members</th>
                      <th className="py-2 pr-3">Images Added</th>
                      <th className="py-2">Images Deleted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#CDB4DB]/[0.06]">
                    {(storage.dailySummary || []).map((row: any) => (
                      <tr key={row.date}>
                        <td className="py-2 pr-3 font-mono text-[#CDB4DB]">{row.date}</td>
                        <td className="py-2 pr-3 text-[#D1F568] font-semibold">{row.newMembers}</td>
                        <td className="py-2 pr-3 text-emerald-300 font-semibold">+{row.imagesAdded}</td>
                        <td className="py-2 text-rose-300 font-semibold">-{row.imagesDeleted}</td>
                      </tr>
                    ))}
                    {(storage.dailySummary || []).length === 0 && (
                      <tr><td colSpan={4} className="py-4 text-center text-[#8996AD]">No activity in selected date range.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* New Members Details */}
            <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-4 space-y-2">
              <p className="text-xs font-semibold text-[#CDB4DB]">New Members Added ({(storage.membersAdded || []).length})</p>
              <div className="max-h-72 overflow-y-auto overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#CDB4DB]/[0.08] text-[#8996AD]">
                      <th className="py-2 pr-3">Photo</th>
                      <th className="py-2 pr-3">Member</th>
                      <th className="py-2 pr-3">Phone</th>
                      <th className="py-2 pr-3">Gym</th>
                      <th className="py-2">Added At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#CDB4DB]/[0.06]">
                    {(storage.membersAdded || []).map((m: any) => (
                      <tr key={m.id}>
                        <td className="py-2 pr-3">
                          {m.photoUrl ? (
                            <button type="button" onClick={() => setStoragePreviewImg({ url: m.photoUrl, title: `${m.fullName} (${m.gymName})` })}>
                              <img src={m.photoUrl} alt={m.fullName} className="h-8 w-8 rounded-full object-cover border border-[#CDB4DB]/20" />
                            </button>
                          ) : (
                            <span className="text-[#8996AD]">—</span>
                          )}
                        </td>
                        <td className="py-2 pr-3 font-medium text-[#CDB4DB]">{m.fullName}</td>
                        <td className="py-2 pr-3 text-[#8996AD]">{m.phone}</td>
                        <td className="py-2 pr-3 text-[#8996AD]">{m.gymName} {m.gymCode ? `(${m.gymCode})` : ''}</td>
                        <td className="py-2 text-[#8996AD]">{formatDateTime(m.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Images Added & Deleted */}
            <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-4 space-y-2">
              <p className="text-xs font-semibold text-[#CDB4DB]">Images Added &amp; Deleted Log ({(storage.imageEvents || []).length})</p>
              <div className="max-h-72 overflow-y-auto overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#CDB4DB]/[0.08] text-[#8996AD]">
                      <th className="py-2 pr-3">Preview</th>
                      <th className="py-2 pr-3">Action</th>
                      <th className="py-2 pr-3">Target</th>
                      <th className="py-2 pr-3">Gym</th>
                      <th className="py-2">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#CDB4DB]/[0.06]">
                    {(storage.imageEvents || []).map((ev: any) => (
                      <tr key={ev.id}>
                        <td className="py-2 pr-3">
                          {ev.imageUrl ? (
                            <button type="button" onClick={() => setStoragePreviewImg({ url: ev.imageUrl, title: `${ev.label} (${ev.gymName})` })}>
                              <img src={ev.imageUrl} alt={ev.label} className="h-9 w-12 rounded object-cover border border-[#CDB4DB]/20" />
                            </button>
                          ) : (
                            <span className="text-[#8996AD]">—</span>
                          )}
                        </td>
                        <td className="py-2 pr-3">
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${ev.action === 'added' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}`}>
                            {ev.action}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-[#CDB4DB]">{ev.target} · {ev.label}</td>
                        <td className="py-2 pr-3 text-[#8996AD]">{ev.gymName} {ev.gymCode ? `(${ev.gymCode})` : ''}</td>
                        <td className="py-2 text-[#8996AD]">{formatDateTime(ev.createdAt)}</td>
                      </tr>
                    ))}
                    {(storage.imageEvents || []).length === 0 && (
                      <tr><td colSpan={5} className="py-4 text-center text-[#8996AD]">No image add/delete events recorded yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {storagePreviewImg && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setStoragePreviewImg(null)}>
                <div className="max-w-lg w-full rounded-2xl border border-[#CDB4DB]/20 bg-[#151F35] p-4 space-y-2" onClick={(e) => e.stopPropagation()}>
                  <img src={storagePreviewImg.url} alt={storagePreviewImg.title} className="max-h-[70vh] w-full rounded-xl object-contain" />
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#CDB4DB] font-medium">{storagePreviewImg.title}</span>
                    <button type="button" onClick={() => setStoragePreviewImg(null)} className="rounded-lg border border-[#CDB4DB]/20 px-3 py-1 text-[#8996AD]">Close</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'passwords' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-4 text-xs">
              <div>
                <h2 className="text-sm font-semibold text-[#CDB4DB]">All Passwords (Owners, Staff &amp; Trainers)</h2>
                <p className="text-[#8996AD]">View or change login passwords for any gym owner, branch manager, receptionist, or trainer.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  placeholder="Search name, email, gym..."
                  value={passwordSearch}
                  onChange={(e) => setPasswordSearch(e.target.value)}
                  className="rounded-lg border border-[#CDB4DB]/15 bg-[#0A1020] px-3 py-1.5 text-xs text-[#CDB4DB]"
                />
                <select
                  value={passwordGymFilter}
                  onChange={(e) => setPasswordGymFilter(e.target.value)}
                  className="rounded-lg border border-[#CDB4DB]/15 bg-[#0A1020] px-2.5 py-1.5 text-xs text-[#CDB4DB]"
                >
                  <option value="">All Gyms</option>
                  {gyms.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
                <select
                  value={passwordRoleFilter}
                  onChange={(e) => setPasswordRoleFilter(e.target.value)}
                  className="rounded-lg border border-[#CDB4DB]/15 bg-[#0A1020] px-2.5 py-1.5 text-xs text-[#CDB4DB]"
                >
                  <option value="">All Roles</option>
                  <option value="GYM_OWNER">Gym Owner</option>
                  <option value="BRANCH_MANAGER">Branch Manager</option>
                  <option value="RECEPTIONIST">Receptionist</option>
                  <option value="TRAINER">Trainer</option>
                  <option value="ACCOUNTANT">Accountant</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#CDB4DB]/[0.08] bg-[#151F35] text-[#8996AD]">
                  <tr>
                    <th className="px-4 py-3">Gym</th>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Password</th>
                    <th className="px-4 py-3 text-right">Change Password</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#CDB4DB]/[0.06]">
                  {passwordUsers
                    .filter((u) => {
                      if (passwordGymFilter && u.gymId !== passwordGymFilter) return false;
                      if (passwordRoleFilter && u.role !== passwordRoleFilter) return false;
                      if (passwordSearch.trim()) {
                        const q = passwordSearch.toLowerCase();
                        return (
                          String(u.fullName || '').toLowerCase().includes(q) ||
                          String(u.email || '').toLowerCase().includes(q) ||
                          String(u.gymName || '').toLowerCase().includes(q)
                        );
                      }
                      return true;
                    })
                    .map((u) => (
                      <tr key={u.id}>
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#CDB4DB]">{u.gymName}</p>
                          {u.gymCode && <p className="text-[11px] text-[#8996AD]">Code: {u.gymCode}</p>}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#CDB4DB]">{u.fullName}</p>
                          <p className="text-[11px] text-[#8996AD]">{u.email}</p>
                        </td>
                        <td className="px-4 py-3 text-[#8996AD]">{String(u.role || '').replace('_', ' ')}</td>
                        <td className="px-4 py-3">
                          {u.password ? (
                            <div className="inline-flex items-center gap-1.5">
                              <code className="rounded bg-[#0A1020] px-2 py-0.5 text-xs text-[#CDB4DB]">
                                {revealedSaPasswords[u.id] ? u.password : '••••••••'}
                              </code>
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedSaPasswords((prev) => ({ ...prev, [u.id]: !prev[u.id] }))
                                }
                                className="rounded p-1 text-[#8996AD] hover:text-[#CDB4DB]"
                                title={revealedSaPasswords[u.id] ? 'Hide' : 'Show'}
                              >
                                {revealedSaPasswords[u.id] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(u.password);
                                  toast({ title: 'Password copied', variant: 'success' });
                                }}
                                className="rounded p-1 text-[#8996AD] hover:text-[#CDB4DB]"
                                title="Copy"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-[#8996AD]">Not recorded yet</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {editingPwUserId === u.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <input
                                type="text"
                                minLength={6}
                                value={editingPwValue}
                                onChange={(e) => setEditingPwValue(e.target.value)}
                                placeholder="New password (6+ chars)"
                                className="w-40 rounded-lg border border-[#CDB4DB]/20 bg-[#0A1020] px-2.5 py-1 text-xs text-[#CDB4DB]"
                              />
                              <button
                                type="button"
                                disabled={savingSaPw || editingPwValue.length < 6}
                                onClick={async () => {
                                  setSavingSaPw(true);
                                  try {
                                    const res = await saFetch<{ password: string }>(`/passwords/${u.id}`, {
                                      method: 'PATCH',
                                      body: JSON.stringify({ password: editingPwValue }),
                                    });
                                    setPasswordUsers((prev) =>
                                      prev.map((row) =>
                                        row.id === u.id ? { ...row, password: res.password } : row
                                      )
                                    );
                                    toast({ title: `Password updated for ${u.fullName}`, variant: 'success' });
                                    setEditingPwUserId(null);
                                    setEditingPwValue('');
                                  } catch (err) {
                                    toast({
                                      title: err instanceof Error ? err.message : 'Failed to update password',
                                      variant: 'error',
                                    });
                                  } finally {
                                    setSavingSaPw(false);
                                  }
                                }}
                                className="rounded-lg bg-[#D1F568] px-2.5 py-1 text-xs font-medium text-[#0A1020] disabled:opacity-50"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPwUserId(null);
                                  setEditingPwValue('');
                                }}
                                className="rounded-lg border border-[#CDB4DB]/15 px-2 py-1 text-xs text-[#8996AD]"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPwUserId(u.id);
                                setEditingPwValue('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/15 bg-[#151F35] px-2.5 py-1 text-xs font-medium text-[#CDB4DB] hover:border-[#3985FF]/50"
                            >
                              <KeyRound className="h-3 w-3" />
                              <span>Change</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'locks' && (
          <div className="space-y-6">
            {/* Section 1: Gym Locks, 10-Day Free Trial & Plan Categories (Monthly / Quarterly / Annual / Custom) */}
            <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#CDB4DB]">Gym Locks, 10-Day Free Trial &amp; Plans</h2>
                  <p className="text-xs text-[#8996AD]">
                    Every new gym starts with a 10-day Free Trial, then locks automatically (showing admin contact 6398743132). Select 1, multiple, or All gyms to apply plans or lock/unlock.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 rounded-lg border border-[#CDB4DB]/15 bg-[#151F35] px-3 py-1.5 text-xs text-[#CDB4DB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lockGyms.length > 0 && selectedLockGymIds.length === lockGyms.length}
                    onChange={(e) =>
                      setSelectedLockGymIds(e.target.checked ? lockGyms.map((x) => x.gymId) : [])
                    }
                  />
                  <span>Select All ({selectedLockGymIds.length}/{lockGyms.length})</span>
                </label>
              </div>

              {selectedLockGymIds.length > 0 && (
                <div className="rounded-xl border border-[#D1F568]/30 bg-[#0A1020]/80 p-3 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#D1F568]">
                      Bulk Apply to {selectedLockGymIds.length} Selected Gym(s)
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await Promise.all(
                            selectedLockGymIds.map((gid) =>
                              saFetch(`/locks/${gid}`, {
                                method: 'PUT',
                                body: JSON.stringify({ isManuallyLocked: true, accessStatus: 'LOCKED' }),
                              })
                            )
                          );
                          const lRes = await saFetch<{ gyms: any[] }>('/locks');
                          setLockGyms(lRes.gyms || []);
                          toast({ title: `Locked ${selectedLockGymIds.length} gym(s)`, variant: 'success' });
                        }}
                        className="rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white"
                      >
                        Lock Selected
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await Promise.all(
                            selectedLockGymIds.map((gid) =>
                              saFetch(`/locks/${gid}`, {
                                method: 'PUT',
                                body: JSON.stringify({ isManuallyLocked: false }),
                              })
                            )
                          );
                          const lRes = await saFetch<{ gyms: any[] }>('/locks');
                          setLockGyms(lRes.gyms || []);
                          toast({ title: `Unlocked ${selectedLockGymIds.length} gym(s)`, variant: 'success' });
                        }}
                        className="rounded-lg bg-[#D1F568] px-2.5 py-1 font-semibold text-[#0A1020]"
                      >
                        Unlock Selected
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-6">
                    <select
                      value={bulkPlanForm.planCategory}
                      onChange={(e) => {
                        const cat = e.target.value;
                        const now = new Date();
                        const daysMap: Record<string, number> = {
                          '10-Day Free Trial': 10,
                          Monthly: 30,
                          Quarterly: 90,
                          'Half-Yearly': 180,
                          Annual: 365,
                        };
                        if (daysMap[cat]) {
                          const end = new Date(now.getTime() + daysMap[cat] * 24 * 60 * 60 * 1000);
                          setBulkPlanForm((p) => ({
                            ...p,
                            planCategory: cat,
                            planName: cat,
                            planStartsAt: now.toISOString().slice(0, 10),
                            planEndsAt: end.toISOString().slice(0, 10),
                          }));
                        } else {
                          setBulkPlanForm((p) => ({ ...p, planCategory: 'Custom' }));
                        }
                      }}
                      className="rounded-lg border border-[#CDB4DB]/15 bg-[#151F35] px-2 py-1 text-[#CDB4DB]"
                    >
                      <option value="10-Day Free Trial">10-Day Free Trial</option>
                      <option value="Monthly">Monthly (30d)</option>
                      <option value="Quarterly">Quarterly (90d)</option>
                      <option value="Half-Yearly">Half-Yearly (180d)</option>
                      <option value="Annual">Annual (365d)</option>
                      <option value="Custom">Custom</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Plan Name"
                      value={bulkPlanForm.planName}
                      onChange={(e) => setBulkPlanForm((p) => ({ ...p, planName: e.target.value }))}
                      className="rounded-lg border border-[#CDB4DB]/15 bg-[#151F35] px-2 py-1 text-[#CDB4DB]"
                    />
                    <input
                      type="date"
                      value={bulkPlanForm.planStartsAt}
                      onChange={(e) => setBulkPlanForm((p) => ({ ...p, planStartsAt: e.target.value }))}
                      className="rounded-lg border border-[#CDB4DB]/15 bg-[#151F35] px-2 py-1 text-[#CDB4DB]"
                    />
                    <input
                      type="date"
                      value={bulkPlanForm.planEndsAt}
                      onChange={(e) => setBulkPlanForm((p) => ({ ...p, planEndsAt: e.target.value }))}
                      className="rounded-lg border border-[#CDB4DB]/15 bg-[#151F35] px-2 py-1 text-[#CDB4DB]"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const isTrial = bulkPlanForm.planCategory === '10-Day Free Trial';
                        await Promise.all(
                          selectedLockGymIds.map((gid) =>
                            saFetch(`/locks/${gid}`, {
                              method: 'PUT',
                              body: JSON.stringify({
                                accessStatus: isTrial ? 'TRIAL' : 'ACTIVE_PLAN',
                                isManuallyLocked: false,
                                planName: bulkPlanForm.planName || null,
                                planStartsAt: bulkPlanForm.planStartsAt ? new Date(bulkPlanForm.planStartsAt).toISOString() : null,
                                planEndsAt: bulkPlanForm.planEndsAt ? new Date(`${bulkPlanForm.planEndsAt}T23:59:59Z`).toISOString() : null,
                                ...(isTrial && bulkPlanForm.planEndsAt ? { trialEndsAt: new Date(`${bulkPlanForm.planEndsAt}T23:59:59Z`).toISOString() } : {}),
                              }),
                            })
                          )
                        );
                        const lRes = await saFetch<{ gyms: any[] }>('/locks');
                        setLockGyms(lRes.gyms || []);
                        toast({ title: `Applied plan to ${selectedLockGymIds.length} gym(s)`, variant: 'success' });
                      }}
                      className="sm:col-span-2 rounded-lg bg-[#D1F568] px-3 py-1 font-semibold text-[#0A1020]"
                    >
                      Apply Plan to Selected
                    </button>
                  </div>
                </div>
              )}
              <div className="space-y-3">
                {lockGyms.map((g) => {
                  const rec = g.access?.record || {};
                  const toLocalDt = (iso?: string | null) => {
                    if (!iso) return '';
                    const d = new Date(iso);
                    const off = d.getTimezoneOffset() * 60000;
                    return new Date(d.getTime() - off).toISOString().slice(0, 16);
                  };
                  const draft = lockDrafts[g.gymId] || {
                    planCategory: 'Custom',
                    planName: rec.planName || '',
                    planStartsAt: rec.planStartsAt ? rec.planStartsAt.slice(0, 10) : '',
                    planEndsAt: rec.planEndsAt ? rec.planEndsAt.slice(0, 10) : '',
                    unlockFrom: rec.unlockFrom ? rec.unlockFrom.slice(0, 10) : '',
                    unlockUntil: rec.unlockUntil ? rec.unlockUntil.slice(0, 10) : '',
                    maintenanceEnabled: Boolean(rec.maintenanceEnabled),
                    maintenanceFrom: toLocalDt(rec.maintenanceFrom),
                    maintenanceUntil: toLocalDt(rec.maintenanceUntil),
                    maintenanceMessage: rec.maintenanceMessage || '',
                  };
                  const setField = (patch: Record<string, any>) =>
                    setLockDrafts((prev) => ({ ...prev, [g.gymId]: { ...draft, ...patch } }));

                  const applyPlanCategory = (cat: string) => {
                    const now = new Date();
                    const startStr = now.toISOString().slice(0, 10);
                    const daysMap: Record<string, number> = {
                      '10-Day Free Trial': 10,
                      Monthly: 30,
                      Quarterly: 90,
                      'Half-Yearly': 180,
                      Annual: 365,
                    };
                    if (daysMap[cat]) {
                      const end = new Date(now.getTime() + daysMap[cat] * 24 * 60 * 60 * 1000);
                      setField({
                        planCategory: cat,
                        planName: cat,
                        planStartsAt: startStr,
                        planEndsAt: end.toISOString().slice(0, 10),
                      });
                    } else {
                      setField({ planCategory: 'Custom' });
                    }
                  };

                  return (
                    <div key={g.gymId} className="rounded-xl border border-[#CDB4DB]/[0.1] bg-[#151F35] p-4 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={selectedLockGymIds.includes(g.gymId)}
                            onChange={(e) =>
                              setSelectedLockGymIds((prev) =>
                                e.target.checked ? [...prev, g.gymId] : prev.filter((id) => id !== g.gymId)
                              )
                            }
                            className="mt-1"
                          />
                          <div>
                            <p className="text-sm font-semibold text-[#CDB4DB]">
                              {g.gymName} {g.gymCode ? <span className="text-[11px] text-[#8996AD]">({g.gymCode})</span> : null}
                            </p>
                            <p className="text-[#8996AD]">
                              Status:{' '}
                              <span className={g.access?.locked ? 'text-rose-300 font-semibold' : 'text-[#D1F568] font-semibold'}>
                                {g.access?.status} {g.access?.locked ? '(LOCKED)' : `(${g.access?.daysRemaining}d left)`}
                              </span>
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const nextLocked = !g.access?.locked;
                            const res = await saFetch<{ access: any; maintenance: any }>(`/locks/${g.gymId}`, {
                              method: 'PUT',
                              body: JSON.stringify({
                                isManuallyLocked: nextLocked,
                                accessStatus: nextLocked ? 'LOCKED' : rec.planEndsAt ? 'ACTIVE_PLAN' : 'TRIAL',
                              }),
                            });
                            setLockGyms((prev) =>
                              prev.map((x) => (x.gymId === g.gymId ? { ...x, access: res.access, maintenance: res.maintenance } : x))
                            );
                            toast({ title: nextLocked ? 'Dashboard locked' : 'Dashboard unlocked', variant: 'success' });
                          }}
                          className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold ${
                            g.access?.locked ? 'bg-[#D1F568] text-[#0A1020]' : 'bg-rose-600 text-white'
                          }`}
                        >
                          {g.access?.locked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                          <span>{g.access?.locked ? 'Unlock Now' : 'Lock Now'}</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-6">
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-[#8996AD]">Plan Category</span>
                          <select
                            value={draft.planCategory}
                            onChange={(e) => applyPlanCategory(e.target.value)}
                            className="w-full rounded-lg border border-[#CDB4DB]/15 bg-[#0A1020] px-2 py-1.5 text-[#CDB4DB]"
                          >
                            <option value="10-Day Free Trial">10-Day Free Trial</option>
                            <option value="Monthly">Monthly (30d)</option>
                            <option value="Quarterly">Quarterly (90d)</option>
                            <option value="Half-Yearly">Half-Yearly (180d)</option>
                            <option value="Annual">Annual (365d)</option>
                            <option value="Custom">Custom</option>
                          </select>
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-[#8996AD]">Plan Name</span>
                          <input
                            type="text"
                            placeholder="Custom Plan Name"
                            value={draft.planName}
                            onChange={(e) => setField({ planName: e.target.value })}
                            className="w-full rounded-lg border border-[#CDB4DB]/15 bg-[#0A1020] px-2.5 py-1.5 text-[#CDB4DB]"
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-[#8996AD]">Plan Start</span>
                          <input
                            type="date"
                            value={draft.planStartsAt}
                            onChange={(e) => setField({ planStartsAt: e.target.value })}
                            className="w-full rounded-lg border border-[#CDB4DB]/15 bg-[#0A1020] px-2 py-1 text-[#CDB4DB]"
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-[#8996AD]">Plan End</span>
                          <input
                            type="date"
                            value={draft.planEndsAt}
                            onChange={(e) => setField({ planEndsAt: e.target.value })}
                            className="w-full rounded-lg border border-[#CDB4DB]/15 bg-[#0A1020] px-2 py-1 text-[#CDB4DB]"
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-[#8996AD]">Unlock From</span>
                          <input
                            type="date"
                            value={draft.unlockFrom}
                            onChange={(e) => setField({ unlockFrom: e.target.value })}
                            className="w-full rounded-lg border border-[#CDB4DB]/15 bg-[#0A1020] px-2 py-1 text-[#CDB4DB]"
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-[#8996AD]">Unlock Until</span>
                          <input
                            type="date"
                            value={draft.unlockUntil}
                            onChange={(e) => setField({ unlockUntil: e.target.value })}
                            className="w-full rounded-lg border border-[#CDB4DB]/15 bg-[#0A1020] px-2 py-1 text-[#CDB4DB]"
                          />
                        </label>
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={async () => {
                            const hasPlan = Boolean(draft.planEndsAt);
                            const isTrialCat = draft.planCategory === '10-Day Free Trial';
                            const res = await saFetch<{ access: any; maintenance: any }>(`/locks/${g.gymId}`, {
                              method: 'PUT',
                              body: JSON.stringify({
                                accessStatus: isTrialCat ? 'TRIAL' : hasPlan ? 'ACTIVE_PLAN' : rec.accessStatus === 'LOCKED' ? 'LOCKED' : 'TRIAL',
                                isManuallyLocked: false,
                                planName: draft.planName || null,
                                planStartsAt: draft.planStartsAt ? new Date(draft.planStartsAt).toISOString() : null,
                                planEndsAt: draft.planEndsAt ? new Date(`${draft.planEndsAt}T23:59:59Z`).toISOString() : null,
                                ...(isTrialCat && draft.planEndsAt ? { trialEndsAt: new Date(`${draft.planEndsAt}T23:59:59Z`).toISOString() } : {}),
                                unlockFrom: draft.unlockFrom ? new Date(draft.unlockFrom).toISOString() : null,
                                unlockUntil: draft.unlockUntil ? new Date(`${draft.unlockUntil}T23:59:59Z`).toISOString() : null,
                              }),
                            });
                            setLockGyms((prev) =>
                              prev.map((x) => (x.gymId === g.gymId ? { ...x, access: res.access, maintenance: res.maintenance } : x))
                            );
                            toast({ title: `Saved plan & lock for ${g.gymName}`, variant: 'success' });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#D1F568] px-3 py-1.5 font-semibold text-[#0A1020]"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>Save Lock / Plan</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Section 2: Separate Website Maintenance Mode (Coming Soon) */}
            <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#CDB4DB]">Website Maintenance Mode (Separate Control)</h2>
                  <p className="text-xs text-[#8996AD]">
                    Select 1, multiple, or All websites to show a &quot;Coming Soon / Under Maintenance&quot; screen without affecting dashboard trial or plan.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 rounded-lg border border-[#CDB4DB]/15 bg-[#151F35] px-3 py-1.5 text-xs text-[#CDB4DB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lockGyms.length > 0 && selectedMaintGymIds.length === lockGyms.length}
                    onChange={(e) =>
                      setSelectedMaintGymIds(e.target.checked ? lockGyms.map((x) => x.gymId) : [])
                    }
                  />
                  <span>Select All ({selectedMaintGymIds.length}/{lockGyms.length})</span>
                </label>
              </div>

              {selectedMaintGymIds.length > 0 && (
                <div className="rounded-xl border border-[#3985FF]/40 bg-[#0A1020]/80 p-3 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#3985FF]">
                      Bulk Website Maintenance for {selectedMaintGymIds.length} Selected Site(s)
                    </span>
                    <label className="flex items-center gap-2 text-[#CDB4DB]">
                      <input
                        type="checkbox"
                        checked={bulkMaintForm.maintenanceEnabled}
                        onChange={(e) =>
                          setBulkMaintForm((p) => ({ ...p, maintenanceEnabled: e.target.checked }))
                        }
                      />
                      <span>Maintenance ON</span>
                    </label>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                    <select
                      value={bulkMaintForm.maintenanceTarget}
                      onChange={(e) =>
                        setBulkMaintForm((p) => ({
                          ...p,
                          maintenanceTarget: e.target.value as 'WEBSITE' | 'ADMIN' | 'BOTH',
                        }))
                      }
                      className="rounded-lg border border-[#CDB4DB]/15 bg-[#151F35] px-2 py-1 text-[#CDB4DB]"
                    >
                      <option value="WEBSITE">Public Website Only</option>
                      <option value="ADMIN">Admin Panel Only</option>
                      <option value="BOTH">Both Website &amp; Admin</option>
                    </select>
                    <input
                      type="datetime-local"
                      value={bulkMaintForm.maintenanceFrom}
                      onChange={(e) =>
                        setBulkMaintForm((p) => ({ ...p, maintenanceFrom: e.target.value }))
                      }
                      className="rounded-lg border border-[#CDB4DB]/15 bg-[#151F35] px-2 py-1 text-[#CDB4DB]"
                    />
                    <input
                      type="datetime-local"
                      value={bulkMaintForm.maintenanceUntil}
                      onChange={(e) =>
                        setBulkMaintForm((p) => ({ ...p, maintenanceUntil: e.target.value }))
                      }
                      className="rounded-lg border border-[#CDB4DB]/15 bg-[#151F35] px-2 py-1 text-[#CDB4DB]"
                    />
                    <input
                      type="text"
                      placeholder="Maintenance / Coming Soon message"
                      value={bulkMaintForm.maintenanceMessage}
                      onChange={(e) =>
                        setBulkMaintForm((p) => ({ ...p, maintenanceMessage: e.target.value }))
                      }
                      className="rounded-lg border border-[#CDB4DB]/15 bg-[#151F35] px-2 py-1 text-[#CDB4DB]"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await Promise.all(
                          selectedMaintGymIds.map((gid) =>
                            saFetch(`/locks/${gid}`, {
                              method: 'PUT',
                              body: JSON.stringify({
                                maintenanceEnabled: bulkMaintForm.maintenanceEnabled,
                                maintenanceTarget: bulkMaintForm.maintenanceTarget,
                                maintenanceFrom: bulkMaintForm.maintenanceFrom
                                  ? new Date(bulkMaintForm.maintenanceFrom).toISOString()
                                  : null,
                                maintenanceUntil: bulkMaintForm.maintenanceUntil
                                  ? new Date(bulkMaintForm.maintenanceUntil).toISOString()
                                  : null,
                                maintenanceMessage: bulkMaintForm.maintenanceMessage || null,
                              }),
                            })
                          )
                        );
                        const lRes = await saFetch<{ gyms: any[] }>('/locks');
                        setLockGyms(lRes.gyms || []);
                        toast({
                          title: `Updated maintenance for ${selectedMaintGymIds.length} website(s)`,
                          variant: 'success',
                        });
                      }}
                      className="rounded-lg bg-[#3985FF] px-3 py-1 font-semibold text-white"
                    >
                      Apply Maintenance to Selected
                    </button>
                  </div>
                </div>
              )}
              <div className="space-y-3">
                {lockGyms.map((g) => {
                  const rec = g.access?.record || {};
                  const toLocalDt = (iso?: string | null) => {
                    if (!iso) return '';
                    const d = new Date(iso);
                    const off = d.getTimezoneOffset() * 60000;
                    return new Date(d.getTime() - off).toISOString().slice(0, 16);
                  };
                  const draft = lockDrafts[g.gymId] || {
                    maintenanceEnabled: Boolean(rec.maintenanceEnabled),
                    maintenanceTarget: (rec.maintenanceTarget as 'WEBSITE' | 'ADMIN' | 'BOTH') || 'WEBSITE',
                    maintenanceFrom: toLocalDt(rec.maintenanceFrom),
                    maintenanceUntil: toLocalDt(rec.maintenanceUntil),
                    maintenanceMessage: rec.maintenanceMessage || '',
                  };
                  const setField = (patch: Record<string, any>) =>
                    setLockDrafts((prev) => ({ ...prev, [g.gymId]: { ...draft, ...patch } }));

                  return (
                    <div key={`maint-${g.gymId}`} className="rounded-xl border border-[#CDB4DB]/[0.1] bg-[#151F35] p-4 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-sm font-semibold text-[#CDB4DB] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedMaintGymIds.includes(g.gymId)}
                            onChange={(e) =>
                              setSelectedMaintGymIds((prev) =>
                                e.target.checked ? [...prev, g.gymId] : prev.filter((id) => id !== g.gymId)
                              )
                            }
                          />
                          <span>{g.gymName}</span>
                        </label>
                        <label className="flex items-center gap-2 text-[#CDB4DB] font-medium">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.maintenanceEnabled)}
                            onChange={(e) => setField({ maintenanceEnabled: e.target.checked })}
                          />
                          <span>Enable Maintenance (Coming Soon)</span>
                        </label>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-[#8996AD]">Apply Maintenance To</span>
                          <select
                            value={draft.maintenanceTarget || 'WEBSITE'}
                            onChange={(e) => setField({ maintenanceTarget: e.target.value })}
                            className="w-full rounded-lg border border-[#CDB4DB]/15 bg-[#0A1020] px-2 py-1.5 text-[#CDB4DB]"
                          >
                            <option value="WEBSITE">Public Website Only</option>
                            <option value="ADMIN">Admin Panel Only</option>
                            <option value="BOTH">Both Website &amp; Admin</option>
                          </select>
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-[#8996AD]">Maintenance From</span>
                          <input
                            type="datetime-local"
                            value={draft.maintenanceFrom || ''}
                            onChange={(e) => setField({ maintenanceFrom: e.target.value })}
                            className="w-full rounded-lg border border-[#CDB4DB]/15 bg-[#0A1020] px-2 py-1.5 text-[#CDB4DB]"
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-[#8996AD]">Maintenance Until</span>
                          <input
                            type="datetime-local"
                            value={draft.maintenanceUntil || ''}
                            onChange={(e) => setField({ maintenanceUntil: e.target.value })}
                            className="w-full rounded-lg border border-[#CDB4DB]/15 bg-[#0A1020] px-2 py-1.5 text-[#CDB4DB]"
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-[#8996AD]">Coming Soon Message</span>
                          <input
                            type="text"
                            placeholder="e.g. Sorry for the inconvenience..."
                            value={draft.maintenanceMessage || ''}
                            onChange={(e) => setField({ maintenanceMessage: e.target.value })}
                            className="w-full rounded-lg border border-[#CDB4DB]/15 bg-[#0A1020] px-2.5 py-1.5 text-[#CDB4DB]"
                          />
                        </label>
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await saFetch<{ access: any; maintenance: any }>(`/locks/${g.gymId}`, {
                              method: 'PUT',
                              body: JSON.stringify({
                                maintenanceEnabled: Boolean(draft.maintenanceEnabled),
                                maintenanceTarget: draft.maintenanceTarget || 'WEBSITE',
                                maintenanceFrom: draft.maintenanceFrom ? new Date(draft.maintenanceFrom).toISOString() : null,
                                maintenanceUntil: draft.maintenanceUntil ? new Date(draft.maintenanceUntil).toISOString() : null,
                                maintenanceMessage: draft.maintenanceMessage || null,
                              }),
                            });
                            setLockGyms((prev) =>
                              prev.map((x) => (x.gymId === g.gymId ? { ...x, access: res.access, maintenance: res.maintenance } : x))
                            );
                            toast({ title: `Saved maintenance settings for ${g.gymName}`, variant: 'success' });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#3985FF] px-3 py-1.5 font-semibold text-white"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>Save Maintenance</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-[#CDB4DB]">Website Recycle Bin (Max 3 per 6-digit code)</h2>
                <p className="text-xs text-[#8996AD]">
                  When an owner switches templates (after Super Admin approval), the previous site moves here. Permanently delete to free up a slot.
                </p>
              </div>
              {websiteArchives.length === 0 ? (
                <p className="text-xs text-[#8996AD]">No archived websites in Recycle Bin.</p>
              ) : (
                <div className="space-y-2">
                  {websiteArchives.map((a) => (
                    <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#CDB4DB]/10 bg-[#151F35] px-4 py-3 text-xs">
                      <div>
                        <p className="font-semibold text-[#CDB4DB]">
                          {a.gymName} · Template: {a.templateId} · Code: {a.gymCode}
                        </p>
                        <p className="text-[#8996AD]">Archived {formatDateTime(a.archivedAt)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await saFetch(`/website-recycle-bin/${a.id}`, { method: 'DELETE' });
                          setWebsiteArchives((prev) => prev.filter((x) => x.id !== a.id));
                          toast({ title: 'Archived website permanently deleted', variant: 'success' });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 font-medium text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete Permanently</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'problems' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-4 text-xs">
              <div>
                <h2 className="text-sm font-semibold text-[#CDB4DB]">Platform Problems &amp; Incidents</h2>
                <p className="text-[#8996AD]">Tracks backend, database, deploy, email, storage &amp; owner issues until resolved.</p>
              </div>
              <div className="flex gap-1.5">
                {(['open', 'resolved', 'all'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setProblemFilter(st)}
                    className={`rounded-lg px-3 py-1.5 capitalize font-medium ${
                      problemFilter === st ? 'bg-[#D1F568] text-[#0A1020]' : 'border border-[#CDB4DB]/15 bg-[#151F35] text-[#CDB4DB]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {problems.map((p) => (
                <div key={p.id} className="rounded-2xl border border-[#CDB4DB]/[0.1] bg-[#1B2942] p-4 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          p.severity === 'critical'
                            ? 'bg-rose-500/20 text-rose-300'
                            : p.severity === 'high'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-sky-500/20 text-sky-300'
                        }`}>
                          {p.severity}
                        </span>
                        <span className="rounded-full bg-[#151F35] px-2 py-0.5 text-[10px] uppercase text-[#8996AD]">{p.category}</span>
                        <span className="font-semibold text-[#CDB4DB] text-sm">{p.title}</span>
                        {p.occurrenceCount > 1 && (
                          <span className="rounded-full bg-[#3985FF]/20 px-2 py-0.5 text-[10px] text-[#3985FF]">{p.occurrenceCount}x</span>
                        )}
                      </div>
                      <p className="text-[#8996AD]">{p.details}</p>
                      <p className="text-[11px] text-[#8996AD]">
                        Scope: {p.gymName || 'Platform'} · Last seen: {formatDateTime(p.lastSeenAt)}
                        {p.status === 'resolved' && p.resolvedAt ? ` · Resolved by ${p.resolvedBy} at ${formatDateTime(p.resolvedAt)}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(p.copyMessage || `${p.title}\n${p.details}`);
                          toast({ title: 'Problem message copied', variant: 'success' });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/15 bg-[#151F35] px-2.5 py-1.5 text-[#CDB4DB] hover:border-[#3985FF]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Message</span>
                      </button>
                      {p.status === 'open' ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await saFetch(`/problems/${p.id}/resolve`, { method: 'POST' });
                            toast({ title: 'Marked as resolved', variant: 'success' });
                            loadTabData();
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-1.5 font-semibold text-emerald-300"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Resolve</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            await saFetch(`/problems/${p.id}/reopen`, { method: 'POST' });
                            toast({ title: 'Reopened problem', variant: 'info' });
                            loadTabData();
                          }}
                          className="rounded-lg border border-amber-500/30 bg-amber-500/15 px-2.5 py-1.5 text-amber-300"
                        >
                          Reopen
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {problems.length === 0 && (
                <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-8 text-center text-xs text-[#8996AD]">
                  No {problemFilter === 'all' ? '' : problemFilter} problems recorded.
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'backups' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={async () => {
                  await saFetch('/backups/run', { method: 'POST' });
                  toast({ title: 'Platform backup created', variant: 'success' });
                  loadTabData();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#D1F568] px-4 py-2 text-xs font-semibold text-[#0A1020]"
              >
                <Database className="h-4 w-4" />
                <span>Backup platform now</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setReauthAction({
                    label: 'Download Combined Backup (All Gyms)',
                    run: async () => {
                      const t = sessionStorage.getItem(SA_TOKEN_KEY);
                      const res = await fetch('/api/superadmin/backups/combined/download', {
                        headers: t ? { Authorization: `Bearer ${t}` } : {},
                      });
                      if (!res.ok) throw new Error('Combined backup download failed');
                      const blob = await res.blob();
                      const u = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = u;
                      a.download = `gym-os-combined-backup-${new Date().toISOString().slice(0, 10)}.json`;
                      a.click();
                      URL.revokeObjectURL(u);
                      toast({ title: 'Combined backup downloaded', variant: 'success' });
                    },
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#3985FF]/50 bg-[#3985FF]/15 px-4 py-2 text-xs font-semibold text-[#CDB4DB] hover:bg-[#3985FF]/25"
              >
                <Database className="h-4 w-4 text-[#3985FF]" />
                <span>Download Combined Backup (1-Click)</span>
              </button>
            </div>
            <div className="divide-y divide-[#CDB4DB]/[0.06] rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942]">
              {backups.map((b) => (
                <div key={b.filename} className="flex items-center justify-between px-4 py-3 text-xs">
                  <div>
                    <p className="font-mono text-[#CDB4DB]">{b.filename}</p>
                    <p className="text-[#8996AD]">{b.reason} · {(b.sizeBytes / 1024).toFixed(1)} KB · {formatDateTime(b.createdAt)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setReauthAction({
                        label: `Download ${b.filename}`,
                        run: async () => {
                          const t = sessionStorage.getItem(SA_TOKEN_KEY);
                          const res = await fetch(`/api/superadmin/backups/${encodeURIComponent(b.filename)}/download`, {
                            headers: t ? { Authorization: `Bearer ${t}` } : {},
                          });
                          const blob = await res.blob();
                          const u = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = u;
                          a.download = b.filename;
                          a.click();
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.1] px-2.5 py-1"
                  >
                    <Download className="h-3 w-3" />
                    <span>Download</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'mail' && mailData && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-4 text-xs">
              <span>Used today: <strong>{mailData.quota.usedToday} / {mailData.quota.dailyQuota}</strong> · Retention: {mailData.retentionDays}d (Purge cycle: {mailData.purgeCycleDays}d)</span>
              <button
                type="button"
                onClick={async () => {
                  const r = await saFetch<{ deletedCount: number }>('/mail-logs/purge', { method: 'POST' });
                  toast({ title: `Purged ${r.deletedCount} expired mail log(s)`, variant: 'success' });
                  loadTabData();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-amber-300"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Purge old mail logs</span>
              </button>
            </div>
            <div className="divide-y divide-[#CDB4DB]/[0.06] rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942]">
              {(mailData.logs || []).map((m: any) => (
                <div key={m.id} className="px-4 py-2.5 text-xs flex justify-between">
                  <div>
                    <p className="font-medium text-[#CDB4DB]">{m.recipient} — {m.subject}</p>
                    <p className="text-[#8996AD]">{m.type} · {m.status} {m.errorReason ? `· ${m.errorReason}` : ''}</p>
                  </div>
                  <span className="text-[#8996AD] tabular-nums">{formatDateTime(m.sentAt)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'audit' && (
          <div className="divide-y divide-[#CDB4DB]/[0.06] rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942]">
            {auditLogs.map((a) => (
              <div key={a.id} className="px-4 py-3 text-xs flex justify-between">
                <div>
                  <p className="font-medium text-[#CDB4DB]">{a.action}</p>
                  <p className="text-[#8996AD]">{a.actorEmail} · IP {a.ip}</p>
                </div>
                <span className="text-[#8996AD] tabular-nums">{formatDateTime(a.createdAt)}</span>
              </div>
            ))}
          </div>
        )}

        {tab === 'settings' && platformSettings && (
          <div className="space-y-4 max-w-2xl">
            <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[#CDB4DB]">TOTP 2FA Security</h2>
              {adminUser.totpEnabled ? (
                <p className="text-xs text-[#D1F568]">2FA Authenticator is ENABLED.</p>
              ) : (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={async () => setSetup2faData(await saFetch('/auth/setup-2fa', { method: 'POST' }))}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#ffc8dd] px-3.5 py-2 text-xs font-semibold text-[#0A1020]"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>Setup TOTP 2FA</span>
                  </button>
                  {setup2faData && (
                    <div className="rounded-xl bg-[#0A1020] p-3 text-xs space-y-2">
                      <p>Secret: <code className="text-[#D1F568]">{setup2faData.secret}</code></p>
                      <p>Recovery codes: <code className="text-[#8996AD]">{setup2faData.recoveryCodes.join(', ')}</code></p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          maxLength={6}
                          placeholder="6-digit code"
                          value={verify2faCode}
                          onChange={(e) => setVerify2faCode(e.target.value)}
                          className="rounded-lg border border-[#CDB4DB]/[0.1] bg-[#151F35] px-3 py-1.5"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await saFetch('/auth/verify-2fa', { method: 'POST', body: JSON.stringify({ code: verify2faCode }) });
                            setAdminUser((u) => (u ? { ...u, totpEnabled: true } : u));
                            setSetup2faData(null);
                            toast({ title: '2FA verified & enabled', variant: 'success' });
                          }}
                          className="rounded-lg bg-[#D1F568] px-3 py-1.5 font-semibold text-[#0A1020]"
                        >
                          Verify
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingSettings(true);
                try {
                  const res = await saFetch<{ settings: any }>('/settings', {
                    method: 'PUT',
                    body: JSON.stringify(settingsForm),
                  });
                  setPlatformSettings(res.settings ?? settingsForm);
                  toast({ title: 'Platform settings saved', variant: 'success' });
                } catch (err) {
                  toast({
                    title: 'Failed to save platform settings',
                    description: err instanceof Error ? err.message : undefined,
                    variant: 'error',
                  });
                } finally {
                  setSavingSettings(false);
                }
              }}
              className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#CDB4DB]">Platform Settings</h2>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#D1F568] px-3.5 py-2 text-xs font-semibold text-[#0A1020] disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{savingSettings ? 'Saving...' : 'Save Platform Settings'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-[#8996AD]">Neon Plan Limit (GB)</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={settingsForm.neonPlanLimitGb}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, neonPlanLimitGb: Number(e.target.value) }))}
                    className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB] tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#8996AD]">Cloudinary Plan Limit (GB)</span>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    value={settingsForm.cloudinaryPlanLimitGb}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, cloudinaryPlanLimitGb: Number(e.target.value) }))}
                    className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB] tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#8996AD]">Storage Warning Threshold (%)</span>
                  <input
                    type="number"
                    min="10"
                    max="99"
                    value={settingsForm.storageWarningPct}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, storageWarningPct: Number(e.target.value) }))}
                    className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB] tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#8996AD]">Mail Daily Quota</span>
                  <input
                    type="number"
                    min="1"
                    value={settingsForm.mailDailyQuota}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, mailDailyQuota: Number(e.target.value) }))}
                    className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB] tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#8996AD]">Mail Retention (Days)</span>
                  <input
                    type="number"
                    min="1"
                    value={settingsForm.mailRetentionDays}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, mailRetentionDays: Number(e.target.value) }))}
                    className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB] tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#8996AD]">Mail Purge Cycle (Days)</span>
                  <input
                    type="number"
                    min="1"
                    value={settingsForm.mailPurgeCycleDays}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, mailPurgeCycleDays: Number(e.target.value) }))}
                    className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB] tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#8996AD]">Daily Backup Retention (Days)</span>
                  <input
                    type="number"
                    min="1"
                    value={settingsForm.backupDailyRetention}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, backupDailyRetention: Number(e.target.value) }))}
                    className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB] tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#8996AD]">Monthly Backup Retention (Months)</span>
                  <input
                    type="number"
                    min="1"
                    value={settingsForm.backupMonthlyRetention}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, backupMonthlyRetention: Number(e.target.value) }))}
                    className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB] tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#8996AD]">Session Timeout (Minutes)</span>
                  <input
                    type="number"
                    min="5"
                    value={settingsForm.sessionTimeoutMinutes}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, sessionTimeoutMinutes: Number(e.target.value) }))}
                    className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB] tabular-nums"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-5 pt-2 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer text-[#CDB4DB]">
                  <input
                    type="checkbox"
                    checked={settingsForm.enforce2FA}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, enforce2FA: e.target.checked }))}
                    className="h-4 w-4 rounded border-[#CDB4DB]/20 bg-[#0A1020]"
                  />
                  <span>Enforce 2FA for Super Admins</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer text-[#CDB4DB]">
                  <input
                    type="checkbox"
                    checked={settingsForm.maintenanceMode}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, maintenanceMode: e.target.checked }))}
                    className="h-4 w-4 rounded border-[#CDB4DB]/20 bg-[#0A1020]"
                  />
                  <span>Maintenance Mode</span>
                </label>
              </div>
            </form>
          </div>
        )}
      </main>

      <Modal
        open={Boolean(inspectedGym) || inspectLoading}
        onClose={() => setInspectedGym(null)}
        title={inspectedGym?.gym?.name ? `${inspectedGym.gym.name} · Complete Gym Data` : 'Loading gym data...'}
        maxWidth="xl"
      >
        {inspectLoading || !inspectedGym ? (
          <p className="py-6 text-center text-xs text-[#8996AD]">Loading complete gym records...</p>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-3 text-xs">
              <div>
                <p className="font-semibold text-[#CDB4DB]">
                  {inspectedGym.gym.name} <span className="ml-2 text-[#8996AD]">({inspectedGym.gym.status})</span>
                </p>
                <p className="text-[#8996AD]">
                  {inspectedGym.gym.email || '—'} · {inspectedGym.gym.phone || '—'} · {inspectedGym.gym.address || '—'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openGymAdminPanel(inspectedGym.gym.id, inspectedGym.gym.name)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#D1F568] px-3 py-1.5 text-xs font-semibold text-[#0A1020]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Open Complete Admin Panel</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 border-b border-[#CDB4DB]/[0.08] pb-2">
              {([
                ['overview', 'Overview'],
                ['members', `Members (${inspectedGym.members?.length || 0})`],
                ['staff', `Staff & Trainers (${(inspectedGym.users?.length || 0) + (inspectedGym.trainers?.length || 0)})`],
                ['payments', `Payments (${inspectedGym.invoices?.length || 0})`],
                ['spend', `Spend (${inspectedGym.spends?.length || 0})`],
                ['enquiries', `Enquiries (${inspectedGym.enquiries?.length || 0})`],
                ['activity', `Activity (${inspectedGym.activity?.length || 0})`],
              ] as const).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setInspectTab(k)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                    inspectTab === k ? 'bg-[#ffc8dd] text-[#0A1020]' : 'bg-[#151F35] text-[#8996AD]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {inspectTab === 'overview' && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-3">
                  <p className="text-[#8996AD]">Members</p>
                  <p className="mt-1 text-lg font-bold text-[#CDB4DB] tabular-nums">{inspectedGym.members?.length || 0}</p>
                </div>
                <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-3">
                  <p className="text-[#8996AD]">Total Collected</p>
                  <p className="mt-1 text-lg font-bold text-[#D1F568] tabular-nums">
                    {formatCurrency((inspectedGym.payments || []).reduce((s: number, p: any) => s + Number(p.amount || 0), 0))}
                  </p>
                </div>
                <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-3">
                  <p className="text-[#8996AD]">Total Spend</p>
                  <p className="mt-1 text-lg font-bold text-[#CDB4DB] tabular-nums">
                    {formatCurrency((inspectedGym.spends || []).reduce((s: number, x: any) => s + Number(x.amount || 0), 0))}
                  </p>
                </div>
                <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-3">
                  <p className="text-[#8996AD]">Enquiries</p>
                  <p className="mt-1 text-lg font-bold text-[#CDB4DB] tabular-nums">{inspectedGym.enquiries?.length || 0}</p>
                </div>
              </div>
            )}

            {inspectTab === 'members' && (
              <div className="max-h-80 overflow-y-auto rounded-xl border border-[#CDB4DB]/[0.08]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#151F35] text-[#8996AD]">
                    <tr>
                      <th className="px-3 py-2">ID</th>
                      <th className="px-3 py-2">Name</th>
                      <th className="px-3 py-2">Phone</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#CDB4DB]/[0.06]">
                    {(inspectedGym.members || []).map((m: any) => (
                      <tr key={m.id}>
                        <td className="px-3 py-2 font-mono">{m.memberCode}</td>
                        <td className="px-3 py-2 text-[#CDB4DB]">{m.fullName}</td>
                        <td className="px-3 py-2">{m.phone}</td>
                        <td className="px-3 py-2"><StatusBadge status={m.status} /></td>
                        <td className="px-3 py-2 tabular-nums">{formatDate(m.joinedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {inspectTab === 'staff' && (
              <div className="max-h-80 overflow-y-auto space-y-2 text-xs">
                {(inspectedGym.users || []).map((u: any) => (
                  <div key={u.id} className="flex items-center justify-between rounded-xl border border-[#CDB4DB]/[0.06] bg-[#151F35] px-3 py-2">
                    <div>
                      <p className="font-medium text-[#CDB4DB]">{u.fullName} ({u.role})</p>
                      <p className="text-[#8996AD]">{u.email} · {u.phone || '—'}</p>
                    </div>
                    <StatusBadge status={u.isActive ? 'ACTIVE' : 'INACTIVE'} />
                  </div>
                ))}
                {(inspectedGym.trainers || []).map((t: any) => (
                  <div key={t.id} className="flex items-center justify-between rounded-xl border border-[#CDB4DB]/[0.06] bg-[#151F35] px-3 py-2">
                    <div>
                      <p className="font-medium text-[#CDB4DB]">{t.fullName} (Trainer · {t.specialization || 'Fitness'})</p>
                      <p className="text-[#8996AD]">{t.phone} · Salary {formatCurrency(t.salaryAmount || 0)}</p>
                    </div>
                    <StatusBadge status={t.isActive ? 'ACTIVE' : 'INACTIVE'} />
                  </div>
                ))}
              </div>
            )}

            {inspectTab === 'payments' && (
              <div className="max-h-80 overflow-y-auto rounded-xl border border-[#CDB4DB]/[0.08]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#151F35] text-[#8996AD]">
                    <tr>
                      <th className="px-3 py-2">Invoice</th>
                      <th className="px-3 py-2">Total</th>
                      <th className="px-3 py-2">Paid</th>
                      <th className="px-3 py-2">Due</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#CDB4DB]/[0.06]">
                    {(inspectedGym.invoices || []).map((inv: any) => (
                      <tr key={inv.id}>
                        <td className="px-3 py-2 font-mono">{inv.invoiceNumber}</td>
                        <td className="px-3 py-2 tabular-nums">{formatCurrency(inv.totalAmount)}</td>
                        <td className="px-3 py-2 text-[#D1F568] tabular-nums">{formatCurrency(inv.paidAmount)}</td>
                        <td className="px-3 py-2 text-rose-400 tabular-nums">{formatCurrency(inv.dueAmount)}</td>
                        <td className="px-3 py-2"><StatusBadge status={inv.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {inspectTab === 'spend' && (
              <div className="max-h-80 overflow-y-auto space-y-2 text-xs">
                {(inspectedGym.spends || []).map((s: any) => (
                  <div key={s.id} className="flex items-center justify-between rounded-xl border border-[#CDB4DB]/[0.06] bg-[#151F35] px-3 py-2">
                    <div>
                      <p className="font-medium text-[#CDB4DB]">{s.categoryName || s.category || 'Spend'} · {s.vendor || s.notes || '—'}</p>
                      <p className="text-[#8996AD]">{formatDate(s.date)} · {s.paymentMode}</p>
                    </div>
                    <span className="font-semibold text-rose-300 tabular-nums">{formatCurrency(s.amount)}</span>
                  </div>
                ))}
              </div>
            )}

            {inspectTab === 'enquiries' && (
              <div className="max-h-80 overflow-y-auto space-y-2 text-xs">
                {(inspectedGym.enquiries || []).map((enq: any) => (
                  <div key={enq.id} className="flex items-center justify-between rounded-xl border border-[#CDB4DB]/[0.06] bg-[#151F35] px-3 py-2">
                    <div>
                      <p className="font-medium text-[#CDB4DB]">{enq.name} · {enq.phone}</p>
                      <p className="text-[#8996AD]">{enq.source} · Follow-up {enq.followUpDate ? formatDate(enq.followUpDate) : '—'}</p>
                    </div>
                    <StatusBadge status={enq.status} />
                  </div>
                ))}
              </div>
            )}

            {inspectTab === 'activity' && (
              <div className="max-h-80 overflow-y-auto space-y-2 text-xs">
                {(inspectedGym.activity || []).map((a: any) => (
                  <div key={a.id} className="flex items-center justify-between rounded-xl border border-[#CDB4DB]/[0.06] bg-[#151F35] px-3 py-2">
                    <div>
                      <p className="font-medium text-[#CDB4DB]">{a.action} · {a.entityName || a.module}</p>
                      <p className="text-[#8996AD]">By {a.actorName}</p>
                    </div>
                    <span className="text-[#8996AD] tabular-nums">{formatDateTime(a.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(deleteGymTarget)}
        onClose={() => {
          setDeleteGymTarget(null);
          setDeleteConfirmText('');
        }}
        title={`Permanently delete ${deleteGymTarget?.name || 'gym'}`}
        maxWidth="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!deleteGymTarget || deleteConfirmText.trim() !== 'DELETE') return;
            const target = deleteGymTarget;
            setDeleteGymTarget(null);
            setDeleteConfirmText('');
            setReauthAction({
              label: `Permanently delete ${target.name} (irreversible)`,
              run: async () => {
                await saFetch(`/gyms/${target.id}/permanent`, {
                  method: 'DELETE',
                  body: JSON.stringify({ confirm: 'DELETE' }),
                });
                toast({ title: `${target.name} permanently deleted`, variant: 'success' });
                loadTabData();
              },
            });
          }}
          className="space-y-3 text-xs"
        >
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-rose-200">
            This permanently deletes <strong>{deleteGymTarget?.name}</strong> and all associated members, invoices, attendance logs, staff accounts, and settings. This action cannot be undone.
          </div>
          <label className="block space-y-1">
            <span className="text-[#8996AD]">Type DELETE to confirm</span>
            <input
              type="text"
              required
              placeholder="DELETE"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setDeleteGymTarget(null);
                setDeleteConfirmText('');
              }}
              className="rounded-lg border border-[#CDB4DB]/[0.1] px-4 py-2 text-xs text-[#CDB4DB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={deleteConfirmText.trim() !== 'DELETE'}
              className="rounded-lg bg-rose-500 px-4 py-2 text-xs font-semibold text-[#0A1020] disabled:opacity-40"
            >
              Continue to Re-Auth
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(reauthAction)}
        onClose={() => setReauthAction(null)}
        title={reauthAction?.label || 'Re-authentication required'}
        maxWidth="sm"
      >
        <form onSubmit={handleReauthSubmit} className="space-y-3">
          <input
            type="password"
            required
            placeholder="Super Admin password"
            value={reauthPass}
            onChange={(e) => setReauthPass(e.target.value)}
            className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
          />
          {adminUser.totpEnabled && (
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              placeholder="6-digit 2FA code"
              value={reauthTotp}
              onChange={(e) => setReauthTotp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
            />
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReauthAction(null)} className="rounded-lg border border-[#CDB4DB]/[0.1] px-4 py-2 text-xs">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-xs font-semibold text-[#0A1020]">
              Confirm
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
