'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Award,
  CheckCircle2,
  ChevronDown,
  Clock,
  Dumbbell,
  Flame,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  Users,
  Utensils,
} from 'lucide-react';
import { TemplateProps, WebsitePageKey } from '@/lib/website-types';
import { SiteThemeProvider } from '@/components/site/SiteThemeProvider';
import { SiteEnquiryForm } from '@/components/site/SiteEnquiryForm';
import { SiteGalleryLightbox } from '@/components/site/SiteGalleryLightbox';
import { SiteMachinesGrid } from '@/components/site/SiteMachinesGrid';
import { LuxuryMobileBottomHeader, LuxurySiteHeader } from '@/components/site/LuxurySiteHeader';
import LuxurySiteFooter, { safeHttpUrl } from '@/components/site/LuxurySiteFooter';
import { RoyalAboutView } from '@/components/site/RoyalAboutView';

const NAV: Array<{ key: WebsitePageKey; label: string; suffix: string }> = [
  { key: 'home', label: 'HOME', suffix: '' },
  { key: 'machines', label: 'MACHINES', suffix: '/machines' },
  { key: 'gallery', label: 'GALLERY', suffix: '/gallery' },
  { key: 'about', label: 'ABOUT', suffix: '/about' },
  { key: 'contact', label: 'CONTACT', suffix: '/contact' },
];

const FAQS = [
  { q: 'Can I book a free trial before joining?', a: 'Yes! You can book a complimentary 1-day trial session using the enquiry form or WhatsApp button.' },
  { q: 'What are the gym opening hours?', a: 'We operate early morning to late night on weekdays and Saturdays, with dedicated morning hours on Sundays.' },
  { q: 'Do you provide personal training and diet plans?', a: 'Yes, certified personal trainers and customized nutrition guidance are available across all goal tracks.' },
  { q: 'Are beginners welcome?', a: 'Absolutely. Every new member receives an onboarding floor orientation and form check.' },
  { q: 'What membership plans are available?', a: 'We offer flexible Monthly, Quarterly, and Annual memberships with zero hidden charges.' },
  { q: 'Are lockers and showers available?', a: 'Yes, hygienic changing rooms, lockers, and shower facilities are included for all members.' },
  { q: 'Can I freeze or pause my membership while travelling?', a: 'Yes, long-term memberships include freeze options subject to prior notice at the front desk.' },
  { q: 'How often is equipment sanitized and maintained?', a: 'All machines are sanitized multiple times daily and inspected weekly for smooth cable and bearing performance.' },
];

