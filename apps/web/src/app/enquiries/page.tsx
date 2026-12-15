'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { apiFetch, ApiError } from '@/lib/api';
import { EnquiryItem } from '@/types/dashboard';
import { EnquiriesWidget } from '@/components/dashboard/EnquiriesWidget';
import { useToast } from '@/components/ui/Toast';

interface PlanOption {
  id: string;
  name: string;
  price: number | string;
}

export default function EnquiriesPage() {
  const { toast } = useToast();
  const [enquiries, setEnquiries] = useState<EnquiryItem[]>([]);
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const loadEnquiries = useCallback(async () => {
    setLoading(true);
    try {
      const q = statusFilter ? `?status=${statusFilter}` : '';
      const [enqRes, planRes] = await Promise.all([
        apiFetch<{ enquiries: EnquiryItem[] }>(`/dashboard/enquiries${q}`),
        apiFetch<{ plans: PlanOption[] }>('/plans?isActive=true').catch(() => ({ plans: [] as PlanOption[] })),
      ]);
      setEnquiries(enqRes.enquiries || []);
      setPlans(planRes.plans || []);
    } catch (err) {
      toast({
        title: 'Failed to load enquiries',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, toast]);

  useEffect(() => {
    loadEnquiries();
  }, [loadEnquiries]);

  return (
    <AppShell
      title="Enquiries & leads"
      subtitle="Track walk-ins, follow-ups, and conversions"
      actions={
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter enquiries by status"
          className="rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] px-3 py-1.5 text-xs"
        >
          <option value="">All statuses</option>
          <option value="NEW">New</option>
          <option value="FOLLOW_UP">Follow-up</option>
          <option value="CONVERTED">Converted</option>
          <option value="LOST">Lost</option>
        </select>
      }
    >
      <EnquiriesWidget
        enquiries={enquiries}
        plans={plans}
        loading={loading}
        onRefresh={loadEnquiries}
      />
    </AppShell>
  );
}
