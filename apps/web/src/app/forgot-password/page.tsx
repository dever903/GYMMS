'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Dumbbell, KeyRound, ArrowRight, ArrowLeft } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useToast } from '@/components/ui/Toast';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [step, setStep] = useState<'email' | 'reset'>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/auth/forgot-password', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ email: email.trim() }),
      });
      toast({
        title: 'Reset code sent',
        description: 'Check your email (or dev server console) for the 6-digit OTP.',
        variant: 'info',
      });
      setStep('reset');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to send reset code');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch('/auth/reset-password', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          email: email.trim(),
          otp: otp.trim(),
          newPassword,
        }),
      });
      toast({
        title: 'Password updated',
        description: 'You can now sign in with your new password.',
        variant: 'success',
      });
      router.push('/login');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Invalid or expired OTP');
    } finally {
      setSubmitting(false);
    }
  };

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

        <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-6 sm:p-8 shadow-sm">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#CDB4DB]/[0.08] bg-[#151F35] text-[#CDB4DB]">
            <KeyRound className="h-5 w-5" strokeWidth={1.5} />
          </div>

          <h1 className="mt-4 text-xl font-semibold text-[#CDB4DB]">
            {step === 'email' ? 'Reset your password' : 'Enter verification code'}
          </h1>
          <p className="mt-1 text-sm text-[#8996AD]">
            {step === 'email'
              ? 'Enter your account email and we will send a 6-digit verification code.'
              : `Enter the 6-digit code sent to ${email} and choose a new password.`}
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}

          {step === 'email' ? (
            <form onSubmit={handleRequestOtp} className="mt-6 space-y-4">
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
                  placeholder="rahul@gmail.com"
                  className="mt-1.5 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3.5 py-2 text-sm text-[#CDB4DB] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#ffc8dd] px-4 py-2.5 text-sm font-medium text-[#0A1020] hover:opacity-90 transition-colors disabled:opacity-60"
              >
                <span>{submitting ? 'Sending code...' : 'Send reset code'}</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="mt-6 space-y-4">
              <div>
                <label htmlFor="otp" className="block text-sm font-medium text-[#CDB4DB]">
                  6-digit OTP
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

              <div>
                <label htmlFor="newPassword" className="block text-sm font-medium text-[#CDB4DB]">
                  New password
                </label>
                <input
                  id="newPassword"
                  type="password"
                  minLength={6}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="mt-1.5 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3.5 py-2 text-sm text-[#CDB4DB] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="confirmPassword"
                  className="block text-sm font-medium text-[#CDB4DB]"
                >
                  Confirm new password
                </label>
                <input
                  id="confirmPassword"
                  type="password"
                  minLength={6}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="mt-1.5 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3.5 py-2 text-sm text-[#CDB4DB] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || otp.length !== 6}
                className="w-full rounded-lg bg-[#ffc8dd] px-4 py-2.5 text-sm font-medium text-[#0A1020] hover:opacity-90 transition-colors disabled:opacity-60"
              >
                {submitting ? 'Updating password...' : 'Reset password'}
              </button>

              <button
                type="button"
                onClick={() => setStep('email')}
                className="flex w-full items-center justify-center gap-1.5 text-xs font-medium text-[#8996AD] hover:text-slate-800"
              >
                <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Use a different email</span>
              </button>
            </form>
          )}

          <div className="mt-6 border-t border-[#CDB4DB]/[0.08] pt-5 text-center text-sm text-[#8996AD]">
            Remembered your password?{' '}
            <Link href="/login" className="font-medium text-[#ffc8dd] hover:text-[#1D4ED8]">
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
