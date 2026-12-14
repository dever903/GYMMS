'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Dumbbell, ArrowRight } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useToast } from '@/components/ui/Toast';

export default function RegisterPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [gymName, setGymName] = useState('');
  const [branchName, setBranchName] = useState('Main Branch');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await apiFetch('/auth/register', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          gymName: gymName.trim(),
          branchName: branchName.trim() || 'Main Branch',
          fullName: fullName.trim(),
          name: fullName.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          password,
        }),
      });

      toast({
        title: 'Workspace created',
        description: 'Check your email or server logs for the 6-digit OTP.',
        variant: 'success',
      });
      router.push(`/verify-otp?email=${encodeURIComponent(email.trim())}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#0A1020] px-4 py-12">
      <div className="w-full max-w-lg">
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
          <h1 className="text-xl font-semibold text-[#CDB4DB]">Create your gym workspace</h1>
          <p className="mt-1 text-sm text-[#8996AD]">
            Register your fitness club and primary branch to get started.
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="gymName" className="block text-sm font-medium text-[#CDB4DB]">
                  Gym name
                </label>
                <input
                  id="gymName"
                  type="text"
                  required
                  value={gymName}
                  onChange={(e) => setGymName(e.target.value)}
                  placeholder="Ironworks Fitness"
                  className="r-form-control mt-1.5 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3.5 py-2.5 text-base sm:text-sm text-[#CDB4DB] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>
              <div>
                <label htmlFor="branchName" className="block text-sm font-medium text-[#CDB4DB]">
                  Primary branch
                </label>
                <input
                  id="branchName"
                  type="text"
                  required
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder="Indiranagar"
                  className="r-form-control mt-1.5 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3.5 py-2.5 text-base sm:text-sm text-[#CDB4DB] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="fullName" className="block text-sm font-medium text-[#CDB4DB]">
                  Owner full name
                </label>
                <input
                  id="fullName"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Rohan Mehta"
                  className="r-form-control mt-1.5 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3.5 py-2.5 text-base sm:text-sm text-[#CDB4DB] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>
              <div>
                <label htmlFor="phone" className="block text-sm font-medium text-[#CDB4DB]">
                  Phone number
                </label>
                <input
                  id="phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="r-form-control mt-1.5 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3.5 py-2.5 text-base sm:text-sm text-[#CDB4DB] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>
            </div>

            <div>
              <label htmlFor="email" className="block text-sm font-medium text-[#CDB4DB]">
                Work email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rohan@ironworks.in"
                className="r-form-control mt-1.5 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3.5 py-2.5 text-base sm:text-sm text-[#CDB4DB] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-[#CDB4DB]">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="r-form-control mt-1.5 w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3.5 py-2.5 text-base sm:text-sm text-[#CDB4DB] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#ffc8dd] px-4 py-3 text-sm font-medium text-[#0A1020] hover:opacity-90 transition-colors disabled:opacity-60"
            >
              <span>{submitting ? 'Creating workspace...' : 'Create workspace'}</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </form>

          <div className="mt-6 border-t border-[#CDB4DB]/[0.08] pt-5 text-center text-sm text-[#8996AD]">
            Already registered?{' '}
            <Link href="/login" className="font-medium text-[#ffc8dd] hover:text-[#1D4ED8]">
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
