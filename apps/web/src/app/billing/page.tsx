'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Receipt,
  IndianRupee,
  RotateCcw,
  CreditCard,
  Eye,
  Pencil,
  Trash2,
  Camera,
  Upload,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { hasModulePermission, useAuth } from '@/lib/auth-context';
import { apiFetch, ApiError } from '@/lib/api';
import {
  addDaysToYmd,
  formatCurrency,
  formatDate,
  formatDateTime,
  sanitizeNumberInput,
  sanitizePhone10,
  toIstDateInput,
} from '@/lib/format';
import { Modal } from '@/components/ui/Modal';
import { MemberPicker } from '@/components/ui/MemberPicker';
import { EmptyState, Skeleton, StatusBadge } from '@/components/ui/Status';
import { useToast } from '@/components/ui/Toast';

interface InvoiceRow {
  id: string;
  invoiceNumber: string;
  memberId: string;
  subtotal: number | string;
  discount: number | string;
  gstRate: number | string;
  gstAmount: number | string;
  totalAmount: number | string;
  paidAmount: number | string;
  dueAmount: number | string;
  status: string;
  dueDate: string;
  issuedAt: string;
  member?: { id: string; fullName: string; memberCode: string; phone?: string };
  payments?: Array<{
    id: string;
    amount: number | string;
    method: string;
    status: string;
    isAdvance: boolean;
    refundedAmount: number | string;
    referenceNumber?: string | null;
    paidAt: string;
  }>;
}

interface BillingResponse {
  invoices: InvoiceRow[];
  summary: {
    totalBilled: number;
    totalCollected: number;
    totalPendingDue: number;
  };
  pagination: { total: number; page: number; limit: number; totalPages: number };
}

interface MemberOption {
  id: string;
  fullName: string;
  memberCode: string;
  phone?: string;
}

interface PlanOption {
  id: string;
  name: string;
  price: number | string;
  durationDays?: number;
}

interface TrainerOption {
  id: string;
  fullName: string;
  specialization?: string;
}

function getCurrentLocalDateTimeInput(): string {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 16);
}

