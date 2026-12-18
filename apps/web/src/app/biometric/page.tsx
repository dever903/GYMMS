'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Fingerprint,
  Plus,
  Trash2,
  Copy,
  Check,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  CalendarClock,
  Server,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { EmptyState, Skeleton } from '@/components/ui/Status';
import { useToast } from '@/components/ui/Toast';
import { apiFetch, ApiError } from '@/lib/api';
import { hasModulePermission, useAuth } from '@/lib/auth-context';
import { formatDate, formatDateTime, toIstDateInput } from '@/lib/format';

interface BiometricDevice {
  id: string;
  gymId: string;
  name: string;
  brand: 'ESSL' | 'ZKTECO' | 'OTHER';
  serialNumber: string;
  connectionType: 'ADMS' | 'LAN_BRIDGE' | 'USB';
  branchName?: string | null;
  lastSeenAt?: string | null;
  createdAt: string;
}

interface BiometricAttendance {
  id: string;
  deviceId: string;
  deviceSn: string;
  memberId?: string | null;
  memberCode?: string | null;
  memberName?: string | null;
  pin: string;
  punchedAt: string;
  verifyMode?: string | null;
}

interface BiometricCommand {
  id: string;
  deviceId: string;
  deviceSn: string;
  cmdId: string;
  memberId?: string | null;
  pin: string;
  action: 'ENABLE' | 'BLOCK' | 'SET_EXPIRY' | 'DELETE' | 'SYNC';
  commandText: string;
  status: 'PENDING' | 'SENT' | 'EXECUTED' | 'FAILED';
  returnCode?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface MemberOption {
  id: string;
  memberCode: string;
  fullName: string;
  status: string;
  memberships?: Array<{ endDate?: string | null }>;
}

const SERVER_HOST = 'gymsystem-7aqo.onrender.com';
const SERVER_PORT = '443';

function isDeviceOnline(lastSeenAt?: string | null): boolean {
  if (!lastSeenAt) return false;
  const ts = Date.parse(lastSeenAt);
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts < 5 * 60 * 1000;
}

const CMD_STATUS_STYLE: Record<BiometricCommand['status'], string> = {
  PENDING: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  SENT: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  EXECUTED: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  FAILED: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
};

export default function BiometricPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const canEdit = hasModulePermission(user, 'biometric', 'edit');

  const [devices, setDevices] = useState<BiometricDevice[]>([]);
  const [attendance, setAttendance] = useState<BiometricAttendance[]>([]);
  const [commands, setCommands] = useState<BiometricCommand[]>([]);
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Add machine modal
  const [addOpen, setAddOpen] = useState(false);
  const [devName, setDevName] = useState('');
  const [devBrand, setDevBrand] = useState<'ESSL' | 'ZKTECO' | 'OTHER'>('ESSL');
  const [devSn, setDevSn] = useState('');
  const [devConn, setDevConn] = useState<'ADMS' | 'LAN_BRIDGE' | 'USB'>('ADMS');
  const [devBranch, setDevBranch] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BiometricDevice | null>(null);

