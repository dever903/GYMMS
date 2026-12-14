'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Dumbbell, MailCheck, RefreshCw } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { getHomeRouteForRole, useAuth, AuthUser } from '@/lib/auth-context';
import { useToast } from '@/components/ui/Toast';

function VerifyOtpForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { setSession } = useAuth();
  const { toast } = useToast();

  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [otp, setOtp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await apiFetch<{
        accessToken?: string;
        refreshToken?: string;
        user?: AuthUser;
        data?: { accessToken?: string; refreshToken?: string; user?: AuthUser };
      }>('/auth/verify-otp', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ email: email.trim(), otp: otp.trim() }),
      });

      const accessToken = res.accessToken || res.data?.accessToken;
      const refreshToken = res.refreshToken || res.data?.refreshToken;
      const verifiedUser = res.user || res.data?.user;

      toast({ title: 'Email verified', variant: 'success' });

      if (accessToken && verifiedUser) {
        setSession(accessToken, refreshToken, verifiedUser);
        router.push(getHomeRouteForRole(verifiedUser.role));
      } else {
        router.push('/login');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Invalid or expired OTP');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!email.trim()) {
      setError('Enter your email address first.');
      return;
    }
    setResending(true);
    setError(null);
    try {
      await apiFetch('/auth/resend-otp', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ email: email.trim() }),
      });
      toast({ title: 'Verification code sent', variant: 'info' });
      setCooldown(60);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to resend OTP');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-6 sm:p-8 shadow-sm">
      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#CDB4DB]/[0.08] bg-[#151F35] text-[#CDB4DB]">
        <MailCheck className="h-5 w-5" strokeWidth={1.5} />
      </div>

      <h1 className="mt-4 text-xl font-semibold text-[#CDB4DB]">Verify your email</h1>
      <p className="mt-1 text-sm text-[#8996AD]">
        Enter the 6-digit verification code sent to your email address.
      </p>

      {error && (
        <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
          {error}
        </div>
      )}

      <form onSubmit={handleVerify} className="mt-6 space-y-4">
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-[#CDB4DB]">
            Email address
          </label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="owner@ironworks.in"
            className="mt-1.5 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3.5 py-2 text-sm text-[#CDB4DB] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          />
        </div>

        <div>
          <label htmlFor="otp" className="block text-sm font-medium text-[#CDB4DB]">
            6-digit code
          </label>
          <input
            id="otp"
            type="text"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="123456"
            className="mt-1.5 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3.5 py-2 font-mono text-base tracking-widest text-[#CDB4DB] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || otp.length !== 6}
          className="w-full rounded-lg bg-[#ffc8dd] px-4 py-2.5 text-sm font-medium text-[#0A1020] hover:opacity-90 transition-colors disabled:opacity-60"
        >
          {submitting ? 'Verifying...' : 'Verify email'}
        </button>
      </form>

      <div className="mt-5 flex items-center justify-between border-t border-[#CDB4DB]/[0.08] pt-4 text-sm">
        <button
          type="button"
          onClick={handleResend}
          disabled={resending || cooldown > 0}
          className="inline-flex items-center gap-1.5 font-medium text-[#CDB4DB] hover:text-[#CDB4DB] disabled:opacity-50"
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>{cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}</span>
        </button>

        <Link href="/login" className="font-medium text-[#ffc8dd] hover:text-[#1D4ED8]">
          Back to sign in
        </Link>
      </div>
    </div>
  );
}

export default function VerifyOtpPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0A1020] px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F172A] text-[#CDB4DB]">
            <Dumbbell className="h-5 w-5" strokeWidth={1.5} />
          </div>
          <div>
            <span className="block text-base font-semibold text-[#CDB4DB]">GYM OS</span>
            <span className="block text-xs text-[#8996AD]">Gym operations platform</span>
          </div>
        </div>
        <Suspense
          fallback={
            <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-8 text-sm text-[#8996AD]">
              Loading verification form...
            </div>
          }
        >
          <VerifyOtpForm />
        </Suspense>
      </div>
    </div>
  );
}