export default function BillingPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canAcceptPayment = hasModulePermission(user, 'payments', 'add');
  const canEditPayment = hasModulePermission(user, 'payments', 'edit');
  const canDeletePayment = hasModulePermission(user, 'payments', 'delete');
  const hideFinancials = Boolean(user?.permissions?.restrictions?.hideFinancials);
  const hideDues = Boolean(user?.permissions?.restrictions?.hideDues);

  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [summary, setSummary] = useState({ totalBilled: 0, totalCollected: 0, totalPendingDue: 0 });
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [trainers, setTrainers] = useState<TrainerOption[]>([]);

  // Modals
  const [acceptOpen, setAcceptOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<InvoiceRow | null>(null);
  const [detailInvoice, setDetailInvoice] = useState<InvoiceRow | null>(null);
  const [eyePayOpen, setEyePayOpen] = useState(false);
  const [eyePayAmount, setEyePayAmount] = useState('');
  const [eyePayMode, setEyePayMode] = useState('UPI');
  const [refundTarget, setRefundTarget] = useState<{ id: string; maxAmount: number } | null>(null);
  const [saving, setSaving] = useState(false);

  // Create invoice form
  const [memberId, setMemberId] = useState('');
  const [subtotal, setSubtotal] = useState('');
  const [discount, setDiscount] = useState('');
  const [gstRate, setGstRate] = useState('18');
  const [notes, setNotes] = useState('');

  // Record payment form
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('UPI');
  const [isAdvance, setIsAdvance] = useState(false);
  const [referenceNumber, setReferenceNumber] = useState('');

  // Edit payment modal
  const [editPayTarget, setEditPayTarget] = useState<{
    id: string;
    amount: number;
    method: string;
    paidAt: string;
    referenceNumber?: string | null;
  } | null>(null);
  const [editPayAmount, setEditPayAmount] = useState('');
  const [editPayMethod, setEditPayMethod] = useState('UPI');
  const [editPayPaidAt, setEditPayPaidAt] = useState('');
  const [editPayRef, setEditPayRef] = useState('');
  const [editPayNotes, setEditPayNotes] = useState('');

  // Refund form
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');

  // Accept manual payment form (existing or new member)
  const [acceptMode, setAcceptMode] = useState<'existing' | 'new'>('existing');
  const [acceptMemberId, setAcceptMemberId] = useState('');
  const [acceptMemberCode, setAcceptMemberCode] = useState('');
  const [acceptInvoiceId, setAcceptInvoiceId] = useState('');
  const [acceptFullName, setAcceptFullName] = useState('');
  const [acceptPhone, setAcceptPhone] = useState('');
  const [acceptDupMember, setAcceptDupMember] = useState<MemberOption | null>(null);
  const [acceptRelation, setAcceptRelation] = useState('');
  const [acceptEmail, setAcceptEmail] = useState('');
  const [acceptPhotoUrl, setAcceptPhotoUrl] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [acceptPlanId, setAcceptPlanId] = useState('');
  const [acceptTrainerId, setAcceptTrainerId] = useState('');
  const [acceptPlanStartDate, setAcceptPlanStartDate] = useState(() => toIstDateInput(new Date()));
  const [acceptPlanEndDate, setAcceptPlanEndDate] = useState('');
  const [acceptSubtotal, setAcceptSubtotal] = useState('');
  const [acceptAmount, setAcceptAmount] = useState('');
  const [acceptDiscount, setAcceptDiscount] = useState('');
  const [acceptGstRate, setAcceptGstRate] = useState('');
  const [gstEnabled, setGstEnabled] = useState(true);
  const [acceptMethod, setAcceptMethod] = useState('UPI');
  const [acceptPaidAt, setAcceptPaidAt] = useState(getCurrentLocalDateTimeInput);
  const [acceptRef, setAcceptRef] = useState('');
  const [acceptNotes, setAcceptNotes] = useState('');

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (statusFilter) params.set('status', statusFilter);
      const res = await apiFetch<BillingResponse>(`/billing/invoices?${params.toString()}`);
      setInvoices(res.invoices || []);
      if (res.summary) setSummary(res.summary);
    } catch (err) {
      toast({
        title: 'Failed to load invoices',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, toast]);

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  useEffect(() => {
    apiFetch<{ members: MemberOption[] }>('/members?limit=100')
      .then((res) => setMembers(res.members || []))
      .catch(() => {});
    apiFetch<{ plans: PlanOption[] }>('/plans')
      .then((res) => setPlans(res.plans || []))
      .catch(() => {});
    apiFetch<{ trainers: TrainerOption[] }>('/trainers')
      .then((res) => setTrainers(res.trainers || []))
      .catch(() => {});
    apiFetch<{ extendedSettings?: { gstEnabled?: boolean } }>('/settings/dashboard')
      .then((res) => {
        const enabled = res.extendedSettings?.gstEnabled !== false;
        setGstEnabled(enabled);
        if (!enabled) {
          setGstRate('0');
          setAcceptGstRate('0');
        }
      })
      .catch(() => {});
  }, []);

  const openInvoiceDetail = async (id: string) => {
    setEyePayOpen(false);
    try {
      const res = await apiFetch<{ invoice: InvoiceRow }>(`/billing/invoices/${id}`);
      setDetailInvoice(res.invoice);
    } catch (err) {
      toast({
        title: 'Failed to load invoice details',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  const handleEyePayDue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailInvoice) return;
    setSaving(true);
    try {
      await apiFetch(`/billing/invoices/${detailInvoice.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(eyePayAmount),
          method: eyePayMode,
        }),
      });
      toast({ title: 'Due payment recorded', variant: 'success' });
      setEyePayOpen(false);
      invalidateBillingSync();
      await openInvoiceDetail(detailInvoice.id);
      loadInvoices();
    } catch (err) {
      toast({
        title: 'Payment failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (!acceptOpen) {
      stopCamera();
    }
  }, [acceptOpen, stopCamera]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 50);
    } catch {
      toast({ title: 'Camera unavailable', variant: 'error' });
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 320;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0, 320, 320);
      setAcceptPhotoUrl(canvas.toDataURL('image/jpeg', 0.85));
    }
    stopCamera();
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 400;
        canvas.height = 400;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const side = Math.min(img.width, img.height);
          const sx = (img.width - side) / 2;
          const sy = (img.height - side) / 2;
          ctx.drawImage(img, sx, sy, side, side, 0, 0, 400, 400);
          setAcceptPhotoUrl(canvas.toDataURL('image/jpeg', 0.82));
        } else {
          setAcceptPhotoUrl(reader.result as string);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    if (!acceptOpen || acceptMode !== 'new' || acceptPhone.length !== 10) {
      setAcceptDupMember(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<{ members: MemberOption[] }>(
          `/dashboard/members/search?q=${encodeURIComponent(acceptPhone)}`
        );
        const exact = (res.members || []).find(
          (m) => (m.phone || '').replace(/\D/g, '').slice(-10) === acceptPhone
        );
        setAcceptDupMember(exact || null);
      } catch {
        setAcceptDupMember(null);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [acceptOpen, acceptMode, acceptPhone]);

  const invalidateBillingSync = () => {
    queryClient.invalidateQueries({ queryKey: ['running-members'] });
    queryClient.invalidateQueries({ queryKey: ['expired-members'] });
    queryClient.invalidateQueries({ queryKey: ['members'] });
    queryClient.invalidateQueries({ queryKey: ['billing'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const handleAcceptPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (acceptMode === 'existing' && !acceptMemberId) {
      toast({ title: 'Select an existing member first', variant: 'error' });
      return;
    }
    if (!acceptMemberCode.trim()) {
      toast({ title: 'Gym ID / Member ID is required', variant: 'error' });
      return;
    }
    if (!acceptInvoiceId && !acceptPlanId) {
      toast({ title: 'Please select a membership plan', variant: 'error' });
      return;
    }
    if (acceptMode === 'new' && acceptPhone.length !== 10) {
      toast({ title: 'Please enter a valid 10-digit mobile number', variant: 'error' });
      return;
    }
    setSaving(true);
    try {
      const paidAtIso = acceptPaidAt ? new Date(acceptPaidAt).toISOString() : new Date().toISOString();
      await apiFetch('/billing/accept-payment', {
        method: 'POST',
        body: JSON.stringify({
          mode: acceptMode,
          memberId: acceptMode === 'existing' ? acceptMemberId : undefined,
          memberCode: acceptMemberCode.trim(),
          invoiceId: acceptMode === 'existing' && acceptInvoiceId ? acceptInvoiceId : undefined,
          fullName: acceptMode === 'new' ? acceptFullName.trim() : undefined,
          phone: acceptMode === 'new' ? acceptPhone.trim() : undefined,
          relation: acceptMode === 'new' && acceptRelation.trim() ? acceptRelation.trim() : undefined,
          email: acceptMode === 'new' && acceptEmail.trim() ? acceptEmail.trim() : undefined,
          photoUrl: acceptMode === 'new' && acceptPhotoUrl ? acceptPhotoUrl : undefined,
          trainerId: acceptTrainerId || undefined,
          planId: acceptPlanId || undefined,
          planStartDate: acceptPlanId ? acceptPlanStartDate : undefined,
          planEndDate: acceptPlanId && acceptPlanEndDate ? acceptPlanEndDate : undefined,
          subtotal: acceptSubtotal ? Number(acceptSubtotal) : undefined,
          amount: Number(acceptAmount || 0),
          discount: Number(acceptDiscount) || 0,
          gstRate: gstEnabled ? Number(acceptGstRate) || 0 : 0,
          method: acceptMethod,
          paidAt: paidAtIso,
          referenceNumber: acceptRef.trim() || undefined,
          notes: acceptNotes.trim() || undefined,
        }),
      });
      toast({ title: 'Payment accepted & recorded', variant: 'success' });
      setAcceptOpen(false);
      setAcceptMemberId('');
      setAcceptMemberCode('');
      setAcceptInvoiceId('');
      setAcceptFullName('');
      setAcceptPhone('');
      setAcceptDupMember(null);
      setAcceptRelation('');
      setAcceptEmail('');
      setAcceptPhotoUrl('');
      stopCamera();
      setAcceptPlanId('');
      setAcceptTrainerId('');
      setAcceptPlanEndDate('');
      setAcceptSubtotal('');
      setAcceptAmount('');
      setAcceptDiscount('');
      setAcceptGstRate('');
      setAcceptRef('');
      setAcceptNotes('');
      setAcceptPaidAt(getCurrentLocalDateTimeInput());
      invalidateBillingSync();
      loadInvoices();
      apiFetch<{ members: MemberOption[] }>('/members?limit=100')
        .then((res) => setMembers(res.members || []))
        .catch(() => {});
    } catch (err) {
      toast({
        title: 'Failed to accept payment',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberId) return;
    setSaving(true);
    try {
      await apiFetch('/billing/invoices', {
        method: 'POST',
        body: JSON.stringify({
          memberId,
          subtotal: Number(subtotal),
          discount: Number(discount) || 0,
          gstRate: Number(gstRate) || 0,
          notes: notes.trim() || undefined,
        }),
      });
      toast({ title: 'Invoice created', variant: 'success' });
      setCreateOpen(false);
      setSubtotal('');
      setDiscount('0');
      setNotes('');
      loadInvoices();
    } catch (err) {
      toast({
        title: 'Failed to create invoice',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    setSaving(true);
    try {
      await apiFetch('/billing/payments', {
        method: 'POST',
        body: JSON.stringify({
          invoiceId: payTarget.id,
          amount: Number(payAmount),
          method: payMethod,
          isAdvance,
          referenceNumber: referenceNumber.trim() || undefined,
        }),
      });
      toast({ title: 'Payment recorded', variant: 'success' });
      setPayTarget(null);
      setReferenceNumber('');
      setIsAdvance(false);
      loadInvoices();
    } catch (err) {
      toast({
        title: 'Payment failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRazorpayOrder = async (invoiceId: string) => {
    try {
      const res = await apiFetch<{ order?: { id: string } }>('/billing/razorpay/order', {
        method: 'POST',
        body: JSON.stringify({ invoiceId }),
      });
      toast({
        title: 'Razorpay order created',
        description: res.order?.id ? `Order ID: ${res.order.id}` : 'Ready for checkout.',
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Razorpay gateway status',
        description:
          err instanceof ApiError
            ? err.message
            : 'Configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env to enable online checkout.',
        variant: 'info',
      });
    }
  };

  const handleDeleteInvoice = async (invoiceId: string) => {
    try {
      await apiFetch(`/billing/invoices/${invoiceId}`, { method: 'DELETE' });
      toast({ title: 'Payment invoice moved to Recycle Bin', variant: 'success' });
      invalidateBillingSync();
      loadInvoices();
    } catch (err) {
      toast({
        title: 'Delete failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  const handleDeletePayment = async (paymentId: string) => {
    try {
      await apiFetch(`/billing/payments/${paymentId}`, { method: 'DELETE' });
      toast({ title: 'Payment moved to Recycle Bin', variant: 'success' });
      if (detailInvoice) openInvoiceDetail(detailInvoice.id);
      loadInvoices();
    } catch (err) {
      toast({
        title: 'Delete failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  const handleEditPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editPayTarget) return;
    setSaving(true);
    try {
      await apiFetch(`/billing/payments/${editPayTarget.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          amount: Number(editPayAmount),
          method: editPayMethod,
          paidAt: editPayPaidAt ? new Date(editPayPaidAt).toISOString() : undefined,
          referenceNumber: editPayRef.trim() || null,
          notes: editPayNotes.trim() || null,
        }),
      });
      toast({ title: 'Payment updated', variant: 'success' });
      setEditPayTarget(null);
      if (detailInvoice) openInvoiceDetail(detailInvoice.id);
      loadInvoices();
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

  const handleRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    setSaving(true);
    try {
      await apiFetch(`/billing/payments/${refundTarget.id}/refund`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(refundAmount),
          reason: refundReason.trim() || undefined,
        }),
      });
      toast({ title: 'Refund processed', variant: 'success' });
      setRefundTarget(null);
      setRefundReason('');
      if (detailInvoice) openInvoiceDetail(detailInvoice.id);
      loadInvoices();
    } catch (err) {
      toast({
        title: 'Refund failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Billing & invoices"
      subtitle={
        gstEnabled
          ? 'GST invoicing, partial/advance payments, refunds, and Razorpay status'
          : 'Invoicing, partial/advance payments, refunds, and Razorpay status'
      }
      actions={
        canAcceptPayment ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setAcceptPaidAt(getCurrentLocalDateTimeInput());
                setAcceptOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D1F568] px-3.5 py-2 text-sm font-semibold text-[#0A1020] hover:opacity-90"
            >
              <IndianRupee className="h-4 w-4" strokeWidth={1.75} />
              <span>Accept payment</span>
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#ffc8dd] px-3.5 py-2 text-sm font-medium text-[#0A1020] hover:opacity-90"
            >
              <Plus className="h-4 w-4" strokeWidth={1.5} />
              <span>New invoice</span>
            </button>
          </div>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {/* Summary KPIs */}
        {!hideFinancials && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 shadow-sm">
              <p className="text-sm text-[#8996AD]">Total invoiced</p>
              <p className="mt-1 text-2xl font-semibold text-[#CDB4DB] tabular-nums">
                {formatCurrency(summary.totalBilled)}
              </p>
            </div>
            <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 shadow-sm">
              <p className="text-sm text-[#8996AD]">Total collected</p>
              <p className="mt-1 text-2xl font-semibold text-emerald-700 tabular-nums">
                {formatCurrency(summary.totalCollected)}
              </p>
            </div>
            {!hideDues && (
              <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 shadow-sm">
                <p className="text-sm text-[#8996AD]">Pending dues</p>
                <p className="mt-1 text-2xl font-semibold text-amber-700 tabular-nums">
                  {formatCurrency(summary.totalPendingDue)}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Filter */}
        <div className="flex items-center justify-between gap-4">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter invoices by status"
            className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-2 text-sm text-[#CDB4DB]"
          >
            <option value="">All invoice statuses</option>
            <option value="ISSUED">Issued</option>
            <option value="PARTIALLY_PAID">Partially paid</option>
            <option value="PAID">Paid</option>
            <option value="OVERDUE">Overdue</option>
            <option value="REFUNDED">Refunded</option>
          </select>
        </div>

        {/* Invoices Table */}
        <div className="overflow-hidden rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] shadow-sm">
          {loading ? (
            <div className="p-6 space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : invoices.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={Receipt}
                title="No invoices found"
                description="Create a GST invoice or assign a membership plan to generate billing records."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#CDB4DB]/[0.08] bg-[#151F35] text-xs font-medium text-[#8996AD]">
                  <tr>
                    <th className="px-4 py-3">Invoice</th>
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3">Payment done</th>
                    {gstEnabled && <th className="px-4 py-3">GST</th>}
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">Paid</th>
                    <th className="px-4 py-3">Due</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-[#151F35]/70">
                      <td className="px-4 py-3 font-mono text-xs text-[#CDB4DB]">
                        {inv.invoiceNumber}
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/members/${inv.memberId}`}
                          className="font-medium text-[#CDB4DB] hover:text-[#ffc8dd]"
                        >
                          {inv.member?.fullName || 'Member'}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-[#8996AD]">
                        {inv.payments && inv.payments.length > 0 ? (
                          <div>
                            <p className="text-xs font-medium text-[#CDB4DB] tabular-nums">
                              {formatDateTime(inv.payments[0].paidAt)}
                            </p>
                            <p className="text-[11px] text-[#8996AD]">{inv.payments[0].method}</p>
                          </div>
                        ) : (
                          <div>
                            <p className="text-xs text-[#8996AD]">{formatDate(inv.issuedAt)}</p>
                            <p className="text-[11px] text-amber-400">Unpaid</p>
                          </div>
                        )}
                      </td>
                      {gstEnabled && (
                        <td className="px-4 py-3 text-[#8996AD] tabular-nums">
                          {formatCurrency(inv.gstAmount)} ({inv.gstRate}%)
                        </td>
                      )}
                      <td className="px-4 py-3 font-medium text-[#CDB4DB] tabular-nums">
                        {formatCurrency(inv.totalAmount)}
                      </td>
                      <td className="px-4 py-3 text-emerald-700 tabular-nums">
                        {formatCurrency(inv.paidAmount)}
                      </td>
                      <td className="px-4 py-3 text-amber-700 tabular-nums">
                        {formatCurrency(inv.dueAmount)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={inv.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openInvoiceDetail(inv.id)}
                            className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-1.5 text-[#8996AD] hover:bg-[#151F35]"
                            title="View payments & refunds"
                          >
                            <Eye className="h-3.5 w-3.5" strokeWidth={1.5} />
                          </button>
                          {Number(inv.dueAmount) > 0 && canAcceptPayment && (
                            <button
                              type="button"
                              onClick={() => handleRazorpayOrder(inv.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-2.5 py-1 text-xs font-medium text-[#CDB4DB] hover:bg-[#151F35]"
                              title="Create Razorpay payment order"
                            >
                              <CreditCard className="h-3 w-3" strokeWidth={1.5} />
                              <span>Online</span>
                            </button>
                          )}
                          {canDeletePayment && (
                            <button
                              type="button"
                              onClick={() => handleDeleteInvoice(inv.id)}
                              className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                              title="Delete payment / invoice"
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                            </button>
                          )}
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

      {/* Accept Payment Modal (Existing or New Member) */}
      <Modal
        open={acceptOpen}
        onClose={() => setAcceptOpen(false)}
        title="Accept manual payment"
        maxWidth="lg"
      >
        <form onSubmit={handleAcceptPayment} className="space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-1">
            <button
              type="button"
              onClick={() => setAcceptMode('existing')}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                acceptMode === 'existing'
                  ? 'bg-[#ffc8dd] text-[#0A1020]'
                  : 'text-[#8996AD] hover:text-[#CDB4DB]'
              }`}
            >
              Existing member
            </button>
            <button
              type="button"
              onClick={() => {
                setAcceptMode('new');
                setAcceptInvoiceId('');
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                acceptMode === 'new'
                  ? 'bg-[#ffc8dd] text-[#0A1020]'
                  : 'text-[#8996AD] hover:text-[#CDB4DB]'
              }`}
            >
              Add new member
            </button>
          </div>

          {acceptMode === 'existing' ? (
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-[#CDB4DB] mb-1">
                  Select member (name, phone, or ID)
                </label>
                <MemberPicker
                  members={members}
                  value={acceptMemberId}
                  onChange={(id) => {
                    setAcceptMemberId(id);
                    const matched = members.find((m) => m.id === id);
                    setAcceptMemberCode(matched?.memberCode || '');
                    setAcceptInvoiceId('');
                  }}
                  placeholder="Search member..."
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#8996AD] mb-1">
                  Gym ID / Member ID *
                </label>
                <input
                  type="text"
                  required
                  value={acceptMemberCode}
                  onChange={(e) => setAcceptMemberCode(e.target.value)}
                  placeholder="e.g. GYM-0001"
                  className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
                />
              </div>
              {acceptMemberId &&
                invoices.filter((inv) => inv.memberId === acceptMemberId && Number(inv.dueAmount) > 0)
                  .length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-[#8996AD] mb-1">
                      Apply to open invoice (optional)
                    </label>
                    <select
                      value={acceptInvoiceId}
                      onChange={(e) => {
                        const invId = e.target.value;
                        setAcceptInvoiceId(invId);
                        const match = invoices.find((i) => i.id === invId);
                        if (match) setAcceptAmount(String(match.dueAmount));
                      }}
                      className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
                    >
                      <option value="">Create new payment invoice</option>
                      {invoices
                        .filter((inv) => inv.memberId === acceptMemberId && Number(inv.dueAmount) > 0)
                        .map((inv) => (
                          <option key={inv.id} value={inv.id}>
                            {inv.invoiceNumber} — Due {formatCurrency(inv.dueAmount)}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              {!acceptInvoiceId && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-[#8996AD] mb-1">
                      Set Plan *
                    </label>
                    <select
                      required
                      value={acceptPlanId}
                      onChange={(e) => {
                        const pid = e.target.value;
                        setAcceptPlanId(pid);
                        const p = plans.find((x) => x.id === pid);
                        if (p) {
                          const fee = Number(p.price || 0);
                          const disc = Math.min(fee, Number(acceptDiscount || 0));
                          const net = Math.max(0, fee - disc);
                          setAcceptSubtotal(String(fee));
                          setAcceptAmount(String(net));
                          if (acceptPlanStartDate) {
                            setAcceptPlanEndDate(addDaysToYmd(acceptPlanStartDate, p.durationDays || 30));
                          }
                        }
                      }}
                      className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
                    >
                      <option value="">Select a plan...</option>
                      {plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({formatCurrency(p.price)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#8996AD] mb-1">
                      Trainer (optional)
                    </label>
                    <select
                      value={acceptTrainerId}
                      onChange={(e) => setAcceptTrainerId(e.target.value)}
                      className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
                    >
                      <option value="">Unassigned</option>
                      {trainers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#8996AD] mb-1">
                      Plan starting date
                    </label>
                    <input
                      type="date"
                      value={acceptPlanStartDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAcceptPlanStartDate(val);
                        const p = plans.find((x) => x.id === acceptPlanId);
                        if (p && val) {
                          setAcceptPlanEndDate(addDaysToYmd(val, p.durationDays || 30));
                        }
                      }}
                      className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#8996AD] mb-1">
                      Plan end date
                    </label>
                    <input
                      type="date"
                      value={acceptPlanEndDate}
                      onChange={(e) => setAcceptPlanEndDate(e.target.value)}
                      className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-3">
                {acceptPhotoUrl ? (
                  <img
                    src={acceptPhotoUrl}
                    alt="Member preview"
                    className="h-12 w-12 rounded-xl object-cover border border-[#CDB4DB]/[0.12]"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0A1020] text-xs text-[#8996AD]">
                    Photo
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.1] bg-[#0A1020] px-2.5 py-1.5 text-xs text-[#CDB4DB]">
                    <Upload className="h-3.5 w-3.5 text-[#ffc8dd]" />
                    <span>Browse</span>
                    <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
                  </label>
                  <button
                    type="button"
                    onClick={cameraActive ? stopCamera : startCamera}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.1] bg-[#0A1020] px-2.5 py-1.5 text-xs text-[#CDB4DB]"
                  >
                    <Camera className="h-3.5 w-3.5 text-[#D1F568]" />
                    <span>{cameraActive ? 'Close camera' : 'Camera'}</span>
                  </button>
                  {acceptPhotoUrl && (
                    <button
                      type="button"
                      onClick={() => setAcceptPhotoUrl('')}
                      className="rounded-lg p-1 text-rose-400 hover:bg-rose-500/10"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                {cameraActive && (
                  <div className="w-full space-y-2 pt-2">
                    <video ref={videoRef} autoPlay playsInline className="w-full max-h-48 rounded-lg bg-black object-cover" />
                    <button
                      type="button"
                      onClick={capturePhoto}
                      className="rounded-lg bg-[#D1F568] px-3 py-1.5 text-xs font-semibold text-[#0A1020]"
                    >
                      Capture photo
                    </button>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#8996AD] mb-1">
                  Gym ID / Member ID *
                </label>
                <input
                  type="text"
                  required
                  value={acceptMemberCode}
                  onChange={(e) => setAcceptMemberCode(e.target.value)}
                  placeholder="e.g. GYM-0001"
                  className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#8996AD] mb-1">
                  Full name *
                </label>
                <input
                  type="text"
                  required
                  value={acceptFullName}
                  onChange={(e) => setAcceptFullName(e.target.value)}
                  placeholder="e.g. Rohit Sharma"
                  className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#8996AD] mb-1">
                  Mobile number *
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  minLength={10}
                  maxLength={10}
                  required
                  value={acceptPhone}
                  onChange={(e) => {
                    setAcceptPhone(sanitizePhone10(e.target.value));
                    setAcceptRelation('');
                  }}
                  placeholder="9876543210"
                  className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
                />
                {acceptPhone.length === 10 && acceptDupMember && (
                  <div className="mt-1.5 space-y-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-300">
                    <p>
                      Number belongs to <strong>{acceptDupMember.fullName}</strong> ({acceptDupMember.memberCode}). Enter relation to share:
                    </p>
                    <input
                      type="text"
                      required
                      value={acceptRelation}
                      onChange={(e) => setAcceptRelation(e.target.value)}
                      placeholder="Relation (e.g. Brother, Sister, Spouse)"
                      className="w-full rounded-lg border border-amber-500/30 bg-[#0A1020] px-2.5 py-1.5 text-xs text-[#CDB4DB]"
                    />
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-[#8996AD] mb-1">
                  Email (optional)
                </label>
                <input
                  type="email"
                  value={acceptEmail}
                  onChange={(e) => setAcceptEmail(e.target.value)}
                  placeholder="rohit@example.com"
                  className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#8996AD] mb-1">
                  Set Plan *
                </label>
                <select
                  required
                  value={acceptPlanId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setAcceptPlanId(pid);
                    const p = plans.find((x) => x.id === pid);
                    if (p) {
                      const fee = Number(p.price || 0);
                      const disc = Math.min(fee, Number(acceptDiscount || 0));
                      const net = Math.max(0, fee - disc);
                      setAcceptSubtotal(String(fee));
                      setAcceptAmount(String(net));
                      if (acceptPlanStartDate) {
                        setAcceptPlanEndDate(addDaysToYmd(acceptPlanStartDate, p.durationDays || 30));
                      }
                    }
                  }}
                  className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
                >
                  <option value="">Select a plan...</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatCurrency(p.price)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#8996AD] mb-1">
                  Trainer (optional)
                </label>
                <select
                  value={acceptTrainerId}
                  onChange={(e) => setAcceptTrainerId(e.target.value)}
                  className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
                >
                  <option value="">Unassigned</option>
                  {trainers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName}
                    </option>
                  ))}
                </select>
              </div>
              {!acceptInvoiceId && (
                <div>
                  <label className="block text-xs font-medium text-[#8996AD] mb-1">
                    Plan starting date
                  </label>
                  <input
                    type="date"
                    value={acceptPlanStartDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAcceptPlanStartDate(val);
                      const p = plans.find((x) => x.id === acceptPlanId);
                      if (p && val) {
                        setAcceptPlanEndDate(addDaysToYmd(val, p.durationDays || 30));
                      }
                    }}
                    className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
                  />
                </div>
              )}
              {!acceptInvoiceId && (
                <div>
                  <label className="block text-xs font-medium text-[#8996AD] mb-1">
                    Plan end date
                  </label>
                  <input
                    type="date"
                    value={acceptPlanEndDate}
                    onChange={(e) => setAcceptPlanEndDate(e.target.value)}
                    className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
                  />
                </div>
              )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {!acceptInvoiceId && (
              <div>
                <label className="block text-xs font-medium text-[#8996AD] mb-1">
                  Total fee / bill (₹)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={acceptSubtotal}
                  onChange={(e) => {
                    const val = sanitizeNumberInput(e.target.value);
                    setAcceptSubtotal(val);
                    const fee = Number(val || 0);
                    const disc = Math.min(fee, Number(acceptDiscount || 0));
                    const rate = gstEnabled ? Number(acceptGstRate || 0) : 0;
                    const taxable = Math.max(0, fee - disc);
                    const net = Number((taxable + (taxable * rate) / 100).toFixed(2));
                    if (val !== '') setAcceptAmount(String(net));
                  }}
                  placeholder="e.g. 2500"
                  className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB] tabular-nums"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-[#8996AD] mb-1">
                Amount received (₹) *
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={acceptAmount}
                onChange={(e) => setAcceptAmount(sanitizeNumberInput(e.target.value))}
                placeholder="2500"
                className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8996AD] mb-1">
                Payment mode
              </label>
              <select
                value={acceptMethod}
                onChange={(e) => setAcceptMethod(e.target.value)}
                className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
              >
                <option value="UPI">UPI</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
                <option value="BANK_TRANSFER">Bank transfer</option>
                <option value="ONLINE">Online</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8996AD] mb-1">
                Payment date &amp; time *
              </label>
              <input
                type="datetime-local"
                required
                value={acceptPaidAt}
                onChange={(e) => setAcceptPaidAt(e.target.value)}
                className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB] tabular-nums"
              />
            </div>
          </div>

          {!acceptInvoiceId && (
            <div className="space-y-3">
              <div className={`grid gap-3 ${gstEnabled ? 'grid-cols-2' : 'grid-cols-1'}`}>
                <div>
                  <label className="block text-xs font-medium text-[#8996AD] mb-1">
                    Discount (₹)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={acceptDiscount}
                    placeholder="0"
                    onChange={(e) => {
                      const val = sanitizeNumberInput(e.target.value);
                      setAcceptDiscount(val);
                      const fee = Number(acceptSubtotal || 0);
                      if (fee > 0) {
                        const disc = Math.min(fee, Number(val || 0));
                        const rate = gstEnabled ? Number(acceptGstRate || 0) : 0;
                        const taxable = Math.max(0, fee - disc);
                        const net = Number((taxable + (taxable * rate) / 100).toFixed(2));
                        setAcceptAmount(String(net));
                      }
                    }}
                    className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB] tabular-nums"
                  />
                </div>
                {gstEnabled && (
                  <div>
                    <label className="block text-xs font-medium text-[#8996AD] mb-1">GST (%)</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={acceptGstRate}
                      placeholder="0"
                      onChange={(e) => {
                        const val = sanitizeNumberInput(e.target.value);
                        setAcceptGstRate(val);
                        const fee = Number(acceptSubtotal || 0);
                        if (fee > 0) {
                          const disc = Math.min(fee, Number(acceptDiscount || 0));
                          const taxable = Math.max(0, fee - disc);
                          const net = Number((taxable + (taxable * Number(val || 0)) / 100).toFixed(2));
                          setAcceptAmount(String(net));
                        }
                      }}
                      className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB] tabular-nums"
                    />
                  </div>
                )}
              </div>
              {(() => {
                const fee = Number(acceptSubtotal || acceptAmount || 0);
                const disc = Math.min(fee, Math.max(0, Number(acceptDiscount || 0)));
                const taxable = Math.max(0, fee - disc);
                const rate = gstEnabled ? Math.max(0, Number(acceptGstRate || 0)) : 0;
                const gstAmt = Number(((taxable * rate) / 100).toFixed(2));
                const net = Number((taxable + gstAmt).toFixed(2));
                const paid = Number(acceptAmount || 0);
                const due = Math.max(0, Number((net - paid).toFixed(2)));
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] px-3.5 py-2 text-xs">
                    <span className="text-[#8996AD]">
                      Fee {formatCurrency(fee)} − Discount {formatCurrency(disc)}
                      {gstEnabled ? ` + GST ${formatCurrency(gstAmt)}` : ''}
                    </span>
                    <span className="font-semibold text-[#CDB4DB] tabular-nums">
                      Net: {formatCurrency(net)} · Due: <span className="text-amber-300">{formatCurrency(due)}</span>
                    </span>
                  </div>
                );
              })()}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#8996AD] mb-1">
                Reference / UTR (optional)
              </label>
              <input
                type="text"
                value={acceptRef}
                onChange={(e) => setAcceptRef(e.target.value)}
                placeholder="UPI ref or receipt #"
                className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8996AD] mb-1">
                Notes (optional)
              </label>
              <input
                type="text"
                value={acceptNotes}
                onChange={(e) => setAcceptNotes(e.target.value)}
                placeholder="Paid at reception counter"
                className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setAcceptOpen(false)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-4 py-2 text-sm font-medium text-[#CDB4DB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#D1F568] px-4 py-2 text-sm font-semibold text-[#0A1020] hover:opacity-90 disabled:opacity-50"
            >
              {saving ? 'Recording...' : 'Accept & record payment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Invoice Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create GST invoice">
        <form onSubmit={handleCreateInvoice} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#CDB4DB] mb-1">Member</label>
            <MemberPicker
              members={members}
              value={memberId}
              onChange={setMemberId}
              placeholder="Search member by name, mobile, or ID..."
            />
          </div>
          <div className={`grid grid-cols-1 gap-4 ${gstEnabled ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Subtotal (₹)</label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={subtotal}
                onChange={(e) => setSubtotal(e.target.value.replace(/[^0-9.]/g, ''))}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#CDB4DB]">Discount (₹)</label>
              <input
                type="text"
                inputMode="decimal"
                value={discount}
                onChange={(e) => setDiscount(e.target.value.replace(/[^0-9.]/g, ''))}
                className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB] tabular-nums"
              />
            </div>
            {gstEnabled && (
              <div>
                <label className="block text-sm font-medium text-[#CDB4DB]">GST (%)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={gstRate}
                  onChange={(e) => setGstRate(e.target.value.replace(/[^0-9.]/g, ''))}
                  className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB] tabular-nums"
                />
              </div>
            )}
          </div>
          {(() => {
            const sub = Number(subtotal || 0);
            const disc = Math.min(sub, Math.max(0, Number(discount || 0)));
            const taxable = Math.max(0, sub - disc);
            const rate = gstEnabled ? Math.max(0, Number(gstRate || 0)) : 0;
            const gstAmt = Number(((taxable * rate) / 100).toFixed(2));
            const total = Number((taxable + gstAmt).toFixed(2));
            return (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] px-3.5 py-2 text-xs">
                <span className="text-[#8996AD]">
                  Subtotal {formatCurrency(sub)} − Discount {formatCurrency(disc)}
                  {gstEnabled ? ` + GST ${formatCurrency(gstAmt)}` : ''}
                </span>
                <span className="font-semibold text-[#D1F568] tabular-nums">
                  Final Total: {formatCurrency(total)}
                </span>
              </div>
            );
          })()}
          <div>
            <label className="block text-sm font-medium text-[#CDB4DB]">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Personal training package / locker fee"
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-4 py-2 text-sm font-medium text-[#CDB4DB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020] hover:opacity-90 disabled:opacity-50"
            >
              {saving ? 'Creating...' : 'Create invoice'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Record payment · ${payTarget?.invoiceNumber || ''}`}
        maxWidth="sm"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#CDB4DB]">Amount (₹)</label>
            <input
              type="number"
              min="1"
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm tabular-nums"
            />
            {payTarget && (
              <p className="mt-1 text-xs text-[#8996AD] tabular-nums">
                Remaining due: {formatCurrency(payTarget.dueAmount)}
              </p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-[#CDB4DB]">Payment method</label>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-2 text-sm"
            >
              <option value="UPI">UPI</option>
              <option value="CASH">Cash</option>
              <option value="CARD">Card</option>
              <option value="BANK_TRANSFER">Bank transfer</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#CDB4DB]">
              Reference number (optional)
            </label>
            <input
              type="text"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="UPI transaction ID / receipt #"
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-[#CDB4DB] cursor-pointer">
            <input
              type="checkbox"
              checked={isAdvance}
              onChange={(e) => setIsAdvance(e.target.checked)}
              className="rounded border-slate-300 text-[#ffc8dd]"
            />
            <span>Mark as advance payment</span>
          </label>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setPayTarget(null)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-4 py-2 text-sm font-medium text-[#CDB4DB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020] hover:opacity-90 disabled:opacity-50"
            >
              {saving ? 'Recording...' : 'Record payment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Invoice Detail & Refunds Modal */}
      <Modal
        open={Boolean(detailInvoice)}
        onClose={() => setDetailInvoice(null)}
        title={`Invoice ${detailInvoice?.invoiceNumber || ''}`}
        maxWidth="lg"
      >
        {detailInvoice && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#151F35] p-3 text-sm">
              <div>
                <p className="text-xs text-[#8996AD]">Total</p>
                <p className="font-medium tabular-nums">
                  {formatCurrency(detailInvoice.totalAmount)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#8996AD]">Paid</p>
                <p className="font-medium text-emerald-700 tabular-nums">
                  {formatCurrency(detailInvoice.paidAmount)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#8996AD]">Due</p>
                <p className="font-medium text-amber-400 tabular-nums">
                  {formatCurrency(detailInvoice.dueAmount)}
                </p>
              </div>
            </div>

            {Number(detailInvoice.dueAmount) > 0 && canAcceptPayment && (
              <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-3.5">
                {!eyePayOpen ? (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-[#8996AD]">
                      Remaining balance: {formatCurrency(detailInvoice.dueAmount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEyePayAmount(String(detailInvoice.dueAmount));
                        setEyePayMode('UPI');
                        setEyePayOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#D1F568] px-3 py-1.5 text-xs font-semibold text-[#0A1020]"
                    >
                      <IndianRupee className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>Pay due</span>
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleEyePayDue} className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#CDB4DB]">
                        Pay due · Due {formatCurrency(detailInvoice.dueAmount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEyePayOpen(false)}
                        className="text-xs text-[#8996AD] hover:text-[#CDB4DB]"
                      >
                        Cancel
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <input
                        type="number"
                        min="1"
                        max={Number(detailInvoice.dueAmount)}
                        step="0.01"
                        required
                        value={eyePayAmount}
                        onChange={(e) => setEyePayAmount(e.target.value)}
                        placeholder="Amount to pay"
                        className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-1.5 text-sm text-[#CDB4DB] tabular-nums"
                      />
                      <select
                        value={eyePayMode}
                        onChange={(e) => setEyePayMode(e.target.value)}
                        className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-1.5 text-sm text-[#CDB4DB]"
                      >
                        <option value="UPI">UPI</option>
                        <option value="CASH">Cash</option>
                        <option value="CARD">Card</option>
                        <option value="BANK_TRANSFER">Bank transfer</option>
                        <option value="ONLINE">Online</option>
                      </select>
                      <button
                        type="submit"
                        disabled={saving}
                        className="rounded-lg bg-[#D1F568] px-3 py-1.5 text-xs font-semibold text-[#0A1020] disabled:opacity-50"
                      >
                        {saving ? 'Recording...' : 'Confirm payment'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            <div>
              <h3 className="text-sm font-medium text-[#CDB4DB] mb-2">Payments</h3>
              {(detailInvoice.payments?.length ?? 0) === 0 ? (
                <p className="text-sm text-[#8996AD]">No payments recorded for this invoice.</p>
              ) : (
                <div className="divide-y divide-slate-100 border border-[#CDB4DB]/[0.08] rounded-lg">
                  {detailInvoice.payments!.map((p) => {
                    const refundable = Number(p.amount) - Number(p.refundedAmount || 0);
                    return (
                      <div key={p.id} className="flex items-center justify-between p-3 text-sm">
                        <div>
                          <p className="font-medium text-[#CDB4DB] tabular-nums">
                            {formatCurrency(p.amount)} · {p.method}
                          </p>
                          <p className="text-xs text-[#8996AD]">
                            {formatDateTime(p.paidAt)}
                            {Number(p.refundedAmount) > 0
                              ? ` · Refunded ${formatCurrency(p.refundedAmount)}`
                              : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={p.status} />
                          {canEditPayment && (
                            <button
                              type="button"
                              onClick={() => {
                                const dt = new Date(p.paidAt);
                                const local = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000)
                                  .toISOString()
                                  .slice(0, 16);
                                setEditPayTarget({
                                  id: p.id,
                                  amount: Number(p.amount),
                                  method: p.method,
                                  paidAt: p.paidAt,
                                  referenceNumber: p.referenceNumber,
                                });
                                setEditPayAmount(String(p.amount));
                                setEditPayMethod(p.method);
                                setEditPayPaidAt(local);
                                setEditPayRef(p.referenceNumber || '');
                                setEditPayNotes('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] px-2 py-1 text-xs text-[#CDB4DB] hover:bg-[#151F35]"
                            >
                              <Pencil className="h-3 w-3" strokeWidth={1.5} />
                              <span>Edit</span>
                            </button>
                          )}
                          {refundable > 0 && p.status !== 'REFUNDED' && canEditPayment && (
                            <button
                              type="button"
                              onClick={() => {
                                setRefundTarget({ id: p.id, maxAmount: refundable });
                                setRefundAmount(String(refundable));
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] px-2 py-1 text-xs text-[#CDB4DB] hover:bg-[#151F35]"
                            >
                              <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                              <span>Refund</span>
                            </button>
                          )}
                          {canDeletePayment && (
                            <button
                              type="button"
                              onClick={() => handleDeletePayment(p.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-xs text-rose-300 hover:bg-rose-500/20"
                            >
                              <Trash2 className="h-3 w-3" strokeWidth={1.5} />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Payment Modal */}
      <Modal
        open={Boolean(editPayTarget)}
        onClose={() => setEditPayTarget(null)}
        title="Edit payment record"
        maxWidth="sm"
      >
        <form onSubmit={handleEditPayment} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#8996AD] mb-1">Amount (₹) *</label>
            <input
              type="text"
              inputMode="decimal"
              required
              value={editPayAmount}
              onChange={(e) => setEditPayAmount(e.target.value.replace(/[^0-9.]/g, ''))}
              className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB] tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#8996AD] mb-1">Payment mode</label>
            <select
              value={editPayMethod}
              onChange={(e) => setEditPayMethod(e.target.value)}
              className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
            >
              <option value="UPI">UPI</option>
              <option value="CASH">Cash</option>
              <option value="CARD">Card</option>
              <option value="BANK_TRANSFER">Bank transfer</option>
              <option value="ONLINE">Online</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#8996AD] mb-1">Payment date &amp; time</label>
            <input
              type="datetime-local"
              value={editPayPaidAt}
              onChange={(e) => setEditPayPaidAt(e.target.value)}
              className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB] tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#8996AD] mb-1">Reference / UTR</label>
            <input
              type="text"
              value={editPayRef}
              onChange={(e) => setEditPayRef(e.target.value)}
              className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#8996AD] mb-1">Edit note</label>
            <input
              type="text"
              value={editPayNotes}
              onChange={(e) => setEditPayNotes(e.target.value)}
              placeholder="Reason for edit"
              className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditPayTarget(null)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] px-4 py-2 text-xs text-[#CDB4DB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-xs font-semibold text-[#0A1020] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save payment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Refund Modal */}
      <Modal
        open={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title="Process refund"
        maxWidth="sm"
      >
        <form onSubmit={handleRefund} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#CDB4DB]">Refund amount (₹)</label>
            <input
              type="number"
              min="1"
              max={refundTarget?.maxAmount}
              required
              value={refundAmount}
              onChange={(e) => setRefundAmount(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#CDB4DB]">Reason</label>
            <input
              type="text"
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="Duplicate charge / membership cancellation"
              className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setRefundTarget(null)}
              className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-4 py-2 text-sm font-medium text-[#CDB4DB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-[#CDB4DB] hover:bg-rose-700 disabled:opacity-50"
            >
              {saving ? 'Processing...' : 'Confirm refund'}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
