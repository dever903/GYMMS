'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { QrCode, Receipt, CalendarCheck } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { apiFetch, ApiError } from '@/lib/api';
import { formatCurrency, formatDate, formatTime } from '@/lib/format';
import { EmptyState, Skeleton, StatusBadge } from '@/components/ui/Status';

interface MemberPortalResponse {
  member: {
    id: string;
    fullName: string;
    memberCode: string;
    qrToken: string;
    status: string;
    phone: string;
    email?: string | null;
    memberships?: Array<{
      id: string;
      status: string;
      startDate: string;
      endDate: string;
      plan?: { name: string };
    }>;
    attendances?: Array<{
      id: string;
      checkInAt: string;
      checkOutAt?: string | null;
      method: string;
    }>;
    invoices?: Array<{
      id: string;
      invoiceNumber: string;
      totalAmount: number | string;
      dueAmount: number | string;
      status: string;
      issuedAt: string;
    }>;
  };
  qrPayload?: string;
}

export default function PortalPage() {
  const [data, setData] = useState<MemberPortalResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPortal = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<MemberPortalResponse>('/dashboard/member');
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load member portal');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const activeMembership =
    data?.member?.memberships?.find((m) => m.status === 'ACTIVE') ||
    data?.member?.memberships?.[0] ||
    null;
  const recentAttendance = data?.member?.attendances || [];
  const recentInvoices = data?.member?.invoices || [];

  return (
    <AppShell
      title="Member portal"
      subtitle={data?.member ? `${data.member.fullName} · ${data.member.memberCode}` : 'Personal pass and history'}
    >
      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
          {error}
        </div>
      ) : loading ? (
        <div className="space-y-4">
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : !data?.member ? (
        <EmptyState
          icon={QrCode}
          title="No member profile linked"
          description="Your user account is not linked to an active gym member profile."
        />
      ) : (
        <div className="mx-auto max-w-2xl space-y-6">
          {/* Personal QR Pass */}
          <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-6 shadow-sm flex flex-col items-center text-center">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-medium text-[#CDB4DB]">Your check-in pass</h2>
              <StatusBadge status={data.member.status} />
            </div>
            <p className="mt-1 text-xs text-[#8996AD]">
              Show this QR code at the reception scanner
            </p>
            <div className="mt-5 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-4">
              <QRCodeSVG value={data.qrPayload || data.member.qrToken} size={180} />
            </div>
            <p className="mt-3 font-mono text-xs text-[#8996AD]">{data.member.memberCode}</p>
          </div>

          {/* Membership Status */}
          <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 shadow-sm">
            <h2 className="text-sm font-medium text-[#CDB4DB]">Membership status</h2>
            {activeMembership ? (
              <div className="mt-3 flex items-center justify-between">
                <div>
                  <p className="text-base font-medium text-[#CDB4DB]">
                    {activeMembership.plan?.name || 'Active plan'}
                  </p>
                  <p className="text-xs text-[#8996AD]">
                    Valid {formatDate(activeMembership.startDate)} to{' '}
                    {formatDate(activeMembership.endDate)}
                  </p>
                </div>
                <StatusBadge status={activeMembership.status} />
              </div>
            ) : (
              <p className="mt-2 text-sm text-[#8996AD]">
                No active membership plan. Contact reception to renew.
              </p>
            )}
          </div>

          {/* Recent Attendance */}
          <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] shadow-sm overflow-hidden">
            <div className="flex items-center gap-2 border-b border-[#CDB4DB]/[0.08] px-5 py-3.5">
              <CalendarCheck className="h-4 w-4 text-[#8996AD]" strokeWidth={1.5} />
              <h2 className="text-sm font-medium text-[#CDB4DB]">Recent check-ins</h2>
            </div>
            {recentAttendance.length === 0 ? (
              <div className="p-5 text-sm text-[#8996AD]">No check-ins recorded yet.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentAttendance.map((a) => (
                  <div key={a.id} className="flex items-center justify-between px-5 py-3 text-sm">
                    <span className="text-slate-800">{formatDate(a.checkInAt)}</span>
                    <span className="tabular-nums text-[#8996AD]">
                      {formatTime(a.checkInAt)}
                      {a.checkOutAt ? ` – ${formatTime(a.checkOutAt)}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Invoices */}
          <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] shadow-sm overflow-hidden">
            <div className="flex items-center gap-2 border-b border-[#CDB4DB]/[0.08] px-5 py-3.5">
              <Receipt className="h-4 w-4 text-[#8996AD]" strokeWidth={1.5} />
              <h2 className="text-sm font-medium text-[#CDB4DB]">Invoices & payments</h2>
            </div>
            {recentInvoices.length === 0 ? (
              <div className="p-5 text-sm text-[#8996AD]">No invoices found.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentInvoices.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between px-5 py-3 text-sm">
                    <div>
                      <p className="font-mono text-xs text-[#CDB4DB]">{inv.invoiceNumber}</p>
                      <p className="text-xs text-[#8996AD]">{formatDate(inv.issuedAt)}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-medium tabular-nums text-[#CDB4DB]">
                        {formatCurrency(inv.totalAmount)}
                      </span>
                      <StatusBadge status={inv.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
