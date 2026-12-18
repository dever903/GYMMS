'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  Upload,
  Printer,
  MessageCircle,
  AlertTriangle,
  X,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { apiFetch, ApiError } from '@/lib/api';
import {
  addDaysToYmd,
  formatCurrency,
  formatDate,
  sanitizeNumberInput,
  sanitizePhone10,
  toIstDateInput,
} from '@/lib/format';
import { useToast } from '@/components/ui/Toast';
import { MemberSearchResult } from '@/types/dashboard';

interface PlanOption {
  id: string;
  name: string;
  price: number | string;
  durationDays: number;
}

interface TrainerOption {
  id: string;
  fullName: string;
  specialization?: string;
}

interface AddMemberModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function AddMemberModal({ open, onClose, onSuccess }: AddMemberModalProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [trainers, setTrainers] = useState<TrainerOption[]>([]);

  // Section A
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [duplicateMember, setDuplicateMember] = useState<MemberSearchResult | null>(null);
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState('');
  const [memberCode, setMemberCode] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [emergencyContactRelation, setEmergencyContactRelation] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');

  // Camera state
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Section B
  const [planId, setPlanId] = useState('');
  const [joinedAt, setJoinedAt] = useState(() => toIstDateInput(new Date()));
  const [startDate, setStartDate] = useState(() => toIstDateInput(new Date()));
  const [endDate, setEndDate] = useState('');
  const [trainerId, setTrainerId] = useState('');

  // Section C
  const [discountType, setDiscountType] = useState<'INR' | 'PCT'>('INR');
  const [discountVal, setDiscountVal] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [paidManuallyEdited, setPaidManuallyEdited] = useState(false);
  const [dueDate, setDueDate] = useState('');
  const [paymentMode, setPaymentMode] = useState('UPI');
  const [paymentDate, setPaymentDate] = useState(() => toIstDateInput(new Date()));
  const [notes, setNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState<{
    memberId: string;
    memberCode: string;
    fullName: string;
    phone: string;
    planName: string;
    finalAmount: number;
    paidAmount: number;
    balanceDue: number;
    paymentMode: string;
    endDate: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    apiFetch<{ plans?: PlanOption[] }>('/plans?isActive=true')
      .then((res) => setPlans(res.plans || []))
      .catch(() => {});
    apiFetch<{ trainers?: TrainerOption[] }>('/trainers')
      .then((res) => setTrainers(res.trainers || []))
      .catch(() => {});
  }, [open]);

  // Live 10-digit duplicate phone check
  useEffect(() => {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) {
      setDuplicateMember(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<{ members: MemberSearchResult[] }>(
          `/dashboard/members/search?q=${encodeURIComponent(digits.slice(-10))}`
        );
        const exact = (res.members || []).find(
          (m) => m.phone.replace(/\D/g, '').slice(-10) === digits.slice(-10)
        );
        setDuplicateMember(exact || null);
      } catch {
        setDuplicateMember(null);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [phone]);

  // Auto-calculate expiry date when plan or startDate changes
  const selectedPlan = plans.find((p) => p.id === planId);
  useEffect(() => {
    if (!selectedPlan || !startDate) return;
    const nextEnd = addDaysToYmd(startDate, selectedPlan.durationDays);
    if (nextEnd) setEndDate(nextEnd);
  }, [selectedPlan, startDate]);

  const planFee = Number(selectedPlan?.price || 0);
  const rawDiscount = Math.max(0, Number(discountVal || 0));
  const discountAmount = Math.min(
    planFee,
    discountType === 'PCT'
      ? Math.round((planFee * Math.min(100, rawDiscount)) / 100)
      : rawDiscount
  );
  const finalAmount = Math.max(0, planFee - discountAmount);
  const paidNum = paidAmount === '' ? 0 : Math.max(0, Number(paidAmount) || 0);
  const balanceDue = Math.max(0, finalAmount - paidNum);

  useEffect(() => {
    if (selectedPlan && !paidManuallyEdited) {
      setPaidAmount(String(finalAmount));
    }
  }, [selectedPlan, finalAmount, paidManuallyEdited]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) stopCamera();
  }, [open]);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch {
      toast({
        title: 'Camera unavailable',
        description: 'Allow camera permission or upload a photo from your device.',
        variant: 'error',
      });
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
      setPhotoUrl(canvas.toDataURL('image/jpeg', 0.85));
    }
    stopCamera();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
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
          setPhotoUrl(canvas.toDataURL('image/jpeg', 0.82));
        } else {
          setPhotoUrl(reader.result as string);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (duplicateMember && !emergencyContactRelation.trim()) {
      toast({
        title: 'Duplicate phone number',
        description: `Phone belongs to ${duplicateMember.fullName}. Enter a relation to share this number.`,
        variant: 'error',
      });
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch<{
        member: { id: string; memberCode: string; fullName: string; phone: string };
      }>('/members', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.replace(/\D/g, '').slice(-10),
          email: email.trim() || undefined,
          gender: gender || undefined,
          memberCode: memberCode.trim() || undefined,
          emergencyContactName: emergencyContactName.trim() || undefined,
          emergencyContactPhone: emergencyContactPhone.trim() || undefined,
          emergencyContactRelation: emergencyContactRelation.trim() || undefined,
          photoUrl: photoUrl || undefined,
          trainerId: trainerId || undefined,
          planId: planId || undefined,
          joinedAt: joinedAt || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          discount: discountAmount,
          paidAmount: planId ? paidNum : undefined,
          dueDate: balanceDue > 0 && dueDate ? dueDate : undefined,
          paymentMode: planId ? paymentMode : undefined,
          paymentMethod: planId ? paymentMode : undefined,
          notes: notes.trim() || undefined,
        }),
      });

      toast({ title: 'Member added successfully', variant: 'success' });
      await queryClient.invalidateQueries();
      onSuccess();
      setReceipt({
        memberId: res.member.id,
        memberCode: res.member.memberCode,
        fullName: res.member.fullName,
        phone: res.member.phone,
        planName: selectedPlan?.name || 'No plan assigned',
        finalAmount,
        paidAmount: planId ? paidNum : 0,
        balanceDue,
        paymentMode,
        endDate,
      });
    } catch (err) {
      toast({
        title: 'Failed to add member',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const resetAndClose = () => {
    stopCamera();
    const todayYmd = toIstDateInput(new Date());
    setReceipt(null);
    setFullName('');
    setPhone('');
    setDuplicateMember(null);
    setEmail('');
    setGender('');
    setMemberCode('');
    setEmergencyContactName('');
    setEmergencyContactPhone('');
    setEmergencyContactRelation('');
    setPhotoUrl('');
    setPlanId('');
    setJoinedAt(todayYmd);
    setStartDate(todayYmd);
    setEndDate('');
    setTrainerId('');
    setDiscountType('INR');
    setDiscountVal('');
    setPaidAmount('');
    setPaidManuallyEdited(false);
    setDueDate('');
    setPaymentMode('UPI');
    setPaymentDate(todayYmd);
    setNotes('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      title={receipt ? 'Admission receipt' : 'Add new member'}
      description={
        receipt
          ? 'Member created and payment recorded.'
          : 'Complete personal, membership, and payment details in one step.'
      }
      maxWidth="xl"
    >
      {receipt ? (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#151F35] dark:bg-[#151F35] p-5 text-sm space-y-2.5">
            <div className="flex justify-between">
              <span className="text-[#8996AD]">Member</span>
              <span className="font-medium text-[#CDB4DB] dark:text-[#F4F7FF]">
                {receipt.fullName} ({receipt.memberCode})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8996AD]">Plan</span>
              <span className="text-[#CDB4DB] dark:text-[#F4F7FF]">{receipt.planName}</span>
            </div>
            {receipt.endDate && (
              <div className="flex justify-between">
                <span className="text-[#8996AD]">Valid until</span>
                <span className="text-[#CDB4DB] dark:text-[#F4F7FF] tabular-nums">
                  {formatDate(receipt.endDate)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[#8996AD]">Paid now ({receipt.paymentMode})</span>
              <span className="font-semibold text-emerald-500 tabular-nums">
                {formatCurrency(receipt.paidAmount)}
              </span>
            </div>
            {receipt.balanceDue > 0 && (
              <div className="flex justify-between">
                <span className="text-[#8996AD]">Balance due</span>
                <span className="font-medium text-amber-500 tabular-nums">
                  {formatCurrency(receipt.balanceDue)}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] px-3.5 py-2 text-sm font-medium text-[#CDB4DB] dark:text-[#F4F7FF]"
            >
              <Printer className="h-4 w-4" strokeWidth={1.5} />
              <span>Print / PDF</span>
            </button>
            <a
              href={`https://wa.me/${receipt.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                `Welcome to IronPulse Fitness, ${receipt.fullName}! Your ID is ${
                  receipt.memberCode
                }. Plan: ${receipt.planName}, Paid: ${formatCurrency(receipt.paidAmount)}.`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-[#CDB4DB] hover:bg-emerald-700"
            >
              <MessageCircle className="h-4 w-4" strokeWidth={1.5} />
              <span>Send on WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={resetAndClose}
              className="rounded-lg bg-[#ffc8dd] px-4 py-2 text-sm font-medium text-[#0A1020] hover:bg-[#ffc8dd]"
            >
              Done
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Section A: Personal & Emergency */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-[#CDB4DB] dark:text-[#F4F7FF] border-b border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] pb-2">
                Personal &amp; emergency details
              </h3>

              {/* Photo capture / upload */}
              <div className="flex items-center gap-4">
                {photoUrl ? (
                  <div className="relative h-16 w-16 shrink-0">
                    <img
                      src={photoUrl}
                      alt="Member preview"
                      className="h-16 w-16 rounded-xl object-cover border border-[#CDB4DB]/[0.08]"
                    />
                    <button
                      type="button"
                      onClick={() => setPhotoUrl('')}
                      className="absolute -right-1.5 -top-1.5 rounded-full bg-rose-600 p-0.5 text-[#CDB4DB]"
                      aria-label="Remove photo"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-[#CDB4DB]/[0.15] bg-[#151F35] dark:bg-[#151F35] text-xs text-[#8996AD]">
                    Photo
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#151F35] px-3 py-1.5 text-xs font-medium text-[#CDB4DB] dark:text-[#F4F7FF]">
                    <Upload className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={cameraActive ? stopCamera : startCamera}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#151F35] px-3 py-1.5 text-xs font-medium text-[#CDB4DB] dark:text-[#F4F7FF]"
                  >
                    <Camera className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>{cameraActive ? 'Close camera' : 'Camera'}</span>
                  </button>
                </div>
              </div>

              {cameraActive && (
                <div className="space-y-2 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] p-3">
                  <video ref={videoRef} autoPlay playsInline className="w-full max-h-44 rounded-lg object-cover" />
                  <button
                    type="button"
                    onClick={capturePhoto}
                    className="w-full rounded-lg bg-[#ffc8dd] py-1.5 text-xs font-medium text-[#0A1020]"
                  >
                    Capture snapshot
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
                    Full name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Aarav Sharma"
                    className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB] dark:text-[#F4F7FF]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
                    10-digit phone *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    maxLength={10}
                    onChange={(e) => setPhone(sanitizePhone10(e.target.value))}
                    placeholder="9876543210"
                    className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm text-[#CDB4DB] dark:text-[#F4F7FF] tabular-nums"
                  />
                  {duplicateMember && (
                    <div className="mt-1.5 space-y-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-300">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          Number belongs to {duplicateMember.fullName} ({duplicateMember.memberCode}). Enter relation to share:
                        </span>
                        <Link
                          href={`/members/${duplicateMember.id}`}
                          className="font-medium underline shrink-0"
                        >
                          Open profile
                        </Link>
                      </div>
                      <input
                        type="text"
                        required
                        value={emergencyContactRelation}
                        onChange={(e) => setEmergencyContactRelation(e.target.value)}
                        placeholder="Relation (e.g. Brother, Sister, Spouse, Father)"
                        className="w-full rounded-lg border border-amber-500/30 bg-[#0A1020] px-2.5 py-1.5 text-xs text-[#CDB4DB]"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
                    Gender
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
                  >
                    <option value="">Select</option>
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
                    Member ID (optional)
                  </label>
                  <input
                    type="text"
                    value={memberCode}
                    onChange={(e) => setMemberCode(e.target.value)}
                    placeholder="Auto (GYM-0001)"
                    className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
                    Emergency relation
                  </label>
                  <input
                    type="text"
                    value={emergencyContactRelation}
                    onChange={(e) => setEmergencyContactRelation(e.target.value)}
                    placeholder="Spouse / Parent"
                    className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
                    Emergency contact name
                  </label>
                  <input
                    type="text"
                    value={emergencyContactName}
                    onChange={(e) => setEmergencyContactName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
                    Joined date
                  </label>
                  <input
                    type="date"
                    value={joinedAt}
                    onChange={(e) => setJoinedAt(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
                    Emergency phone
                  </label>
                  <input
                    type="tel"
                    value={emergencyContactPhone}
                    onChange={(e) => setEmergencyContactPhone(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>
            </div>

            {/* Section B & C: Membership, Trainer & Payment */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-[#CDB4DB] dark:text-[#F4F7FF] border-b border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] pb-2">
                Plan, trainer &amp; payment
              </h3>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
                    Membership plan
                  </label>
                  <select
                    value={planId}
                    onChange={(e) => {
                      setPlanId(e.target.value);
                      setPaidManuallyEdited(false);
                    }}
                    className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
                  >
                    <option value="">No plan (create profile only)</option>
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatCurrency(p.price)} ({p.durationDays}d)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
                    Admission date
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
                    Expiry date (override)
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
                    Assigned trainer (optional)
                  </label>
                  <select
                    value={trainerId}
                    onChange={(e) => setTrainerId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
                  >
                    <option value="">Unassigned</option>
                    {trainers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.fullName} {t.specialization ? `(${t.specialization})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {planId && (
                <div className="rounded-xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#151F35] dark:bg-[#151F35] p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#8996AD]">Plan fee</span>
                    <span className="font-medium tabular-nums">{formatCurrency(planFee)}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#8996AD]">
                        Discount ({discountType === 'INR' ? '₹' : '%'})
                      </label>
                      <div className="mt-1 flex">
                        <input
                          type="number"
                          min="0"
                          value={discountVal}
                          placeholder="0"
                          onChange={(e) => setDiscountVal(sanitizeNumberInput(e.target.value))}
                          className="w-full rounded-l-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-2.5 py-1.5 text-sm tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDiscountType((t) => (t === 'INR' ? 'PCT' : 'INR'))
                          }
                          className="rounded-r-lg border border-l-0 border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-slate-100 dark:bg-[#1B2942] px-2.5 text-xs font-medium"
                        >
                          {discountType === 'INR' ? '₹' : '%'}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#8996AD]">
                        Paid now (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max={finalAmount}
                        value={paidAmount}
                        onChange={(e) => {
                          setPaidManuallyEdited(true);
                          setPaidAmount(e.target.value);
                        }}
                        className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-2.5 py-1.5 text-sm tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#8996AD]">
                        Payment mode
                      </label>
                      <select
                        value={paymentMode}
                        onChange={(e) => setPaymentMode(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-2.5 py-1.5 text-sm"
                      >
                        <option value="UPI">UPI</option>
                        <option value="CASH">Cash</option>
                        <option value="CARD">Card</option>
                        <option value="BANK_TRANSFER">Bank transfer</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#8996AD]">
                        Payment date
                      </label>
                      <input
                        type="date"
                        value={paymentDate}
                        onChange={(e) => setPaymentDate(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-2.5 py-1.5 text-sm"
                      />
                    </div>

                    {balanceDue > 0 && (
                      <div className="col-span-2">
                        <label className="block text-xs font-medium text-amber-500">
                          Balance due: {formatCurrency(balanceDue)} — Next due date
                        </label>
                        <input
                          type="date"
                          value={dueDate}
                          onChange={(e) => setDueDate(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-amber-500/40 bg-[#1B2942] dark:bg-[#0A1020] px-2.5 py-1.5 text-sm"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#CDB4DB] dark:text-[#8996AD]">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#0A1020] px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] pt-4">
            <button
              type="button"
              onClick={resetAndClose}
              className="rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#151F35] px-4 py-2 text-sm font-medium text-[#CDB4DB] dark:text-[#F4F7FF]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || (Boolean(duplicateMember) && !emergencyContactRelation.trim())}
              className="rounded-lg bg-[#ffc8dd] px-5 py-2 text-sm font-medium text-[#0A1020] hover:bg-[#ffc8dd] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save member & generate receipt'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
