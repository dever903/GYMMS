'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Instagram,
  Mail,
  MapPin,
  Phone,
  Youtube,
  MessageCircle,
} from 'lucide-react';
import type { PublicTimingItem, SiteData, WebsitePageKey } from '@/lib/website-types';
import './luxury-chrome.css';

export function safeHttpUrl(url?: string | null): string | undefined {
  const trimmed = url?.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('#')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

// TODO: Update these fallback constants or set real values in Website Builder -> 7. Contact & Timings
export const DEFAULT_PHONE = '+91 98765 43210';
export const DEFAULT_EMAIL = 'hello@royalfitness.in';
export const DEFAULT_ADDRESS = '42 Ironwood Avenue, Sector 18, Gurugram, Haryana 122001';
export const DEFAULT_MAPS_URL = 'https://maps.google.com/?q=Gurugram+Sector+18';
export const DEFAULT_WEEKLY_TIMINGS: PublicTimingItem[] = [
  { day: 'Monday', open: '05:30', close: '22:00', closed: false },
  { day: 'Tuesday', open: '05:30', close: '22:00', closed: false },
  { day: 'Wednesday', open: '05:30', close: '22:00', closed: false },
  { day: 'Thursday', open: '05:30', close: '22:00', closed: false },
  { day: 'Friday', open: '05:30', close: '22:00', closed: false },
  { day: 'Saturday', open: '06:00', close: '21:30', closed: false },
  { day: 'Sunday', open: '07:00', close: '14:00', closed: false },
];

const WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

interface LuxurySiteFooterProps {
  gymName: string;
  tagline?: string;
  contact: SiteData['websiteConfig']['contact'];
  socialLinks: SiteData['websiteConfig']['socialLinks'];
  timings: PublicTimingItem[];
  basePath: string;
  navItems: Array<{ key: WebsitePageKey; label: string; suffix: string }>;
  isPreview?: boolean;
  onNavigatePage?: (page: WebsitePageKey) => void;
}

function normalizeTimings(timings: PublicTimingItem[]): PublicTimingItem[] {
  const byDay = new Map<string, PublicTimingItem>();
  for (const row of timings || []) {
    if (row?.day) {
      byDay.set(row.day.trim().toLowerCase(), row);
    }
  }
  return WEEK_DAYS.map((day, idx) => {
    const found = byDay.get(day.toLowerCase());
    if (found) return { ...found, day };
    return DEFAULT_WEEKLY_TIMINGS[idx];
  });
}

function toMinutes(hhmm: string): number {
  const [hStr, mStr] = (hhmm || '00:00').split(':');
  const h = Number.parseInt(hStr || '0', 10);
  const m = Number.parseInt(mStr || '0', 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

function getIstStatus(rows: PublicTimingItem[]): {
  todayName: string;
  isOpen: boolean;
  label: string;
} {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      weekday: 'long',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const weekday = parts.find((p) => p.type === 'weekday')?.value || 'Monday';
    const hour = Number.parseInt(parts.find((p) => p.type === 'hour')?.value || '12', 10);
    const minute = Number.parseInt(parts.find((p) => p.type === 'minute')?.value || '0', 10);
    const nowMin = (hour % 24) * 60 + minute;

    const todayRow = rows.find((r) => r.day.toLowerCase() === weekday.toLowerCase()) || rows[0];
    if (!todayRow || todayRow.closed) {
      const nextOpen = rows.find((r) => !r.closed);
      return {
        todayName: weekday,
        isOpen: false,
        label: `Closed - opens ${nextOpen?.open || '05:30'}`,
      };
    }

    const openMin = toMinutes(todayRow.open);
    const closeMin = toMinutes(todayRow.close);
    if (nowMin >= openMin && nowMin < closeMin) {
      return {
        todayName: weekday,
        isOpen: true,
        label: `Open now - closes ${todayRow.close}`,
      };
    }
    return {
      todayName: weekday,
      isOpen: false,
      label: `Closed - opens ${todayRow.open}`,
    };
  } catch {
    return {
      todayName: 'Monday',
      isOpen: true,
      label: 'Open now - closes 22:00',
    };
  }
}

export default function LuxurySiteFooter({
  gymName,
  tagline,
  contact,
  socialLinks,
  timings,
  basePath,
  navItems,
  isPreview,
  onNavigatePage,
}: LuxurySiteFooterProps) {
  const footerRef = useRef<HTMLElement | null>(null);
  const watermarkRef = useRef<HTMLDivElement | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [scrollPct, setScrollPct] = useState(0);
  const [copiedField, setCopiedField] = useState<'phone' | 'email' | null>(null);
  const [istClock, setIstClock] = useState(() => getIstStatus(normalizeTimings(timings)));

  const phone = contact.phone?.trim() || '';
  const email = contact.email?.trim() || '';
  const address = contact.address?.trim() || '';
  const mapsUrl = safeHttpUrl(socialLinks.mapsUrl) || (address ? `https://maps.google.com/?q=${encodeURIComponent(address)}` : '');
  const normalizedTimings = useMemo(() => normalizeTimings(timings), [timings]);

  useEffect(() => {
    setIstClock(getIstStatus(normalizedTimings));
    const timer = window.setInterval(() => {
      setIstClock(getIstStatus(normalizedTimings));
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [normalizedTimings]);

  // Effect 13: IntersectionObserver scroll reveal (runs once)
  useEffect(() => {
    const el = footerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setRevealed(true);
          obs.disconnect();
        }
      },
      { threshold: 0.08 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Effect 16 & 23: Scroll progress ring + parallax watermark via rAF
  useEffect(() => {
    let rafId = 0;
    const update = () => {
      rafId = 0;
      const y = window.scrollY;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(1, Math.max(0, y / maxScroll));
      setScrollPct(pct);
      setShowBackToTop(y > 400);

      if (watermarkRef.current && footerRef.current) {
        const rect = footerRef.current.getBoundingClientRect();
        const offset = Math.max(-24, Math.min(24, (window.innerHeight - rect.top) * 0.05));
        watermarkRef.current.style.transform = `translate3d(0, ${offset}px, 0)`;
      }
    };
    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const handleCopy = async (value: string, field: 'phone' | 'email') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  // Effect 18: Cursor spotlight tracking per card
  const handleCardMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  // Effect 21: Magnetic social icon hover
  const handleMagneticMove = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = Math.max(-6, Math.min(6, (e.clientX - (rect.left + rect.width / 2)) * 0.25));
    const dy = Math.max(-6, Math.min(6, (e.clientY - (rect.top + rect.height / 2)) * 0.25));
    e.currentTarget.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
  };
  const resetMagnetic = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.currentTarget.style.transform = 'translate3d(0, 0, 0)';
  };

  const taglineText = tagline?.trim() || 'Strength · Conditioning · Coaching';
  const taglineWords = taglineText.split(/\s+/);
  const displayTitle = (gymName || 'ROYAL').trim();
  const currentYear = new Date().getFullYear();

  const ringRadius = 20;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - scrollPct);

  const whatsappHref =
    safeHttpUrl(socialLinks.whatsapp) ||
    (phone ? `https://wa.me/${phone.replace(/\D/g, '')}` : '');

  const socials = [
    {
      name: 'Instagram',
      href: safeHttpUrl(socialLinks.instagram) || 'https://instagram.com',
      icon: Instagram,
    },
    {
      name: 'YouTube',
      href: safeHttpUrl(socialLinks.youtube) || 'https://youtube.com',
      icon: Youtube,
    },
    ...(whatsappHref
      ? [
          {
            name: 'WhatsApp',
            href: whatsappHref,
            icon: MessageCircle,
          },
        ]
      : []),
  ];

  return (
    <footer
      ref={footerRef}
      className="luxury-chrome-scope lux-footer-safe relative overflow-hidden bg-[var(--site-surface)] text-[var(--site-text)]"
      aria-label="Website footer"
    >
      {/* Effect 14: Flowing 1px top gradient divider */}
      <div className="luxury-footer-divider" aria-hidden="true" />

      {/* Effect 15: Ambient blurred purple radial glows + grain overlay */}
      <div className="luxury-ambient-orb luxury-ambient-orb-1" aria-hidden="true" />
      <div className="luxury-ambient-orb luxury-ambient-orb-2" aria-hidden="true" />
      <div className="luxury-grain-overlay" aria-hidden="true" />

      {/* Main container (shared .container aligned with header & content left edge) */}
      <div className="container relative z-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 pb-12" style={{ gap: 'var(--space-lg)' }}>
          {/* Column 1: Brand + Tagline + Socials */}
          <div
            onMouseMove={handleCardMouseMove}
            className={`lg:col-span-4 luxury-spotlight-card luxury-reveal-col rounded-2xl border border-[var(--site-border)] bg-[var(--site-card)] p-6 ${
              revealed ? 'is-visible' : ''
            }`}
            style={{ ['--col-delay' as string]: '0ms' }}
          >
            <h3 className="text-xl font-extrabold uppercase tracking-[0.06em] text-[var(--site-text)]">
              {displayTitle}
            </h3>

            {/* Effect 22: Tagline word-by-word reveal + shimmer */}
            <p className="mt-3 text-sm font-medium luxury-tagline-shimmer flex flex-wrap gap-x-1.5">
              {taglineWords.map((word, idx) => (
                <span
                  key={`${word}-${idx}`}
                  style={{
                    opacity: revealed ? 1 : 0,
                    transform: revealed ? 'translateY(0)' : 'translateY(8px)',
                    transition: `opacity 450ms var(--luxury-ease) ${120 + idx * 70}ms, transform 450ms var(--luxury-ease) ${120 + idx * 70}ms`,
                  }}
                >
                  {word}
                </span>
              ))}
            </p>

            <p className="mt-4 text-sm leading-relaxed text-[var(--site-muted)]">
              Precision strength training, structured progression, and dedicated coaching built for lasting results.
            </p>

            {/* Effect 21: Social icons with magnetic hover & expanding glow */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {socials.map(({ name, href, icon: Icon }) => (
                <a
                  key={name}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={name}
                  onMouseMove={handleMagneticMove}
                  onMouseLeave={resetMagnetic}
                  className="luxury-social-icon group relative w-11 h-11 min-h-[44px] min-w-[44px] rounded-xl border border-[var(--site-border)] bg-[var(--site-surface)] flex items-center justify-center text-[var(--site-muted)] hover:text-[var(--site-primary-ink)] hover:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  <Icon className="w-4 h-4 relative z-10" />
                </a>
              ))}
            </div>
          </div>

          {/* Column 2: Quick Navigation Links (Step 1: generous spacing, no clipped CONTACT link) */}
          <div
            onMouseMove={handleCardMouseMove}
            className={`lg:col-span-2 luxury-spotlight-card luxury-reveal-col rounded-2xl border border-[var(--site-border)] bg-[var(--site-card)] p-6 ${
              revealed ? 'is-visible' : ''
            }`}
            style={{ ['--col-delay' as string]: '90ms' }}
          >
            <h4 className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--site-primary-ink)] mb-4">
              Pages
            </h4>
            <ul className="space-y-3">
              {navItems.map((item) => {
                const href = `${basePath}${item.suffix}`;
                const content = (
                  <>
                    <ArrowRight className="luxury-link-arrow w-3.5 h-3.5 text-[var(--site-primary-ink)]" />
                    <span className="luxury-footer-link-text">{item.label}</span>
                  </>
                );
                return (
                  <li key={item.key}>
                    {isPreview && onNavigatePage ? (
                      <button
                        type="button"
                        onClick={() => onNavigatePage(item.key)}
                        className="luxury-footer-link inline-flex items-center gap-2 min-h-[40px] text-sm font-semibold uppercase tracking-[0.08em] text-[var(--site-text)] hover:text-[var(--site-primary-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded"
                      >
                        {content}
                      </button>
                    ) : (
                      <Link
                        href={href}
                        className="luxury-footer-link inline-flex items-center gap-2 min-h-[40px] text-sm font-semibold uppercase tracking-[0.08em] text-[var(--site-text)] hover:text-[var(--site-primary-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded"
                      >
                        {content}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Column 3: Weekly Timings (All 7 Days) + Live Open/Closed Badge */}
          <div
            onMouseMove={handleCardMouseMove}
            className={`lg:col-span-3 luxury-spotlight-card luxury-reveal-col rounded-2xl border border-[var(--site-border)] bg-[var(--site-card)] p-6 ${
              revealed ? 'is-visible' : ''
            }`}
            style={{ ['--col-delay' as string]: '180ms' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h4 className="whitespace-nowrap shrink-0 text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--site-primary-ink)]">
                Timings
              </h4>
              {/* Effect 19: Live Open/Closed badge in Asia/Kolkata */}
              <span
                className={`inline-flex whitespace-nowrap items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wide border ${
                  istClock.isOpen
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-500'
                    : 'bg-rose-500/15 border-rose-500/35 text-rose-500'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    istClock.isOpen ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
                  }`}
                />
                {istClock.label}
              </span>
            </div>

            <div className="space-y-1.5">
              {normalizedTimings.map((row) => {
                const isToday = row.day.toLowerCase() === istClock.todayName.toLowerCase();
                return (
                  <div
                    key={row.day}
                    className={`flex items-center justify-between text-xs py-1 px-2 rounded transition-colors ${
                      isToday
                        ? 'border-l-2 border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--site-text)] font-semibold'
                        : 'text-[var(--site-muted)]'
                    }`}
                  >
                    <span>{row.day.slice(0, 3)}</span>
                    <span>{row.closed ? 'Closed' : `${row.open} – ${row.close}`}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Column 4: Contact Actions + Click-to-Copy */}
          <div
            onMouseMove={handleCardMouseMove}
            className={`lg:col-span-3 luxury-spotlight-card luxury-reveal-col rounded-2xl border border-[var(--site-border)] bg-[var(--site-card)] p-6 ${
              revealed ? 'is-visible' : ''
            }`}
            style={{ ['--col-delay' as string]: '270ms' }}
          >
            <h4 className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--site-primary-ink)] mb-4">
              Contact
            </h4>

            <div className="space-y-3 text-sm">
              {/* Phone */}
              {phone ? (
                <div className="flex items-center justify-between gap-2 group">
                  <a
                    href={`tel:${phone.replace(/[^\d+]/g, '')}`}
                    className="flex min-h-[44px] items-center gap-2.5 text-[var(--site-text)] hover:text-[var(--site-primary-ink)] transition-colors min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded"
                  >
                    <span className="w-9 h-9 rounded-lg border border-[var(--site-border)] bg-[var(--site-surface)] flex items-center justify-center shrink-0 group-hover:border-[var(--accent)] group-hover:shadow-[0_0_12px_var(--accent-glow)] transition-all">
                      <Phone className="w-3.5 h-3.5 text-[var(--site-primary-ink)]" />
                    </span>
                    <span className="break-all">{phone}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleCopy(phone, 'phone')}
                    aria-label="Copy phone number"
                    className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded-lg text-[var(--site-muted)] hover:text-[var(--site-text)] hover:bg-[var(--site-surface)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    {copiedField === 'phone' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              ) : null}

              {/* Email */}
              {email ? (
                <div className="flex items-center justify-between gap-2 group">
                  <a
                    href={`mailto:${email}`}
                    className="flex min-h-[44px] items-center gap-2.5 text-[var(--site-text)] hover:text-[var(--site-primary-ink)] transition-colors min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded"
                  >
                    <span className="w-9 h-9 rounded-lg border border-[var(--site-border)] bg-[var(--site-surface)] flex items-center justify-center shrink-0 group-hover:border-[var(--accent)] group-hover:shadow-[0_0_12px_var(--accent-glow)] transition-all">
                      <Mail className="w-3.5 h-3.5 text-[var(--site-primary-ink)]" />
                    </span>
                    <span className="break-all">{email}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleCopy(email, 'email')}
                    aria-label="Copy email address"
                    className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded-lg text-[var(--site-muted)] hover:text-[var(--site-text)] hover:bg-[var(--site-surface)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    {copiedField === 'email' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              ) : null}

              {/* Address */}
              {address ? (
                <a
                  href={mapsUrl || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[44px] items-start gap-2.5 text-[var(--site-muted)] hover:text-[var(--site-text)] transition-colors group pt-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded"
                >
                  <span className="w-9 h-9 rounded-lg border border-[var(--site-border)] bg-[var(--site-surface)] flex items-center justify-center shrink-0 group-hover:border-[var(--accent)] group-hover:shadow-[0_0_12px_var(--accent-glow)] transition-all">
                    <MapPin className="w-3.5 h-3.5 text-[var(--site-primary-ink)]" />
                  </span>
                  <span className="leading-relaxed">{address}</span>
                </a>
              ) : (
                <p className="text-xs text-[var(--site-muted)]">Add phone, email, and address in Contact &amp; Timings.</p>
              )}
            </div>
          </div>
        </div>

        {/* Effect 24: Polished Bottom Bar (with Staff / Admin / Trainer Login link) */}
        <div className="relative pt-6 border-t border-[var(--site-border)] flex flex-col sm:flex-row items-center text-center sm:text-left justify-between gap-3 text-sm text-[var(--site-muted)]">
          <span>
            © {currentYear} {displayTitle}. All Rights Reserved.
          </span>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--site-border)] bg-[var(--site-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--site-text)] hover:border-[var(--accent)] hover:text-[var(--site-primary-ink)] transition-colors"
            >
              <span>Admin / Staff / Trainer Login</span>
            </Link>
            <span
              className="text-[11px] uppercase tracking-[0.2em] text-[var(--site-muted)] transition-opacity duration-700"
              style={{ opacity: revealed ? 1 : 0, transitionDelay: '360ms' }}
            >
              Designed for champions
            </span>
          </div>
        </div>
      </div>

      {/* Effect 20: Copied Toast */}
      {copiedField && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[80] rounded-full bg-[#111114] border border-[var(--accent)]/60 px-4 py-1.5 text-xs font-semibold text-white shadow-[0_10px_30px_var(--accent-glow)]"
        >
          Copied {copiedField === 'phone' ? 'phone number' : 'email'}
        </div>
      )}

      {/* Effect 23: Back-to-Top Circular Button positioned cleanly above mobile bottom nav */}
      {!isPreview && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Back to top"
          className={`luxury-back-to-top fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] right-4 sm:bottom-6 sm:right-6 z-[60] w-12 h-12 min-h-[44px] min-w-[44px] rounded-full bg-[#111114]/90 border border-white/15 flex items-center justify-center text-white shadow-xl transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
            showBackToTop ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-4 pointer-events-none'
          }`}
        >
          <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 48 48" aria-hidden="true">
            <circle cx="24" cy="24" r={ringRadius} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="2" />
            <circle
              cx="24"
              cy="24"
              r={ringRadius}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.5"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              strokeLinecap="round"
            />
          </svg>
          <ArrowUp className="luxury-back-arrow w-4 h-4 relative z-10" />
        </button>
      )}
    </footer>
  );
}
