import React from 'react';
import Link from 'next/link';
import { Dumbbell, Flame, Heart, Mail, MapPin, Phone, ShieldCheck, Trophy } from 'lucide-react';
import { TemplateProps, WebsitePageKey } from '@/lib/website-types';
import { SiteThemeProvider } from '@/components/site/SiteThemeProvider';
import { SiteEnquiryForm } from '@/components/site/SiteEnquiryForm';
import { SiteGalleryLightbox } from '@/components/site/SiteGalleryLightbox';
import { SiteMachinesGrid } from '@/components/site/SiteMachinesGrid';
import { SiteMobileCtaBar } from '@/components/site/SiteMobileCtaBar';

const NAV: Array<{ key: WebsitePageKey; label: string; suffix: string }> = [
  { key: 'home', label: 'Home', suffix: '' },
  { key: 'machines', label: 'Machines', suffix: '/machines' },
  { key: 'gallery', label: 'Gallery', suffix: '/gallery' },
  { key: 'about', label: 'About', suffix: '/about' },
  { key: 'contact', label: 'Contact', suffix: '/contact' },
];

export function IronPeakTemplate({ data, page, basePath }: TemplateProps) {
  const { gymProfile, websiteConfig, plans, trainers, machines, gallery, testimonials } = data;
  const { theme, hero, about, timings, socialLinks, contact, pages } = websiteConfig;
  const visibleNav = NAV.filter((n) => pages[n.key] !== false);
  const phone = contact.phone || gymProfile.phone;
  const email = contact.email || gymProfile.email;
  const address = contact.address || gymProfile.address;

  const stats =
    about.stats && about.stats.length > 0
      ? about.stats
      : [
          { id: 's1', value: '12+', label: 'Years Experience' },
          { id: 's2', value: '2,500+', label: 'Happy Members' },
          { id: 's3', value: '25+', label: 'Expert Trainers' },
          { id: 's4', value: `${Math.max(machines.length, 45)}+`, label: 'Pro Machines' },
        ];

  return (
    <SiteThemeProvider theme={theme}>
      <style>{`
        @keyframes ip-marq { to { transform: translateX(-50%); } }
        @keyframes ip-spin { to { transform: rotate(360deg); } }
        @keyframes ip-float { 0%,100%{transform:rotate(-12deg) translateY(0)} 50%{transform:rotate(-8deg) translateY(-14px)} }
        .ip-marq-track { display:inline-flex; gap:48px; animation: ip-marq 28s linear infinite; }
        .ip-ring { transform-origin: 200px 200px; animation: ip-spin 36s linear infinite; }
        .ip-ring-rev { transform-origin: 200px 200px; animation: ip-spin 24s linear infinite reverse; }
        .ip-barbell { transform-origin: 200px 200px; animation: ip-float 6s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .ip-marq-track, .ip-ring, .ip-ring-rev, .ip-barbell { animation: none !important; }
        }
      `}</style>

      {/* Sticky Glass Header */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-xl"
        style={{
          borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)',
          backgroundColor: 'color-mix(in srgb, var(--site-bg) 86%, transparent)',
        }}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href={basePath} className="flex items-center gap-3">
            {gymProfile.logo && (
              <img src={gymProfile.logo} alt={gymProfile.name} className="h-9 w-9 rounded object-cover" />
            )}
            <div className="leading-none">
              <span
                className="block bg-clip-text text-xl font-bold uppercase tracking-[0.18em] text-transparent"
                style={{
                  fontFamily: 'var(--site-font-heading)',
                  backgroundImage: 'linear-gradient(120deg, var(--site-primary), var(--site-accent))',
                }}
              >
                {gymProfile.name}
              </span>
              <small className="mt-1 block text-[9px] uppercase tracking-[0.35em]" style={{ color: 'var(--site-muted)' }}>
                {gymProfile.tagline || 'ELITE FITNESS CLUB'}
              </small>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-xs font-medium uppercase tracking-[0.2em]">
            {visibleNav.map((n) => (
              <Link
                key={n.key}
                href={`${basePath}${n.suffix}`}
                className="py-1 transition-colors"
                style={{
                  color: page === n.key ? 'var(--site-primary)' : 'var(--site-text)',
                  borderBottom: page === n.key ? '1px solid var(--site-primary)' : '1px solid transparent',
                }}
              >
                {n.label}
              </Link>
            ))}
          </nav>

          <a
            href={`${basePath}/contact#enquiry`}
            className="border px-5 py-2 text-xs font-semibold uppercase tracking-[0.18em] transition-all"
            style={{
              borderColor: 'var(--site-primary)',
              color: 'var(--site-primary)',
              borderRadius: 'var(--site-radius)',
            }}
          >
            Join Now
          </a>
        </div>
      </header>

      <main className="pb-24 md:pb-12">
        {page === 'home' && (
          <>
            {/* HERO */}
            <section className="relative overflow-hidden border-b py-16 sm:py-24" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 8%, transparent)' }}>
              {/* Diagonal accent slashes */}
              <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-25">
                <div
                  className="absolute -right-24 top-10 h-20 w-[min(120vw,38rem)] -rotate-45 rounded-full"
                  style={{ backgroundImage: 'linear-gradient(90deg, var(--site-primary), var(--site-accent))' }}
                />
                <div
                  className="absolute right-12 bottom-10 h-12 w-[min(90vw,26rem)] -rotate-45 rounded-full opacity-70"
                  style={{ backgroundImage: 'linear-gradient(90deg, var(--site-primary), var(--site-accent))' }}
                />
              </div>

              <div className="r-container relative z-10 grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
                <div className="space-y-6 lg:col-span-6">
                  <div className="inline-flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.3em]" style={{ color: 'var(--site-primary)' }}>
                    <span className="h-px w-10" style={{ backgroundColor: 'var(--site-primary)' }} />
                    <span>{gymProfile.tagline || 'Premium Fitness Club'}</span>
                  </div>
                  <h1 className="r-step-4 font-bold uppercase tracking-tight" style={{ fontFamily: 'var(--site-font-heading)' }}>
                    {hero.title}
                  </h1>
                  <p className="max-w-xl r-step-0 leading-relaxed" style={{ color: 'var(--site-muted)' }}>
                    {hero.subtitle}
                  </p>
                  <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 pt-2">
                    <a
                      href={`${basePath}/contact#enquiry`}
                      className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 px-7 py-3.5 text-sm font-bold uppercase tracking-[0.14em] text-[#0A1020]"
                      style={{
                        borderRadius: 'var(--site-radius)',
                        backgroundImage: 'linear-gradient(120deg, var(--site-primary), var(--site-accent))',
                      }}
                    >
                      <span>{hero.ctaText || 'Start Free Trial'}</span>
                      <span>→</span>
                    </a>
                    <Link
                      href={`${basePath}/machines`}
                      className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 border px-7 py-3.5 text-sm font-bold uppercase tracking-[0.14em]"
                      style={{
                        borderRadius: 'var(--site-radius)',
                        borderColor: 'var(--site-primary)',
                        color: 'var(--site-primary)',
                      }}
                    >
                      Explore Machines
                    </Link>
                  </div>

                  {/* Hero Mini Stats */}
                  <div className="grid grid-cols-3 gap-4 pt-6 border-t" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)' }}>
                    {stats.slice(0, 3).map((st) => (
                      <div key={st.id}>
                        <b className="block text-2xl font-bold sm:text-3xl" style={{ fontFamily: 'var(--site-font-heading)', color: 'var(--site-primary)' }}>
                          {st.value}
                        </b>
                        <small className="text-[10px] uppercase tracking-[0.2em]" style={{ color: 'var(--site-muted)' }}>
                          {st.label}
                        </small>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right: Admin Uploaded Hero Photo OR Signature Animated Barbell Art */}
                <div className="relative flex justify-center lg:col-span-6">
                  {hero.image ? (
                    <div
                      className="relative w-full max-w-lg overflow-hidden border p-2 shadow-2xl"
                      style={{
                        borderRadius: 'var(--site-radius)',
                        borderColor: 'color-mix(in srgb, var(--site-primary) 45%, transparent)',
                        backgroundColor: 'color-mix(in srgb, var(--site-text) 4%, transparent)',
                      }}
                    >
                      <img
                        src={hero.image}
                        alt={gymProfile.name}
                        width={960}
                        height={720}
                        fetchPriority="high"
                        decoding="async"
                        className="aspect-[4/3] w-full object-cover"
                        style={{ borderRadius: 'var(--site-radius)' }}
                      />
                    </div>
                  ) : (
                    <div className="relative flex aspect-square w-[min(100%,25rem)] items-center justify-center">
                      <svg viewBox="0 0 400 400" className="h-full w-full overflow-visible" aria-hidden="true">
                        <defs>
                          <linearGradient id="ip-gp" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0" stopColor="var(--site-primary)" />
                            <stop offset="1" stopColor="var(--site-accent)" />
                          </linearGradient>
                          <radialGradient id="ip-gl" cx=".5" cy=".5" r=".5">
                            <stop offset="0" stopColor="var(--site-primary)" stopOpacity=".4" />
                            <stop offset="1" stopColor="var(--site-primary)" stopOpacity="0" />
                          </radialGradient>
                        </defs>
                        <circle cx="200" cy="200" r="190" fill="url(#ip-gl)" />
                        <g className="ip-ring">
                          <circle cx="200" cy="200" r="174" stroke="var(--site-primary)" strokeOpacity=".5" strokeWidth="1.5" strokeDasharray="4 12" fill="none" />
                        </g>
                        <g className="ip-ring-rev">
                          <circle cx="200" cy="200" r="140" stroke="var(--site-accent)" strokeOpacity=".45" strokeWidth="1.5" strokeDasharray="24 14" fill="none" />
                        </g>
                        <g className="ip-barbell">
                          <rect x="20" y="194" width="360" height="12" rx="6" fill="#e5e2ee" />
                          <rect x="74" y="116" width="26" height="168" rx="8" fill="url(#ip-gp)" />
                          <rect x="300" y="116" width="26" height="168" rx="8" fill="url(#ip-gp)" />
                          <rect x="104" y="138" width="20" height="124" rx="6" fill="url(#ip-gp)" opacity=".85" />
                          <rect x="276" y="138" width="20" height="124" rx="6" fill="url(#ip-gp)" opacity=".85" />
                        </g>
                      </svg>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* MARQUEE */}
            <div
              className="overflow-hidden border-b py-4 whitespace-nowrap"
              style={{
                borderColor: 'color-mix(in srgb, var(--site-text) 8%, transparent)',
                backgroundColor: 'color-mix(in srgb, var(--site-text) 2%, transparent)',
              }}
            >
              <div className="ip-marq-track text-2xl font-bold uppercase tracking-widest sm:text-3xl" style={{ fontFamily: 'var(--site-font-heading)' }}>
                <span>Strength</span>
                <span style={{ color: 'var(--site-primary)' }}>★</span>
                <span>Discipline</span>
                <span style={{ color: 'var(--site-accent)' }}>★</span>
                <span>Power</span>
                <span style={{ color: 'var(--site-primary)' }}>★</span>
                <span>Luxury</span>
                <span style={{ color: 'var(--site-accent)' }}>★</span>
                <span>Strength</span>
                <span style={{ color: 'var(--site-primary)' }}>★</span>
                <span>Discipline</span>
                <span style={{ color: 'var(--site-accent)' }}>★</span>
                <span>Power</span>
                <span style={{ color: 'var(--site-primary)' }}>★</span>
                <span>Luxury</span>
              </div>
            </div>

            {/* WHY CHOOSE US */}
            <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
              <div className="mb-10 text-center space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.3em]" style={{ color: 'var(--site-primary)' }}>Why Choose Us</p>
                <h2 className="text-3xl font-bold uppercase sm:text-4xl" style={{ fontFamily: 'var(--site-font-heading)' }}>
                  The <span style={{ color: 'var(--site-primary)' }}>{gymProfile.name}</span> Difference
                </h2>
              </div>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                {[
                  { num: '01', Icon: Dumbbell, title: 'Premium Equipment', desc: 'Commercial-grade strength & cardio machines maintained daily for peak performance.' },
                  { num: '02', Icon: Trophy, title: 'Expert Trainers', desc: 'Certified coaches building structured, measurable programs around your goals.' },
                  { num: '03', Icon: ShieldCheck, title: 'Luxury Ambience', desc: 'Spacious training floor, spotless hygiene, and recovery zones you can trust.' },
                ].map(({ num, Icon, title, desc }) => (
                  <div
                    key={num}
                    className="relative overflow-hidden border p-7 transition-transform duration-300 hover:-translate-y-1.5"
                    style={{
                      borderRadius: 'var(--site-radius)',
                      borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)',
                      backgroundColor: 'color-mix(in srgb, var(--site-text) 3%, transparent)',
                    }}
                  >
                    <span className="absolute right-5 top-2 text-6xl font-bold opacity-5" style={{ fontFamily: 'var(--site-font-heading)' }}>{num}</span>
                    <Icon className="mb-4 h-8 w-8" style={{ color: 'var(--site-accent)' }} />
                    <h3 className="mb-2 text-lg font-bold uppercase tracking-wide" style={{ fontFamily: 'var(--site-font-heading)' }}>{title}</h3>
                    <p className="text-xs leading-relaxed sm:text-sm" style={{ color: 'var(--site-muted)' }}>{desc}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* WORLD-CLASS MACHINES PREVIEW (Admin-uploaded machines & images!) */}
            <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
              <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.3em]" style={{ color: 'var(--site-primary)' }}>Our Equipment</p>
                  <h2 className="mt-1 text-3xl font-bold uppercase sm:text-4xl" style={{ fontFamily: 'var(--site-font-heading)' }}>
                    World-Class Machines
                  </h2>
                </div>
                <Link href={`${basePath}/machines`} className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--site-accent)' }}>
                  View All Machines →
                </Link>
              </div>
              {machines.length > 0 ? (
                <SiteMachinesGrid machines={machines.slice(0, 6)} />
              ) : (
                <p className="py-8 text-center text-sm" style={{ color: 'var(--site-muted)' }}>
                  Add machines &amp; photos in Website Builder → 4. Machines to showcase them here.
                </p>
              )}
            </section>

            {/* GALLERY PREVIEW (Admin-uploaded gallery images!) */}
            {gallery.length > 0 && (
              <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
                <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.3em]" style={{ color: 'var(--site-primary)' }}>Inside The Club</p>
                    <h2 className="mt-1 text-3xl font-bold uppercase sm:text-4xl" style={{ fontFamily: 'var(--site-font-heading)' }}>
                      Our Gallery
                    </h2>
                  </div>
                  <Link href={`${basePath}/gallery`} className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--site-accent)' }}>
                    Open Full Gallery →
                  </Link>
                </div>
                <SiteGalleryLightbox items={gallery.slice(0, 6)} />
              </section>
            )}

            {/* PROGRAMS */}
            <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
              <div className="mb-8 text-center">
                <p className="text-xs font-semibold uppercase tracking-[0.3em]" style={{ color: 'var(--site-primary)' }}>Programs</p>
                <h2 className="mt-1 text-3xl font-bold uppercase sm:text-4xl" style={{ fontFamily: 'var(--site-font-heading)' }}>Train Your Way</h2>
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { Icon: Dumbbell, title: 'Strength', desc: 'Progressive overload and heavy compound lifting.' },
                  { Icon: Flame, title: 'Cardio & HIIT', desc: 'Fat loss and metabolic conditioning on pro decks.' },
                  { Icon: Trophy, title: 'Personal Training', desc: '1-on-1 coaching with diet and progress tracking.' },
                  { Icon: Heart, title: 'Mobility & Recovery', desc: 'Flexibility, posture, and guided recovery.' },
                ].map(({ Icon, title, desc }) => (
                  <div
                    key={title}
                    className="border p-6"
                    style={{
                      borderRadius: 'var(--site-radius)',
                      borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)',
                      backgroundColor: 'color-mix(in srgb, var(--site-text) 3%, transparent)',
                    }}
                  >
                    <Icon className="mb-3 h-6 w-6" style={{ color: 'var(--site-primary)' }} />
                    <h3 className="text-base font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>{title}</h3>
                    <p className="mt-1.5 text-xs" style={{ color: 'var(--site-muted)' }}>{desc}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* MEMBERSHIP PLANS */}
            {plans.length > 0 && (
              <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
                <div className="mb-10 text-center">
                  <p className="text-xs font-semibold uppercase tracking-[0.3em]" style={{ color: 'var(--site-primary)' }}>Membership</p>
                  <h2 className="mt-1 text-3xl font-bold uppercase sm:text-4xl" style={{ fontFamily: 'var(--site-font-heading)' }}>Choose Your Plan</h2>
                </div>
                <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                  {plans.map((p) => (
                    <div
                      key={p.id}
                      className="relative flex flex-col justify-between border p-7"
                      style={{
                        borderRadius: 'var(--site-radius)',
                        borderColor: p.featured ? 'var(--site-primary)' : 'color-mix(in srgb, var(--site-text) 12%, transparent)',
                        backgroundColor: 'color-mix(in srgb, var(--site-text) 3%, transparent)',
                      }}
                    >
                      {p.featured && (
                        <span
                          className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest text-[#0A1020]"
                          style={{ backgroundImage: 'linear-gradient(120deg, var(--site-primary), var(--site-accent))' }}
                        >
                          Most Popular
                        </span>
                      )}
                      <div>
                        <h3 className="text-sm font-bold uppercase tracking-[0.25em]" style={{ color: 'var(--site-accent)' }}>{p.name}</h3>
                        <p className="mt-3 text-4xl font-bold tabular-nums" style={{ fontFamily: 'var(--site-font-heading)' }}>
                          ₹{p.price.toLocaleString('en-IN')}{' '}
                          <span className="text-xs font-normal" style={{ color: 'var(--site-muted)' }}>/ {p.durationDays}d</span>
                        </p>
                        {p.description && <p className="mt-3 text-xs leading-relaxed" style={{ color: 'var(--site-muted)' }}>{p.description}</p>}
                      </div>
                      <a
                        href={`${basePath}/contact#enquiry`}
                        className="mt-6 block border py-2.5 text-center text-xs font-bold uppercase tracking-widest"
                        style={{
                          borderRadius: 'var(--site-radius)',
                          borderColor: 'var(--site-primary)',
                          color: p.featured ? '#0A1020' : 'var(--site-primary)',
                          backgroundColor: p.featured ? 'var(--site-primary)' : 'transparent',
                        }}
                      >
                        Choose {p.name}
                      </a>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* TESTIMONIALS */}
            {testimonials.length > 0 && (
              <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
                <div className="mb-8 text-center">
                  <p className="text-xs font-semibold uppercase tracking-[0.3em]" style={{ color: 'var(--site-primary)' }}>Testimonials</p>
                  <h2 className="mt-1 text-3xl font-bold uppercase sm:text-4xl" style={{ fontFamily: 'var(--site-font-heading)' }}>Member Stories</h2>
                </div>
                <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                  {testimonials.map((t) => (
                    <div key={t.id} className="border p-6 space-y-3" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)' }}>
                      <div className="text-xs tracking-widest" style={{ color: 'var(--site-accent)' }}>{'★'.repeat(Math.max(1, t.rating || 5))}</div>
                      <p className="text-sm italic" style={{ color: 'var(--site-muted)' }}>&ldquo;{t.text}&rdquo;</p>
                      <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--site-primary)' }}>{t.name}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* CTA & ENQUIRY */}
            <section id="enquiry" className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
              <div className="border p-6 sm:p-10" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-primary) 35%, transparent)' }}>
                <div className="mb-6 text-center space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.3em]" style={{ color: 'var(--site-primary)' }}>Ready?</p>
                  <h2 className="text-3xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>Start Your Transformation Today</h2>
                </div>
                <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
              </div>
            </section>
          </>
        )}

        {page === 'machines' && (
          <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 space-y-8">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.3em]" style={{ color: 'var(--site-primary)' }}>Our Equipment</p>
              <h1 className="mt-1 text-4xl font-bold uppercase sm:text-5xl" style={{ fontFamily: 'var(--site-font-heading)' }}>World-Class Machines</h1>
            </div>
            <SiteMachinesGrid machines={machines} />
          </section>
        )}

        {page === 'gallery' && (
          <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 space-y-8">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.3em]" style={{ color: 'var(--site-primary)' }}>Inside The Club</p>
              <h1 className="mt-1 text-4xl font-bold uppercase sm:text-5xl" style={{ fontFamily: 'var(--site-font-heading)' }}>Our Gallery</h1>
            </div>
            <SiteGalleryLightbox items={gallery} />
          </section>
        )}

        {page === 'about' && (
          <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 space-y-12">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-center">
              <div className="lg:col-span-5">
                {about.image ? (
                  <img src={about.image} alt={gymProfile.name} className="w-full h-80 object-cover border" style={{ borderRadius: 'var(--site-radius)', borderColor: 'var(--site-primary)' }} />
                ) : (
                  <div className="flex h-80 items-center justify-center border" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-primary) 30%, transparent)' }}>
                    <Dumbbell className="h-14 w-14 opacity-30" style={{ color: 'var(--site-primary)' }} />
                  </div>
                )}
              </div>
              <div className="lg:col-span-7 space-y-4">
                <p className="text-xs font-semibold uppercase tracking-[0.3em]" style={{ color: 'var(--site-primary)' }}>Our Story</p>
                <h1 className="text-4xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>Where Discipline Meets Luxury</h1>
                <p className="text-sm leading-relaxed sm:text-base" style={{ color: 'var(--site-muted)' }}>{about.text}</p>
              </div>
            </div>

            {trainers.length > 0 && (
              <div className="space-y-6">
                <h2 className="text-2xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>Expert Trainers</h2>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {trainers.map((t) => (
                    <div key={t.id} className="overflow-hidden border" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
                      {t.photo && <img src={t.photo} alt={t.name} className="h-56 w-full object-cover" />}
                      <div className="p-4 text-center">
                        <h3 className="font-bold uppercase">{t.name}</h3>
                        <p className="text-xs uppercase tracking-widest mt-0.5" style={{ color: 'var(--site-primary)' }}>{t.speciality}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {page === 'contact' && (
          <section id="enquiry" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 space-y-10">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-5">
                <h1 className="text-4xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>Contact Us</h1>
                {phone && (
                  <div className="flex items-center gap-3 border p-4" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)' }}>
                    <Phone className="h-5 w-5" style={{ color: 'var(--site-primary)' }} />
                    <a href={`tel:${phone}`} className="text-sm">{phone}</a>
                  </div>
                )}
                {email && (
                  <div className="flex items-center gap-3 border p-4" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)' }}>
                    <Mail className="h-5 w-5" style={{ color: 'var(--site-primary)' }} />
                    <a href={`mailto:${email}`} className="text-sm">{email}</a>
                  </div>
                )}
                {address && (
                  <div className="flex items-center gap-3 border p-4" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)' }}>
                    <MapPin className="h-5 w-5 shrink-0" style={{ color: 'var(--site-primary)' }} />
                    <p className="text-sm" style={{ color: 'var(--site-muted)' }}>{address}</p>
                  </div>
                )}
                <div className="border p-4 space-y-1.5 text-xs" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)' }}>
                  <p className="font-bold uppercase tracking-widest mb-2" style={{ color: 'var(--site-primary)' }}>Opening Hours</p>
                  {timings.map((tm) => (
                    <div key={tm.day} className="flex justify-between py-1 border-b" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 8%, transparent)' }}>
                      <span>{tm.day}</span>
                      <span style={{ color: 'var(--site-muted)' }}>{tm.closed ? 'Closed' : `${tm.open} – ${tm.close}`}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="border p-6 sm:p-8 lg:col-span-7" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 14%, transparent)' }}>
                <h2 className="mb-4 text-2xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>Book Your Free Trial</h2>
                <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t py-8 text-center text-xs" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)', color: 'var(--site-muted)' }}>
        © {new Date().getFullYear()} {gymProfile.name}. {gymProfile.tagline}
      </footer>
      <SiteMobileCtaBar phone={phone} whatsapp={socialLinks.whatsapp} basePath={basePath} />
    </SiteThemeProvider>
  );
}