  // Gate sync controls
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [expiryDate, setExpiryDate] = useState(() => toIstDateInput(new Date()));
  const [syncingAll, setSyncingAll] = useState(false);
  const [pushingAction, setPushingAction] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, memRes] = await Promise.all([
        apiFetch<{
          devices?: BiometricDevice[];
          attendance?: BiometricAttendance[];
          commands?: BiometricCommand[];
        }>('/biometric/overview'),
        apiFetch<{ members?: MemberOption[] }>('/members?limit=200').catch(() => ({ members: [] })),
      ]);
      setDevices(ov.devices || []);
      setAttendance(ov.attendance || []);
      setCommands(ov.commands || []);
      setMembers(memRes.members || []);
    } catch (err) {
      toast({
        title: 'Failed to load biometric data',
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

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members.slice(0, 60);
    return members
      .filter(
        (m) =>
          m.fullName.toLowerCase().includes(q) ||
          m.memberCode.toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [members, memberSearch]);

  const selectedMember = useMemo(
    () => members.find((m) => m.id === selectedMemberId) || null,
    [members, selectedMemberId]
  );

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      setTimeout(() => setCopiedField(null), 1500);
    } catch {
      toast({ title: 'Copy failed', variant: 'error' });
    }
  };

  const handleAddDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/biometric/devices', {
        method: 'POST',
        body: JSON.stringify({
          name: devName.trim(),
          brand: devBrand,
          serialNumber: devSn.trim().toUpperCase(),
          connectionType: devConn,
          branchName: devBranch.trim() || undefined,
        }),
      });
      toast({ title: 'Machine registered', variant: 'success' });
      setAddOpen(false);
      setDevName('');
      setDevSn('');
      setDevBranch('');
      loadData();
    } catch (err) {
      toast({
        title: 'Failed to add machine',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDevice = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await apiFetch(`/biometric/devices/${deleteTarget.id}`, { method: 'DELETE' });
      toast({ title: 'Machine removed', variant: 'success' });
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      toast({
        title: 'Delete failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePushMember = async (action: 'ENABLE' | 'SET_EXPIRY' | 'BLOCK') => {
    if (!selectedMemberId) {
      toast({ title: 'Select a member first', variant: 'error' });
      return;
    }
    setPushingAction(action);
    try {
      await apiFetch('/biometric/sync-member', {
        method: 'POST',
        body: JSON.stringify({
          memberId: selectedMemberId,
          action,
          endDate: action === 'SET_EXPIRY' ? expiryDate : undefined,
        }),
      });
      toast({
        title:
          action === 'BLOCK'
            ? 'Block command queued'
            : action === 'SET_EXPIRY'
              ? 'Expiry update queued'
              : 'Enable command queued',
        variant: 'success',
      });
      loadData();
    } catch (err) {
      toast({
        title: 'Command failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setPushingAction(null);
    }
  };

  const handleSyncAll = async () => {
    setSyncingAll(true);
    try {
      const res = await apiFetch<{ queued?: number; count?: number }>('/biometric/sync-all', {
        method: 'POST',
      });
      const count = res.queued ?? res.count;
      toast({
        title: count !== undefined ? `Queued sync for ${count} member(s)` : 'Sync all queued',
        variant: 'success',
      });
      loadData();
    } catch (err) {
      toast({
        title: 'Sync all failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSyncingAll(false);
    }
  };

  return (
    <AppShell
      title="Biometric access"
      subtitle="eSSL / ZKTeco ADMS cloud machines, gate sync, and live check-ins"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-1.5 text-xs font-medium text-[#CDB4DB] hover:bg-[#151F35]"
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Refresh</span>
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#ffc8dd] px-3.5 py-1.5 text-xs font-semibold text-[#0A1020] hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Add machine</span>
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-6">
        {/* 1. Server Setup Guide */}
        <section className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#CDB4DB]">
                <Server className="h-4 w-4 text-[#D1F568]" strokeWidth={1.5} />
                <h2>Cloud server setup (ADMS / iClock)</h2>
              </div>
              <p className="text-xs text-[#8996AD] max-w-2xl">
                On your eSSL or ZKTeco terminal: open <span className="text-[#CDB4DB]">Comm. → Cloud Server Setting</span>, enable <span className="text-[#CDB4DB]">HTTPS / Domain Name</span>, and enter the address below. Register the device&apos;s Serial Number (SN) here to link check-ins.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy('host', SERVER_HOST)}
                className="inline-flex items-center gap-2 rounded-xl border border-[#CDB4DB]/[0.1] bg-[#151F35] px-3 py-2 text-xs font-mono text-[#CDB4DB] hover:border-[#ffc8dd]"
              >
                <span className="text-[#8996AD] font-sans">Address:</span>
                <span>{SERVER_HOST}</span>
                {copiedField === 'host' ? (
                  <Check className="h-3.5 w-3.5 text-[#D1F568]" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[#8996AD]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => handleCopy('port', SERVER_PORT)}
                className="inline-flex items-center gap-2 rounded-xl border border-[#CDB4DB]/[0.1] bg-[#151F35] px-3 py-2 text-xs font-mono text-[#CDB4DB] hover:border-[#ffc8dd]"
              >
                <span className="text-[#8996AD] font-sans">Port:</span>
                <span>{SERVER_PORT}</span>
                {copiedField === 'port' ? (
                  <Check className="h-3.5 w-3.5 text-[#D1F568]" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[#8996AD]" />
                )}
              </button>
            </div>
          </div>
        </section>

        {/* 2. Connected Machines */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-[#CDB4DB]">
            Connected machines ({devices.length})
          </h2>
          {loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
            </div>
          ) : devices.length === 0 ? (
            <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-6">
              <EmptyState
                icon={Fingerprint}
                title="No biometric machines registered"
                description="Register your eSSL or ZKTeco terminal serial number to start receiving attendance logs and pushing gate commands."
                action={
                  canEdit ? (
                    <button
                      type="button"
                      onClick={() => setAddOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#ffc8dd] px-3.5 py-2 text-xs font-semibold text-[#0A1020]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add machine</span>
                    </button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {devices.map((d) => {
                const online = isDeviceOnline(d.lastSeenAt);
                return (
                  <div
                    key={d.id}
                    className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2 w-2 rounded-full shrink-0 ${
                              online ? 'bg-emerald-400' : 'bg-[#8996AD]'
                            }`}
                          />
                          <h3 className="truncate text-sm font-semibold text-[#CDB4DB]">
                            {d.name}
                          </h3>
                        </div>
                        <p className="mt-1 font-mono text-xs text-[#8996AD] truncate">
                          SN: {d.serialNumber}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                          online
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border-[#CDB4DB]/[0.1] bg-[#151F35] text-[#8996AD]'
                        }`}
                      >
                        {online ? 'Online' : 'Offline'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-t border-[#CDB4DB]/[0.06] pt-2.5 text-xs text-[#8996AD]">
                      <span>
                        {d.brand} · {d.connectionType}
                        {d.branchName ? ` · ${d.branchName}` : ''}
                      </span>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(d)}
                          className="rounded-lg p-1 text-[#8996AD] hover:bg-rose-500/10 hover:text-rose-400"
                          title="Remove machine"
                          aria-label={`Remove ${d.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                      )}
                    </div>
                    {d.lastSeenAt && (
                      <p className="text-[11px] text-[#8996AD] tabular-nums">
                        Last seen: {formatDateTime(d.lastSeenAt)}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. Member Gate Sync */}
        <section className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#CDB4DB]">Member gate sync</h2>
              <p className="text-xs text-[#8996AD]">
                Push active status, expiry dates, or blocks directly to connected machines.
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                disabled={syncingAll || devices.length === 0}
                onClick={handleSyncAll}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#D1F568] px-3.5 py-1.5 text-xs font-semibold text-[#0A1020] disabled:opacity-40"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
                <span>{syncingAll ? 'Syncing...' : 'Sync all members'}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-[#8996AD] mb-1">
                Search member
              </label>
              <input
                type="search"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Name or member ID..."
                className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-xs text-[#CDB4DB]"
              />
            </div>
            <div className="md:col-span-5">
              <label className="block text-xs font-medium text-[#8996AD] mb-1">
                Select member
              </label>
              <select
                value={selectedMemberId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedMemberId(id);
                  const found = members.find((m) => m.id === id);
                  const end = found?.memberships?.[0]?.endDate;
                  if (end) setExpiryDate(toIstDateInput(end));
                }}
                className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-xs text-[#CDB4DB]"
              >
                <option value="">Choose a member...</option>
                {filteredMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({m.memberCode}) · {m.status}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-[#8996AD] mb-1">
                Expiry date (for Set Expiry)
              </label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-xs text-[#CDB4DB]"
              />
            </div>
          </div>

          {canEdit && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={!selectedMemberId || Boolean(pushingAction)}
                onClick={() => handlePushMember('ENABLE')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300 disabled:opacity-40"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>{pushingAction === 'ENABLE' ? 'Queueing...' : 'Push Active / Unblock'}</span>
              </button>
              <button
                type="button"
                disabled={!selectedMemberId || Boolean(pushingAction)}
                onClick={() => handlePushMember('SET_EXPIRY')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.12] bg-[#151F35] px-3 py-1.5 text-xs font-medium text-[#CDB4DB] disabled:opacity-40"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                <span>
                  {pushingAction === 'SET_EXPIRY' ? 'Queueing...' : `Set Expiry (${formatDate(expiryDate)})`}
                </span>
              </button>
              <button
                type="button"
                disabled={!selectedMemberId || Boolean(pushingAction)}
                onClick={() => handlePushMember('BLOCK')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 disabled:opacity-40"
              >
                <ShieldOff className="h-3.5 w-3.5" />
                <span>{pushingAction === 'BLOCK' ? 'Queueing...' : 'Block Access'}</span>
              </button>
              {selectedMember && (
                <span className="text-xs text-[#8996AD] ml-auto">
                  Selected: <span className="text-[#CDB4DB]">{selectedMember.fullName}</span>
                </span>
              )}
            </div>
          )}
        </section>

        {/* 4. Live Check-ins & Command Queue */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <section className="xl:col-span-7 rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] overflow-hidden">
            <div className="border-b border-[#CDB4DB]/[0.08] px-5 py-3.5 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#CDB4DB]">
                Live check-ins ({attendance.length})
              </h2>
            </div>
            {attendance.length === 0 ? (
              <div className="p-6 text-xs text-[#8996AD]">
                No biometric check-ins recorded yet.
              </div>
            ) : (
              <>
                <div className="md:hidden divide-y divide-[#CDB4DB]/[0.06]">
                  {attendance.slice(0, 30).map((a) => (
                    <div key={a.id} className="p-4 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#CDB4DB]">
                          {a.memberName || `PIN ${a.pin}`}
                        </span>
                        <span className="text-[#8996AD] tabular-nums">
                          {formatDateTime(a.punchedAt)}
                        </span>
                      </div>
                      <p className="text-[#8996AD] font-mono">
                        {a.memberCode || `PIN ${a.pin}`} · SN {a.deviceSn}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#CDB4DB]/[0.08] bg-[#151F35] text-[#8996AD]">
                      <tr>
                        <th className="px-4 py-2.5">Member</th>
                        <th className="px-4 py-2.5">PIN / Code</th>
                        <th className="px-4 py-2.5">Machine SN</th>
                        <th className="px-4 py-2.5">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#CDB4DB]/[0.06]">
                      {attendance.slice(0, 50).map((a) => (
                        <tr key={a.id}>
                          <td className="px-4 py-2.5 font-medium text-[#CDB4DB]">
                            {a.memberName || 'Unmatched PIN'}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[#8996AD]">
                            {a.memberCode || a.pin}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[#8996AD]">
                            {a.deviceSn}
                          </td>
                          <td className="px-4 py-2.5 text-[#8996AD] tabular-nums">
                            {formatDateTime(a.punchedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          <section className="xl:col-span-5 rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] overflow-hidden">
            <div className="border-b border-[#CDB4DB]/[0.08] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[#CDB4DB]">
                Command queue ({commands.length})
              </h2>
            </div>
            {commands.length === 0 ? (
              <div className="p-6 text-xs text-[#8996AD]">No queued commands yet.</div>
            ) : (
              <div className="divide-y divide-[#CDB4DB]/[0.06] max-h-[420px] overflow-y-auto">
                {commands.slice(0, 40).map((c) => (
                  <div key={c.id} className="px-4 py-3 text-xs flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-[#CDB4DB] truncate">
                        {c.action} · PIN {c.pin}
                      </p>
                      <p className="font-mono text-[11px] text-[#8996AD] truncate">
                        SN {c.deviceSn} · {formatDateTime(c.createdAt)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                        CMD_STATUS_STYLE[c.status] || CMD_STATUS_STYLE.PENDING
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Add Machine Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Register biometric machine"
        maxWidth="sm"
      >
        <form onSubmit={handleAddDevice} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[#8996AD] mb-1">Machine name *</label>
            <input
              type="text"
              required
              value={devName}
              onChange={(e) => setDevName(e.target.value)}
              placeholder="Main Entrance Gate"
              className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#8996AD] mb-1">Serial Number (SN) *</label>
            <input
              type="text"
              required
              value={devSn}
              onChange={(e) => setDevSn(e.target.value.toUpperCase())}
              placeholder="CQZK231460012"
              className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 font-mono text-sm text-[#CDB4DB]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#8996AD] mb-1">Brand</label>
              <select
                value={devBrand}
                onChange={(e) => setDevBrand(e.target.value as BiometricDevice['brand'])}
                className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
              >
                <option value="ESSL">eSSL</option>
                <option value="ZKTECO">ZKTeco</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8996AD] mb-1">Connection</label>
              <select
                value={devConn}
                onChange={(e) => setDevConn(e.target.value as BiometricDevice['connectionType'])}
                className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
              >
                <option value="ADMS">ADMS Cloud</option>
                <option value="LAN_BRIDGE">LAN Bridge</option>
                <option value="USB">USB</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#8996AD] mb-1">Branch (optional)</label>
            <input
              type="text"
              value={devBranch}
              onChange={(e) => setDevBranch(e.target.value)}
              placeholder="Ground Floor"
              className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="rounded-lg border border-[#CDB4DB]/[0.1] px-4 py-2 text-xs text-[#CDB4DB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-xs font-semibold text-[#0A1020] disabled:opacity-50"
            >
              {saving ? 'Adding...' : 'Register machine'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteDevice}
        title="Remove biometric machine"
        description={`Remove "${deleteTarget?.name}" (SN: ${deleteTarget?.serialNumber})? Pending commands for this device will no longer be delivered.`}
        confirmLabel="Remove"
        destructive
        loading={saving}
      />
    </AppShell>
  );
}
