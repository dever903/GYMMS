'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Dumbbell, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { getFirstAllowedRoute, useAuth } from '@/lib/auth-context';
import { useToast } from '@/components/ui/Toast';
import { InstallAppButton } from '@/components/pwa/PwaInstallPrompt';
import { ApiError } from '@/lib/api';

export default function LoginPage() {
  const { login } = useAuth();
  const { toast } = useToast();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const loggedUser = await login(email.trim(), password);
      toast({ title: 'Signed in', variant: 'success' });
      router.push(getFirstAllowedRoute(loggedUser));
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to sign in';
      if (err instanceof ApiError && err.status === 403 && msg.toLowerCase().includes('verif')) {
        toast({
          title: 'Email verification required',
          description: 'Enter the verification code sent to your email.',
          variant: 'info',
        });
        router.push(`/verify-otp?email=${encodeURIComponent(email.trim())}`);
        return;
      }
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#0A1020] px-4 py-12 text-[#CDB4DB]">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#ffc8dd] text-[#0A1020]">
            <Dumbbell className="h-5 w-5" strokeWidth={1.5} />
          </div>
          <div>
            <span className="block text-base font-semibold text-[#CDB4DB]">GYM OS</span>
            <span className="block text-xs text-[#8996AD]">Gym operations platform</span>
          </div>
        </div>

        <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-6 sm:p-8 shadow-2xl">
          <h1 className="text-xl font-semibold text-[#CDB4DB]">
            Sign in to your account
          </h1>
          <p className="mt-1 text-sm text-[#8996AD]">
            Enter your credentials to access your gym workspace.
          </p>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-[#CDB4DB]">
                  Email or mobile number
                </label>
                <input
                  id="email"
                  type="text"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="rahul@gmail.com or 9876543210"
                  className="r-form-control mt-1.5 w-full rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3.5 py-2.5 text-base sm:text-sm text-[#CDB4DB] placeholder:text-[#8996AD] focus:border-[#ffc8dd] focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="password" className="block text-sm font-medium text-[#CDB4DB]">
                    Password
                  </label>
                  <Link
                    href="/forgot-password"
                    className="inline-flex min-h-[44px] items-center text-xs font-medium text-[#ffc8dd] hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative mt-1.5">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="r-form-control w-full rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3.5 py-2.5 pr-12 text-base sm:text-sm text-[#CDB4DB] placeholder:text-[#8996AD] focus:border-[#ffc8dd] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 flex min-h-[44px] min-w-[44px] items-center justify-center text-[#8996AD] hover:text-[#CDB4DB]"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                    ) : (
                      <Eye className="h-4 w-4" strokeWidth={1.5} />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#ffc8dd] px-4 py-3 text-sm font-medium text-[#0A1020] hover:bg-[#ffc8dd] transition-colors disabled:opacity-60"
              >
                <span>{submitting ? 'Signing in...' : 'Sign in'}</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </form>

          <div className="mt-6 border-t border-[#CDB4DB]/[0.08] pt-5 text-center text-sm text-[#8996AD]">
            Setting up a new gym?{' '}
            <Link href="/register" className="font-medium text-[#D1F568] hover:underline">
              Create workspace
            </Link>
          </div>
        </div>

        <div className="mt-4">
          <InstallAppButton variant="full" />
        </div>
      </div>
    </div>
  );
}
