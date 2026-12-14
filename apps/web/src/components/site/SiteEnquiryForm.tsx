'use client';

import React, { useState } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import { PublicPlanItem } from '@/lib/website-types';

interface SiteEnquiryFormProps {
  slug: string;
  plans: PublicPlanItem[];
  compact?: boolean;
}

export function SiteEnquiryForm({ slug, plans, compact = false }: SiteEnquiryFormProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [interestedPlanId, setInterestedPlanId] = useState('');
  const [preferredTime, setPreferredTime] = useState('');
  const [message, setMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const digits = phone.replace(/\D/g, '').replace(/^0+/, '').slice(0, 10);
    if (digits.length !== 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/public/gym/${encodeURIComponent(slug)}/enquiry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: digits,
          email: email.trim() || undefined,
          interestedPlanId: interestedPlanId || undefined,
          preferredTime: preferredTime.trim() || undefined,
          message: message.trim() || undefined,
          _hp: honeypot,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Could not submit enquiry. Please call us directly.');
      }
      setSubmitted(true);
      setName('');
      setPhone('');
      setEmail('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div
        className="p-6 text-center border"
        style={{
          borderRadius: 'var(--site-radius)',
          borderColor: 'color-mix(in srgb, var(--site-accent) 40%, transparent)',
          backgroundColor: 'color-mix(in srgb, var(--site-accent) 8%, transparent)',
        }}
      >
        <CheckCircle2 className="mx-auto h-8 w-8 mb-2" style={{ color: 'var(--site-accent)' }} />
        <h3 className="text-lg font-semibold" style={{ fontFamily: 'var(--site-font-heading)' }}>
          Trial Request Received
        </h3>
        <p className="mt-1 text-sm" style={{ color: 'var(--site-muted)' }}>
          Our coaching desk will reach out shortly to confirm your visit.
        </p>
        <button
          type="button"
          onClick={() => setSubmitted(false)}
          className="mt-4 text-xs underline"
          style={{ color: 'var(--site-primary)' }}
        >
          Send another enquiry
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {/* Honeypot anti-spam field */}
      <input
        type="text"
        name="_hp"
        tabIndex={-1}
        autoComplete="off"
        value={honeypot}
        onChange={(e) => setHoneypot(e.target.value)}
        className="hidden"
        aria-hidden="true"
      />
      <div className={`grid grid-cols-1 gap-3 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2'}`}>
        <input
          type="text"
          required
          minLength={2}
          maxLength={100}
          aria-label="Full name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your full name *"
          className="r-form-control w-full px-3.5 py-2.5 text-base border bg-transparent outline-none"
          style={{
            borderRadius: 'var(--site-radius)',
            borderColor: 'color-mix(in srgb, var(--site-text) 18%, transparent)',
            color: 'var(--site-text)',
          }}
        />
        <input
          type="tel"
          inputMode="numeric"
          required
          maxLength={10}
          aria-label="10-digit mobile number"
          value={phone}
          onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 10))}
          placeholder="10-digit mobile number *"
          className="r-form-control w-full px-3.5 py-2.5 text-base border bg-transparent outline-none tabular-nums"
          style={{
            borderRadius: 'var(--site-radius)',
            borderColor: 'color-mix(in srgb, var(--site-text) 18%, transparent)',
            color: 'var(--site-text)',
          }}
        />
      </div>

      {!compact && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="email"
            aria-label="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email (optional)"
            className="r-form-control w-full px-3.5 py-2.5 text-base border bg-transparent outline-none"
            style={{
              borderRadius: 'var(--site-radius)',
              borderColor: 'color-mix(in srgb, var(--site-text) 18%, transparent)',
              color: 'var(--site-text)',
            }}
          />
          <select
            aria-label="Interested plan"
            value={interestedPlanId}
            onChange={(e) => setInterestedPlanId(e.target.value)}
            className="r-form-control w-full px-3.5 py-2.5 text-base border outline-none"
            style={{
              borderRadius: 'var(--site-radius)',
              borderColor: 'color-mix(in srgb, var(--site-text) 18%, transparent)',
              backgroundColor: 'var(--site-bg)',
              color: 'var(--site-text)',
            }}
          >
            <option value="">Select plan interest (optional)</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — ₹{p.price.toLocaleString('en-IN')}
              </option>
            ))}
          </select>
        </div>
      )}

      {!compact && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="text"
            aria-label="Preferred visit time"
            value={preferredTime}
            onChange={(e) => setPreferredTime(e.target.value)}
            placeholder="Preferred visit time (e.g. 6:30 PM)"
            className="r-form-control w-full px-3.5 py-2.5 text-base border bg-transparent outline-none"
            style={{
              borderRadius: 'var(--site-radius)',
              borderColor: 'color-mix(in srgb, var(--site-text) 18%, transparent)',
              color: 'var(--site-text)',
            }}
          />
          <input
            type="text"
            aria-label="Goal or question"
            maxLength={400}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Goal or question (optional)"
            className="r-form-control w-full px-3.5 py-2.5 text-base border bg-transparent outline-none"
            style={{
              borderRadius: 'var(--site-radius)',
              borderColor: 'color-mix(in srgb, var(--site-text) 18%, transparent)',
              color: 'var(--site-text)',
            }}
          />
        </div>
      )}

      {error && (
        <p className="text-sm text-rose-400" role="alert">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 px-6 py-3 text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-50"
        style={{
          borderRadius: 'var(--site-radius)',
          backgroundColor: 'var(--site-primary)',
          color: '#0A1020',
        }}
      >
        <Send className="h-4 w-4" />
        <span>{submitting ? 'Sending...' : 'Book a Free Trial'}</span>
      </button>
    </form>
  );
}
