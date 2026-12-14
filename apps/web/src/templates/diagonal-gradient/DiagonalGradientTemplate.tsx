import React from 'react';
import Link from 'next/link';
import { Phone } from 'lucide-react';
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

export function DiagonalGradientTemplate({ data, page, basePath }: TemplateProps) {
  const { gymProfile, websiteConfig, plans, trainers, machines, gallery } = data;
  const { theme, hero, about, timings, socialLinks, contact, pages } = websiteConfig;
  const visibleNav = NAV.filter((n) => pages[n.key] !== false);
  const phone = contact.phone || gymProfile.phone;

  return (
    <SiteThemeProvider theme={theme}>
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)',
          backgroundColor: 'color-mix(in srgb, var(--site-bg) 88%, transparent)',
        }}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href={basePath} className="flex items-center gap-2.5">
            {gymProfile.logo && (
              <img src={gymProfile.logo} alt={gymProfile.name} className="h-9 w-9 rounded object-cover" />
            )}
            <span className="text-lg font-extrabold uppercase tracking-tight" style={{ fontFamily: 'var(--site-font-heading)' }}>
              {gymProfile.name}
            </span>
          </Link>
          <nav className="hidden md:flex items-center gap-6 text-xs font-bold uppercase tracking-wider">
            {visibleNav.map((n) => (
              <Link
                key={n.key}
                href={`${basePath}${n.suffix}`}
                style={{ color: page === n.key ? 'var(--site-accent)' : 'var(--site-text)' }}
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <a
            href={`${basePath}/contact#enquiry`}
            className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#0A1020]"
            style={{
              borderRadius: 'var(--site-radius)',
              backgroundImage: 'linear-gradient(90deg, var(--site-primary), var(--site-accent))',
            }}
          >
            {hero.ctaText || 'Join Now'}
          </a>
        </div>
      </header>

      <main className="pb-24 md:pb-12">
        {page === 'home' && (
          <>
            {/* Diagonal Slash Hero */}
            <section className="relative overflow-hidden border-b" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)' }}>
              <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 py-10 sm:px-6 md:grid-cols-2 lg:py-16">
                <div className="relative z-10 min-w-0 space-y-4">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.2em] uppercase" style={{ color: 'var(--site-accent)' }}>
                    <span>&gt;&gt;&gt;&gt;</span>
                    <span className="truncate">{gymProfile.tagline || 'Personal Training & Strength'}</span>
                  </div>
                  <h1
                    className="inline-block text-3xl font-black uppercase leading-[1.02] sm:text-4xl lg:text-5xl"
                    style={{
                      fontFamily: 'var(--site-font-heading)',
                      backgroundImage: 'linear-gradient(90deg, var(--site-primary), var(--site-accent))',
                      WebkitBackgroundClip: 'text',
                      backgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                    }}
                  >
                    {hero.title}
                  </h1>
                  <p className="max-w-lg text-sm leading-relaxed" style={{ color: 'var(--site-muted)' }}>
                    {hero.subtitle}
                  </p>
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <a
                      href={`${basePath}/contact#enquiry`}
                      className="px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-[#0A1020] transition-transform hover:scale-[1.02]"
                      style={{
                        borderRadius: 'var(--site-radius)',
                        backgroundImage: 'linear-gradient(90deg, var(--site-primary), var(--site-accent))',
                      }}
                    >
                      {hero.ctaText || 'Read More'}
                    </a>
                    {phone && (
                      <a href={`tel:${phone}`} className="inline-flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--site-text)' }}>
                        <Phone className="h-4 w-4" style={{ color: 'var(--site-primary)' }} />
                        <span>{phone}</span>
                      </a>
                    )}
                  </div>
                </div>

                <div className="relative min-w-0">
                  <div
                    className="relative overflow-hidden border"
                    style={{
                      borderRadius: 'var(--site-radius)',
                      borderColor: 'color-mix(in srgb, var(--site-primary) 35%, transparent)',
                      clipPath: 'polygon(8% 0%, 100% 0%, 100% 100%, 0% 100%)',
                    }}
                  >
                    {hero.image ? (
                      <img src={hero.image} alt={gymProfile.name} className="h-64 w-full object-cover sm:h-80 lg:h-[400px]" />
                    ) : (
                      <div
                        className="flex h-64 w-full flex-col items-center justify-center p-6 text-center sm:h-80 lg:h-[400px]"
                        style={{ backgroundImage: 'linear-gradient(135deg, color-mix(in srgb, var(--site-primary) 28%, var(--site-bg)), var(--site-bg))' }}
                      >
                        <span className="text-2xl font-black uppercase tracking-wider opacity-40" style={{ fontFamily: 'var(--site-font-heading)', color: 'var(--site-text)' }}>
                          {gymProfile.name}
                        </span>
                        <span className="mt-2 text-xs opacity-60" style={{ color: 'var(--site-muted)' }}>
                          Upload Hero Photo in 3. Home Content
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Machines Preview */}
            {machines.length > 0 && (
              <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
                <div className="mb-6 flex items-end justify-between">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--site-accent)' }}>Equipment</p>
                    <h2 className="text-2xl font-bold uppercase sm:text-3xl" style={{ fontFamily: 'var(--site-font-heading)' }}>Training Floor</h2>
                  </div>
                  <Link href={`${basePath}/machines`} className="text-xs font-bold uppercase" style={{ color: 'var(--site-primary)' }}>
                    View All →
                  </Link>
                </div>
                <SiteMachinesGrid machines={machines.slice(0, 6)} />
              </section>
            )}

            {/* Plans */}
            {plans.length > 0 && (
              <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
                <h2 className="mb-6 text-2xl font-bold uppercase sm:text-3xl" style={{ fontFamily: 'var(--site-font-heading)' }}>Membership Plans</h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {plans.map((p) => (
                    <div
                      key={p.id}
                      className="p-6 border"
                      style={{
                        borderRadius: 'var(--site-radius)',
                        borderColor: p.featured ? 'var(--site-primary)' : 'color-mix(in srgb, var(--site-text) 12%, transparent)',
                        backgroundColor: 'color-mix(in srgb, var(--site-text) 3%, transparent)',
                      }}
                    >
                      <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--site-accent)' }}>{p.durationDays} days</p>
                      <h3 className="mt-1 text-xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>{p.name}</h3>
                      <p className="mt-3 text-3xl font-black tabular-nums" style={{ color: 'var(--site-primary)' }}>₹{p.price.toLocaleString('en-IN')}</p>
                      {p.description && <p className="mt-2 text-xs" style={{ color: 'var(--site-muted)' }}>{p.description}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Enquiry */}
            <section id="enquiry" className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
              <div className="border p-6 sm:p-8" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-primary) 30%, transparent)' }}>
                <h2 className="mb-4 text-2xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>Start Your Program</h2>
                <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
              </div>
            </section>
          </>
        )}

        {page === 'machines' && (
          <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 space-y-6">
            <h1 className="text-3xl font-bold uppercase sm:text-5xl" style={{ fontFamily: 'var(--site-font-heading)' }}>Gym Machines</h1>
            <SiteMachinesGrid machines={machines} />
          </section>
        )}

        {page === 'gallery' && (
          <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 space-y-6">
            <h1 className="text-3xl font-bold uppercase sm:text-5xl" style={{ fontFamily: 'var(--site-font-heading)' }}>Gallery</h1>
            <SiteGalleryLightbox items={gallery} />
          </section>
        )}

        {page === 'about' && (
          <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 space-y-10">
            <h1 className="text-3xl font-bold uppercase sm:text-5xl" style={{ fontFamily: 'var(--site-font-heading)' }}>About {gymProfile.name}</h1>
            <p className="max-w-3xl text-base leading-relaxed" style={{ color: 'var(--site-muted)' }}>{about.text}</p>
            {trainers.length > 0 && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {trainers.map((t) => (
                  <div key={t.id} className="border p-4" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
                    {t.photo && <img src={t.photo} alt={t.name} className="mb-3 h-44 w-full object-cover" style={{ borderRadius: 'var(--site-radius)' }} />}
                    <h3 className="font-bold">{t.name}</h3>
                    <p className="text-xs" style={{ color: 'var(--site-accent)' }}>{t.speciality}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {page === 'contact' && (
          <section id="enquiry" className="mx-auto max-w-7xl grid grid-cols-1 gap-8 px-4 py-12 sm:px-6 lg:grid-cols-2">
            <div className="space-y-4">
              <h1 className="text-3xl font-bold uppercase sm:text-5xl" style={{ fontFamily: 'var(--site-font-heading)' }}>Contact Us</h1>
              <p className="text-sm" style={{ color: 'var(--site-muted)' }}>{contact.address || gymProfile.address}</p>
              {phone && <p className="text-sm font-semibold">{phone}</p>}
              <div className="space-y-1.5 pt-2 text-xs">
                {timings.map((tm) => (
                  <div key={tm.day} className="flex justify-between border-b py-1.5" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 8%, transparent)' }}>
                    <span>{tm.day}</span>
                    <span style={{ color: 'var(--site-muted)' }}>{tm.closed ? 'Closed' : `${tm.open} – ${tm.close}`}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="border p-6" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 14%, transparent)' }}>
              <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
            </div>
          </section>
        )}
      </main>

      <footer className="border-t py-6 text-center text-xs" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)', color: 'var(--site-muted)' }}>
        © {new Date().getFullYear()} {gymProfile.name}
      </footer>
      <SiteMobileCtaBar phone={phone} whatsapp={socialLinks.whatsapp} basePath={basePath} />
    </SiteThemeProvider>
  );
}
