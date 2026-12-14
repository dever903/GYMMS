'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Users, ArrowRight, RefreshCw, UserCheck } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { apiFetch, ApiError } from '@/lib/api';
import { Skeleton } from '@/components/ui/Status';

interface StaffDashboardResponse {
  kpis: {
    todayCheckIns: number;
    currentlyInGym: number;
    pendingDuesCount: number;
  };
  recentCheckIns?: Array<{
    id: string;
    checkInAt: string;
    member?: { id: string; fullName: string; memberCode: string };
  }>;
}

export default function StaffPage() {
  const [data, setData] = useState<StaffDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<StaffDashboardResponse>('/dashboard/staff');
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load staff overview');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  return (
    <AppShell
      title="Staff & trainer workspace"
      subtitle="Floor check-ins, active members, and upcoming renewals"
      actions={
        <button
          type="button"
          onClick={loadStaff}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-1.5 text-sm font-medium text-[#CDB4DB] hover:bg-[#151F35]"
        >
          <RefreshCw className="h-4 w-4" strokeWidth={1.5} />
          <span>Refresh</span>
        </button>
      }
    >
      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
          {error}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 shadow-sm">
              <p className="text-sm text-[#8996AD]">Today check-ins</p>
              {loading ? (
                <Skeleton className="mt-2 h-8 w-20" />
              ) : (
                <p className="mt-1 text-2xl font-semibold text-[#CDB4DB] tabular-nums">
                  {data?.kpis?.todayCheckIns ?? 0}
                </p>
              )}
            </div>
            <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 shadow-sm">
              <p className="text-sm text-[#8996AD]">Currently on floor</p>
              {loading ? (
                <Skeleton className="mt-2 h-8 w-20" />
              ) : (
                <p className="mt-1 text-2xl font-semibold text-emerald-700 tabular-nums">
                  {data?.kpis?.currentlyInGym ?? 0}
                </p>
              )}
            </div>
            <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 shadow-sm">
              <p className="text-sm text-[#8996AD]">Pending dues</p>
              {loading ? (
                <Skeleton className="mt-2 h-8 w-20" />
              ) : (
                <p className="mt-1 text-2xl font-semibold text-amber-700 tabular-nums">
                  {data?.kpis?.pendingDuesCount ?? 0}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Link
              href="/trainers"
              className="flex items-center justify-between rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] p-5 shadow-sm hover:border-[#ffc8dd] transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#ffc8dd]/15 text-[#ffc8dd]">
                  <UserCheck className="h-5 w-5" strokeWidth={1.5} />
                </div>
                <div>
                  <h2 className="text-sm font-medium text-[#CDB4DB] dark:text-[#F4F7FF]">Trainers</h2>
                  <p className="text-xs text-[#8996AD]">View assigned clients and trainer schedules</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-[#8996AD]" strokeWidth={1.5} />
            </Link>

            <Link
              href="/members"
              className="flex items-center justify-between rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] p-5 shadow-sm hover:border-[#ffc8dd] transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 dark:bg-[#151F35] text-[#CDB4DB] dark:text-[#F4F7FF]">
                  <Users className="h-5 w-5" strokeWidth={1.5} />
                </div>
                <div>
                  <h2 className="text-sm font-medium text-[#CDB4DB] dark:text-[#F4F7FF]">Member directory</h2>
                  <p className="text-xs text-[#8996AD]">Look up member status and profiles</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-[#8996AD]" strokeWidth={1.5} />
            </Link>
          </div>
        </div>
      )}
    </AppShell>
  );
}