function BrandSvgMark() {
  return (
    <svg viewBox="0 0 40 40" className="h-9 w-9 shrink-0" aria-hidden="true">
      <rect x="2" y="2" width="36" height="36" rx="8" fill="var(--site-primary)" fillOpacity="0.14" stroke="var(--site-primary)" strokeWidth="1.5" />
      <path d="M10 20h20M14 13v14M26 13v14M11 16v8M29 16v8" stroke="var(--site-primary)" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function AgencyProTemplate({
  data,
  page,
  basePath,
  isPreview,
  selectedElement,
  onSelectElement,
  onUpdateElementTransform,
  onNavigatePage,
}: TemplateProps) {
  const { gymProfile, websiteConfig, plans, trainers, machines, gallery, testimonials } = data;
  const { theme, hero, about, timings, contact, socialLinks, pages } = websiteConfig;
  const visibleNav = NAV.filter((n) => pages[n.key] !== false);
  const phone = contact.phone || gymProfile.phone;
  const email = contact.email || gymProfile.email;
  const address = contact.address || gymProfile.address;

  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const stats =
    about.stats && about.stats.length > 0
      ? about.stats
      : [
          { id: 'st_1', value: '2,500+', label: 'Happy Members' },
          { id: 'st_2', value: `${Math.max(trainers.length, 12)}+`, label: 'Expert Trainers' },
          { id: 'st_3', value: `${Math.max(machines.length, 60)}+`, label: 'Pro Machines' },
          { id: 'st_4', value: '10+', label: 'Years Experience' },
        ];

  const pageTitleMap: Record<WebsitePageKey, { title: string; sub: string }> = {
    home: { title: hero.title || 'Build Strength. Build Discipline.', sub: hero.subtitle },
    machines: { title: 'World-Class Machines', sub: 'Commercial-grade equipment engineered for every muscle group.' },
    gallery: { title: 'Inside The Club', sub: 'Training floor, strength zones, and community highlights.' },
    about: { title: `About ${gymProfile.name}`, sub: 'Our story, coaching standards, and training philosophy.' },
    contact: { title: 'Contact & Free Trial', sub: 'Visit us, call directly, or book your complimentary trial session.' },
  };

  return (
    <SiteThemeProvider theme={theme}>
      <style>{`
        @keyframes ap-marq { to { transform: translateX(-50%); } }
        .ap-marq-track { display:inline-flex; gap:44px; animation: ap-marq 28s linear infinite; }
        @media (prefers-reduced-motion: reduce) { .ap-marq-track { animation: none !important; } }
      `}</style>

      <LuxurySiteHeader
        gymName={gymProfile.name}
        tagline={gymProfile.tagline}
        logo={gymProfile.logo}
        phone={phone}
        ctaText={hero.ctaText || 'START TODAY'}
        basePath={basePath}
        activePage={page}
        navItems={visibleNav}
        isPreview={isPreview}
        selectedElement={selectedElement}
        onSelectElement={onSelectElement}
        ctaLayout={hero.layout?.headerCta}
        onUpdateCtaLayout={(patch) => onUpdateElementTransform?.('headerCta', patch)}
        storageKey={gymProfile.slug}
        onNavigatePage={onNavigatePage}
      />

      <main className="pb-6 sm:pb-12">
        {page === 'home' && (
          <>
            {/* HERO (uses svh min-height, clamp type, full-width stacked CTAs on mobile, object-position focal point) */}
            <section
              className="relative flex min-h-[min(76svh,680px)] items-center overflow-hidden border-b py-[var(--space-2xl)]"
              style={{ borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)' }}
            >
              {hero.image && (
                <>
                  <img
                    src={hero.image}
                    alt={gymProfile.name}
                    width={1920}
                    height={1080}
                    fetchPriority="high"
                    decoding="async"
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[center_25%] opacity-35"
                  />
                  <div className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(90deg, var(--site-bg) 25%, rgba(10,10,10,0.65) 100%)' }} />
                </>
              )}
              <div className="container relative z-10">
                <div className="max-w-3xl space-y-5">
                  <span
                    className="inline-flex items-center gap-2 px-3 py-1 text-xs font-bold uppercase tracking-[0.2em]"
                    style={{
                      borderRadius: 'var(--site-radius)',
                      backgroundColor: 'color-mix(in srgb, var(--site-primary) 16%, transparent)',
                      color: 'var(--site-primary)',
                    }}
                  >
                    <Flame className="h-3.5 w-3.5 shrink-0" />
                    <span>{gymProfile.tagline || 'Build Strength. Build Discipline.'}</span>
                  </span>

                  <h1 className="r-h1 font-black uppercase tracking-tight" style={{ fontFamily: 'var(--site-font-heading)' }}>
                    {hero.title || 'Forge Your Strongest Self'}
                  </h1>

                  <p className="max-w-xl r-step-0 leading-relaxed" style={{ color: 'var(--site-muted)' }}>
                    {hero.subtitle}
                  </p>

                  <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-2">
                    <Link
                      href={`${basePath}/contact#enquiry`}
                      onClick={(e) => {
                        if (isPreview && onNavigatePage) {
                          e.preventDefault();
                          onNavigatePage('contact');
                        }
                      }}
                      className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center px-7 py-3.5 text-sm font-extrabold uppercase tracking-wider text-[#0A1020] shadow-lg transition-transform hover:-translate-y-0.5"
                      style={{ backgroundColor: 'var(--site-primary)', borderRadius: 'var(--site-radius)' }}
                    >
                      {hero.ctaText || 'Start Your Journey'}
                    </Link>
                    <Link
                      href={`${basePath}/machines`}
                      onClick={(e) => {
                        if (isPreview && onNavigatePage) {
                          e.preventDefault();
                          onNavigatePage('machines');
                        }
                      }}
                      className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center border px-7 py-3.5 text-sm font-bold uppercase tracking-wider transition-colors"
                      style={{ borderColor: 'color-mix(in srgb, var(--site-text) 28%, transparent)', borderRadius: 'var(--site-radius)' }}
                    >
                      View Machines
                    </Link>
                  </div>
                </div>
              </div>
            </section>

            {/* COUNTERS STRIP */}
            <section className="r-section border-b" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 8%, transparent)', backgroundColor: 'color-mix(in srgb, var(--site-text) 2%, transparent)' }}>
              <div className="r-container r-grid-auto" style={{ '--grid-min': '150px', '--grid-gap': 'var(--space-md)' } as React.CSSProperties}>
                {stats.map((st) => (
                  <div key={st.id} className="text-center">
                    <b className="block r-step-3 font-black tabular-nums" style={{ fontFamily: 'var(--site-font-heading)', color: 'var(--site-primary)' }}>
                      {st.value}
                    </b>
                    <small className="text-xs font-semibold uppercase tracking-[0.18em]" style={{ color: 'var(--site-muted)' }}>
                      {st.label}
                    </small>
                  </div>
                ))}
              </div>
            </section>

            {/* MARQUEE STRIP */}
            <div className="overflow-hidden border-b py-3.5 whitespace-nowrap" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 8%, transparent)' }}>
              <div className="ap-marq-track r-step-2 font-black uppercase tracking-widest" style={{ fontFamily: 'var(--site-font-heading)' }}>
                <span>NO PAIN NO GAIN</span><span style={{ color: 'var(--site-primary)' }}>•</span>
                <span>STRONGER EVERY DAY</span><span style={{ color: 'var(--site-accent)' }}>•</span>
                <span>BUILD DISCIPLINE</span><span style={{ color: 'var(--site-primary)' }}>•</span>
                <span>NO PAIN NO GAIN</span><span style={{ color: 'var(--site-accent)' }}>•</span>
                <span>STRONGER EVERY DAY</span><span style={{ color: 'var(--site-primary)' }}>•</span>
                <span>BUILD DISCIPLINE</span>
              </div>
            </div>

            {/* WHY CHOOSE US (6 Cards) */}
            <section className="r-container r-section">
              <div className="mb-10 text-center space-y-2">
                <p className="text-xs font-bold uppercase tracking-[0.28em] mx-auto" style={{ color: 'var(--site-primary)' }}>Why Choose Us</p>
                <h2 className="r-step-3 font-black uppercase mx-auto" style={{ fontFamily: 'var(--site-font-heading)' }}>
                  Built For Serious Progress
                </h2>
              </div>
              <div className="r-grid-auto" style={{ '--grid-min': '18rem', '--grid-gap': 'var(--space-md)' } as React.CSSProperties}>
                {[
                  { Icon: Dumbbell, title: 'Modern Equipment', desc: 'Calibrated plates, Olympic racks, and commercial-grade machines.' },
                  { Icon: Award, title: 'Certified Trainers', desc: 'Experienced floor coaches guiding technique and progressive overload.' },
                  { Icon: ShieldCheck, title: 'Clean & Hygienic', desc: 'Sanitized floor, fresh air circulation, and spotless locker rooms.' },
                  { Icon: Utensils, title: 'Diet Guidance', desc: 'Practical nutrition plans tailored for fat loss or lean muscle gain.' },
                  { Icon: Clock, title: 'Flexible Timings', desc: 'Early morning to late night access built around your schedule.' },
                  { Icon: Sparkles, title: 'Transparent Plans', desc: 'Clear monthly, quarterly, and annual memberships with zero surprises.' },
                ].map(({ Icon, title, desc }) => (
                  <div
                    key={title}
                    className="r-cq-card flex flex-col h-full border p-6 transition-transform duration-300 hover:-translate-y-1"
                    style={{
                      borderRadius: 'var(--site-radius)',
                      borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)',
                      backgroundColor: 'color-mix(in srgb, var(--site-text) 3%, transparent)',
                    }}
                  >
                    <Icon className="mb-4 h-7 w-7" style={{ color: 'var(--site-primary)' }} />
                    <h3 className="r-step-1 font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>{title}</h3>
                    <p className="mt-1.5 r-step--1 leading-relaxed" style={{ color: 'var(--site-muted)' }}>{desc}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* SERVICES (6 Programs) */}
            <section className="r-section border-y" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 8%, transparent)', backgroundColor: 'color-mix(in srgb, var(--site-text) 2%, transparent)' }}>
              <div className="r-container">
                <div className="mb-10 text-center space-y-2">
                  <p className="text-xs font-bold uppercase tracking-[0.28em] mx-auto" style={{ color: 'var(--site-accent)' }}>Training Programs</p>
                  <h2 className="r-step-3 font-black uppercase mx-auto" style={{ fontFamily: 'var(--site-font-heading)' }}>Our Services</h2>
                </div>
                <div className="r-grid-auto" style={{ '--grid-min': '18rem', '--grid-gap': 'var(--space-md)' } as React.CSSProperties}>
                  {[
                    ['Weight Training', 'Hypertrophy & compound strength blocks for measurable muscle growth.'],
                    ['Cardio Conditioning', 'Motorized treadmills, rowers, and stair-climbers for stamina.'],
                    ['CrossFit & Turf', 'High-output sled pushes, kettlebells, and metabolic conditioning.'],
                    ['Yoga & Mobility', 'Guided stretching, posture correction, and active recovery.'],
                    ['Personal Training', '1-on-1 coaching with weekly progress and form reviews.'],
                    ['Weight Loss Programs', 'Structured calorie-burn workouts paired with sustainable diet habits.'],
                  ].map(([title, desc]) => (
                    <div key={title} className="r-cq-card flex flex-col h-full border p-5" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)' }}>
                      <h3 className="r-step-1 font-bold uppercase" style={{ color: 'var(--site-primary)', fontFamily: 'var(--site-font-heading)' }}>{title}</h3>
                      <p className="mt-1.5 r-step--1 leading-relaxed" style={{ color: 'var(--site-muted)' }}>{desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* MACHINES PREVIEW */}
            <section className="r-container r-section">
              <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--site-primary)' }}>Equipment</p>
                  <h2 className="mt-1 r-step-2 font-black uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>Our Machines</h2>
                </div>
                <Link
                  href={`${basePath}/machines`}
                  onClick={(e) => {
                    if (isPreview && onNavigatePage) {
                      e.preventDefault();
                      onNavigatePage('machines');
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center text-sm font-bold uppercase"
                  style={{ color: 'var(--site-accent)' }}
                >
                  View All →
                </Link>
              </div>
              {machines.length > 0 ? (
                <SiteMachinesGrid machines={machines.slice(0, 6)} />
              ) : (
                <p className="py-8 text-center text-sm mx-auto" style={{ color: 'var(--site-muted)' }}>Add machines in Website Builder → 4. Machines to showcase them here.</p>
              )}
            </section>

            {/* PRICING */}
            {plans.length > 0 && (
              <section className="r-container r-section">
                <div className="mb-10 text-center space-y-2">
                  <p className="text-xs font-bold uppercase tracking-[0.28em] mx-auto" style={{ color: 'var(--site-primary)' }}>Membership</p>
                  <h2 className="r-step-3 font-black uppercase mx-auto" style={{ fontFamily: 'var(--site-font-heading)' }}>Choose Your Plan</h2>
                </div>
                <div className="r-grid-auto" style={{ '--grid-min': '18rem', '--grid-gap': 'var(--space-md)' } as React.CSSProperties}>
                  {plans.map((p) => (
                    <div
                      key={p.id}
                      className="r-cq-card relative flex flex-col justify-between h-full border p-7"
                      style={{
                        borderRadius: 'var(--site-radius)',
                        borderColor: p.featured ? 'var(--site-primary)' : 'color-mix(in srgb, var(--site-text) 12%, transparent)',
                        backgroundColor: 'color-mix(in srgb, var(--site-text) 3%, transparent)',
                      }}
                    >
                      {p.featured && (
                        <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 text-xs font-bold uppercase tracking-widest text-[#0A1020]" style={{ backgroundColor: 'var(--site-primary)' }}>
                          Most Popular
                        </span>
                      )}
                      <div>
                        <h3 className="r-step-1 font-bold uppercase" style={{ color: 'var(--site-accent)' }}>{p.name}</h3>
                        <p className="mt-3 r-step-3 font-black tabular-nums" style={{ fontFamily: 'var(--site-font-heading)' }}>
                          ₹{p.price.toLocaleString('en-IN')} <span className="text-sm font-normal" style={{ color: 'var(--site-muted)' }}>/ {p.durationDays}d</span>
                        </p>
                        {p.description && <p className="mt-3 r-step--1" style={{ color: 'var(--site-muted)' }}>{p.description}</p>}
                      </div>
                      <Link
                        href={`${basePath}/contact#enquiry`}
                        onClick={(e) => {
                          if (isPreview && onNavigatePage) {
                            e.preventDefault();
                            onNavigatePage('contact');
                          }
                        }}
                        className="mt-6 flex min-h-[48px] items-center justify-center py-2.5 text-center text-sm font-extrabold uppercase tracking-wider"
                        style={{
                          borderRadius: 'var(--site-radius)',
                          backgroundColor: p.featured ? 'var(--site-primary)' : 'transparent',
                          color: p.featured ? '#0A1020' : 'var(--site-primary)',
                          border: p.featured ? 'none' : '1px solid var(--site-primary)',
                        }}
                      >
                        Join Now
                      </Link>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* TRAINERS PREVIEW */}
            {trainers.length > 0 && (
              <section className="r-container r-section">
                <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--site-primary)' }}>Coaching Team</p>
                    <h2 className="mt-1 r-step-2 font-black uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>Meet Our Trainers</h2>
                  </div>
                  <Link
                    href={`${basePath}/about`}
                    onClick={(e) => {
                      if (isPreview && onNavigatePage) {
                        e.preventDefault();
                        onNavigatePage('about');
                      }
                    }}
                    className="inline-flex min-h-[44px] items-center text-sm font-bold uppercase"
                    style={{ color: 'var(--site-accent)' }}
                  >
                    All Trainers →
                  </Link>
                </div>
                <div className="r-grid-auto" style={{ '--grid-min': '220px', '--grid-gap': 'var(--space-md)' } as React.CSSProperties}>
                  {trainers.slice(0, 4).map((t) => (
                    <div key={t.id} className="r-cq-card flex flex-col h-full overflow-hidden border" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
                      {t.photo ? (
                        <img src={t.photo} alt={t.name} width={400} height={420} loading="lazy" decoding="async" className="aspect-[4/4] w-full object-cover object-top" />
                      ) : (
                        <div className="flex aspect-[4/4] items-center justify-center" style={{ backgroundColor: 'color-mix(in srgb, var(--site-primary) 10%, transparent)' }}>
                          <Users className="h-10 w-10 opacity-40" style={{ color: 'var(--site-primary)' }} />
                        </div>
                      )}
                      <div className="p-4 text-center">
                        <h3 className="r-step-1 font-bold uppercase">{t.name}</h3>
                        <p className="text-sm mt-0.5 mx-auto" style={{ color: 'var(--site-primary)' }}>{t.speciality}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* TESTIMONIALS */}
            {testimonials.length > 0 && (
              <section className="r-container r-section">
                <h2 className="mb-8 text-center r-step-2 font-black uppercase mx-auto" style={{ fontFamily: 'var(--site-font-heading)' }}>Member Stories</h2>
                <div className="r-grid-auto" style={{ '--grid-min': '18rem', '--grid-gap': 'var(--space-md)' } as React.CSSProperties}>
                  {testimonials.map((t) => (
                    <div key={t.id} className="r-cq-card flex flex-col justify-between h-full border p-6 space-y-3" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)' }}>
                      <div className="text-sm tracking-widest" style={{ color: 'var(--site-accent)' }}>{'★'.repeat(Math.max(1, t.rating || 5))}</div>
                      <p className="r-step--1 italic" style={{ color: 'var(--site-muted)' }}>&ldquo;{t.text}&rdquo;</p>
                      <p className="text-sm font-bold uppercase" style={{ color: 'var(--site-primary)' }}>{t.name}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* CTA BANNER */}
            <section id="enquiry" className="r-container r-section">
              <div className="mx-auto max-w-4xl border p-5 sm:p-10" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-primary) 35%, transparent)' }}>
                <div className="mb-6 text-center space-y-2">
                  <p className="text-xs font-bold uppercase tracking-[0.28em] mx-auto" style={{ color: 'var(--site-primary)' }}>Free Trial</p>
                  <h2 className="r-step-2 font-black uppercase mx-auto" style={{ fontFamily: 'var(--site-font-heading)' }}>Your Fitness Journey Starts Today</h2>
                </div>
                <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
              </div>
            </section>
          </>
        )}

        {/* INNER PAGE BANNER */}
        {page !== 'home' && page !== 'about' && (
          <section className="border-b py-[var(--space-lg)]" style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}>
            <div className="container space-y-2">
              <h1 className="r-h1 font-black uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>
                {pageTitleMap[page].title}
              </h1>
              <p className="max-w-2xl r-step-0" style={{ color: 'var(--site-muted)' }}>{pageTitleMap[page].sub}</p>
            </div>
          </section>
        )}

        {page === 'machines' && (
          <section className="r-container r-section space-y-12">
            <SiteMachinesGrid machines={machines} />
            <div className="r-grid-auto border p-5 sm:p-6" style={{ '--grid-min': '220px', '--grid-gap': 'var(--space-md)', borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' } as React.CSSProperties}>
              {[
                ['Commercial Calibration', 'Heavy-duty bearings, smooth cables, and competition-grade weight tolerances.'],
                ['Daily Maintenance', 'Inspected and sanitized every day for safe, uninterrupted training.'],
                ['Full-Body Coverage', 'Dedicated zones for Strength, Cardio, Free Weights, and Functional work.'],
              ].map(([t, d]) => (
                <div key={t} className="space-y-1">
                  <h3 className="r-step-1 font-bold uppercase" style={{ color: 'var(--site-primary)' }}>{t}</h3>
                  <p className="r-step--1" style={{ color: 'var(--site-muted)' }}>{d}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {page === 'gallery' && (
          <section className="r-container r-section">
            <SiteGalleryLightbox items={gallery} />
          </section>
        )}

        {page === 'about' && (
          <RoyalAboutView
            data={data}
            basePath={basePath}
            heroBgFallback={hero.image || '/hero-canvases/violet-bike.png'}
            isPreview={isPreview}
            onNavigatePage={onNavigatePage}
          />
        )}

        {page === 'contact' && (
          <section id="enquiry" className="r-container r-section space-y-12">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-5">
                {phone && (
                  <a href={`tel:${phone}`} className="flex min-h-[48px] items-center gap-3 border p-4 hover:border-[var(--site-primary)] transition-colors" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
                    <Phone className="h-5 w-5 shrink-0" style={{ color: 'var(--site-primary)' }} />
                    <span className="text-sm font-semibold">{phone}</span>
                  </a>
                )}
                {email && (
                  <a href={`mailto:${email}`} className="flex min-h-[48px] items-center gap-3 border p-4 hover:border-[var(--site-primary)] transition-colors" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
                    <Mail className="h-5 w-5 shrink-0" style={{ color: 'var(--site-primary)' }} />
                    <span className="text-sm break-words min-w-0">{email}</span>
                  </a>
                )}
                <a
                  href={
                    safeHttpUrl(socialLinks.mapsUrl) ||
                    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || gymProfile.name)}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[48px] flex-wrap items-center justify-between gap-3 border p-4 transition-colors hover:border-[var(--site-primary)]"
                  style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <MapPin className="h-5 w-5 shrink-0" style={{ color: 'var(--site-primary)' }} />
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--site-primary)' }}>Location</p>
                      <p className="text-sm break-words" style={{ color: 'var(--site-muted)' }}>{address || `${gymProfile.name} on Google Maps`}</p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded px-3 py-1.5 text-xs font-bold uppercase" style={{ backgroundColor: 'color-mix(in srgb, var(--site-primary) 14%, transparent)', color: 'var(--site-primary)' }}>
                    Open Map ↗
                  </span>
                </a>
                {(() => {
                  const safeMapEmbedUrl = safeHttpUrl(contact.mapEmbedUrl);
                  return safeMapEmbedUrl && !safeMapEmbedUrl.startsWith('#') ? (
                    <div className="r-embed-16-9 rounded-xl border border-[var(--site-border)]">
                      <iframe
                        src={safeMapEmbedUrl}
                        title={`${gymProfile.name} location map`}
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                      />
                    </div>
                  ) : null;
                })()}
                {timings && timings.length > 0 && (
                  <div className="border p-4 space-y-1.5 text-sm" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
                    <p className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--site-primary)' }}>Gym Timings</p>
                    {timings.map((tm) => (
                      <div key={tm.day} className="flex justify-between gap-3 border-b py-1.5" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 8%, transparent)' }}>
                        <span>{tm.day}</span>
                        <span style={{ color: 'var(--site-muted)' }}>{tm.closed ? 'Closed' : `${tm.open} – ${tm.close}`}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border p-5 sm:p-8 lg:col-span-7" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 14%, transparent)' }}>
                <h2 className="mb-4 r-step-2 font-black uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>Book Your Free Trial</h2>
                <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
              </div>
            </div>

            {/* FAQ Accordion (8 Questions) */}
            <div className="space-y-4">
              <h2 className="r-step-2 font-black uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>Frequently Asked Questions</h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {FAQS.map((item, idx) => (
                  <div key={item.q} className="border" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                      className="flex min-h-[48px] w-full items-center justify-between gap-3 p-4 text-left text-sm font-bold uppercase tracking-wide"
                    >
                      <span>{item.q}</span>
                      <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`} />
                    </button>
                    {openFaq === idx && (
                      <p className="border-t px-4 py-3 text-sm leading-relaxed" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 8%, transparent)', color: 'var(--site-muted)' }}>
                        {item.a}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      <LuxurySiteFooter
        gymName={gymProfile.name}
        tagline={gymProfile.tagline}
        contact={contact}
        socialLinks={socialLinks}
        timings={timings}
        basePath={basePath}
        navItems={visibleNav}
        isPreview={isPreview}
        onNavigatePage={onNavigatePage}
      />

      <LuxuryMobileBottomHeader
        basePath={basePath}
        activePage={page}
        navItems={visibleNav}
        isPreview={isPreview}
        onNavigatePage={onNavigatePage}
      />
    </SiteThemeProvider>
  );
}
