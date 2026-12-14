'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Building2, RefreshCw } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { apiFetch, ApiError } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/format';
import { EmptyState, Skeleton, StatusBadge } from '@/components/ui/Status';

interface AdminDashboardResponse {
  kpis: {
    totalGyms: number;
    activeGyms: number;
    totalUsers: number;
    totalMembers: number;
    platformRevenue: number;
  };
  gyms: Array<{
    id: string;
    name: string;
    slug?: string;
    status: string;
    createdAt: string;
    _count?: { members?: number; branches?: number };
  }>;
}

export default function AdminPage() {
  const [data, setData] = useState<AdminDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAdmin = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AdminDashboardResponse>('/dashboard/admin');
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load platform overview');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin]);

  return (
    <AppShell
      title="Platform administration"
      subtitle="Multi-tenant gym overview and tenant directory"
      actions={
        <button
          type="button"
          onClick={loadAdmin}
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
              <p className="text-sm text-[#8996AD]">Registered gyms</p>
              {loading ? (
                <Skeleton className="mt-2 h-8 w-20" />
              ) : (
                <p className="mt-1 text-2xl font-semibold text-[#CDB4DB] tabular-nums">
                  {data?.kpis?.totalGyms ?? 0}
                </p>
              )}
              <p className="mt-1 text-xs text-[#8996AD] tabular-nums">
                {data?.kpis?.activeGyms ?? 0} active
              </p>
            </div>
            <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 shadow-sm">
              <p className="text-sm text-[#8996AD]">Total platform members</p>
              {loading ? (
                <Skeleton className="mt-2 h-8 w-24" />
              ) : (
                <p className="mt-1 text-2xl font-semibold text-[#CDB4DB] tabular-nums">
                  {data?.kpis?.totalMembers ?? 0}
                </p>
              )}
              <p className="mt-1 text-xs text-[#8996AD] tabular-nums">
                {data?.kpis?.totalUsers ?? 0} user accounts
              </p>
            </div>
            <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 shadow-sm">
              <p className="text-sm text-[#8996AD]">Platform revenue</p>
              {loading ? (
                <Skeleton className="mt-2 h-8 w-20" />
              ) : (
                <p className="mt-1 text-2xl font-semibold text-[#CDB4DB] tabular-nums">
                  {formatCurrency(data?.kpis?.platformRevenue ?? 0)}
                </p>
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] shadow-sm">
            <div className="border-b border-[#CDB4DB]/[0.08] px-5 py-3.5">
              <h2 className="text-sm font-medium text-[#CDB4DB]">Tenant gyms</h2>
            </div>
            {loading ? (
              <div className="p-6 space-y-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : (data?.gyms?.length ?? 0) === 0 ? (
              <div className="p-8">
                <EmptyState
                  icon={Building2}
                  title="No gyms registered"
                  description="New tenant workspaces will appear here."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#CDB4DB]/[0.08] bg-[#151F35] text-xs font-medium text-[#8996AD]">
                    <tr>
                      <th className="px-4 py-3">Gym name</th>
                      <th className="px-4 py-3">Branches</th>
                      <th className="px-4 py-3">Members</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data!.gyms.map((gym) => (
                      <tr key={gym.id}>
                        <td className="px-4 py-3 font-medium text-[#CDB4DB]">{gym.name}</td>
                        <td className="px-4 py-3 tabular-nums text-[#8996AD]">
                          {gym._count?.branches ?? 1}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-[#8996AD]">
                          {gym._count?.members ?? 0}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={gym.status} />
                        </td>
                        <td className="px-4 py-3 text-[#8996AD]">{formatDate(gym.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
