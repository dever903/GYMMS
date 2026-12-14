import React from 'react';
import Link from 'next/link';
import { TemplateProps, WebsitePageKey } from '@/lib/website-types';
import { SiteThemeProvider } from '@/components/site/SiteThemeProvider';
import { SiteEnquiryForm } from '@/components/site/SiteEnquiryForm';
import { SiteGalleryLightbox } from '@/components/site/SiteGalleryLightbox';
import { SiteMachinesGrid } from '@/components/site/SiteMachinesGrid';
import { SiteMobileCtaBar } from '@/components/site/SiteMobileCtaBar';

const NAV: Array<{ key: WebsitePageKey; label: string; suffix: string }> = [
  { key: 'home', label: 'Floor', suffix: '' },
  { key: 'machines', label: 'Gear', suffix: '/machines' },
  { key: 'gallery', label: 'Photos', suffix: '/gallery' },
  { key: 'about', label: 'Gym', suffix: '/about' },
  { key: 'contact', label: 'Join', suffix: '/contact' },
];

export function BoxingCrossfitTemplate({ data, page, basePath }: TemplateProps) {
  const { gymProfile, websiteConfig, plans, trainers, machines, gallery } = data;
  const { theme, hero, about, timings, socialLinks, contact, pages } = websiteConfig;
  const visibleNav = NAV.filter((n) => pages[n.key] !== false);

  return (
    <SiteThemeProvider theme={theme}>
      <header className="border-b-2" style={{ borderColor: 'var(--site-primary)' }}>
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href={basePath} className="text-xl font-black uppercase tracking-tighter" style={{ fontFamily: 'var(--site-font-heading)' }}>
            {gymProfile.name}
          </Link>
          <nav className="hidden md:flex gap-5 text-xs font-bold uppercase tracking-wider">
            {visibleNav.map((n) => (
              <Link key={n.key} href={`${basePath}${n.suffix}`} style={{ color: page === n.key ? 'var(--site-accent)' : 'var(--site-text)' }}>
                {n.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-12 pb-24 md:pb-12">
        {page === 'home' && (
          <>
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-8 border-2 p-8 flex flex-col justify-between" style={{ borderColor: 'var(--site-text)', borderRadius: 'var(--site-radius)' }}>
                <div className="space-y-4">
                  <span className="inline-block px-2.5 py-0.5 text-[11px] font-bold uppercase" style={{ backgroundColor: 'var(--site-primary)', color: '#0A1020' }}>
                    {gymProfile.tagline || 'Boxing · Conditioning'}
                  </span>
                  <h1 className="text-4xl sm:text-6xl font-black uppercase leading-none" style={{ fontFamily: 'var(--site-font-heading)' }}>
                    {hero.title}
                  </h1>
                  <p className="text-sm max-w-lg" style={{ color: 'var(--site-muted)' }}>{hero.subtitle}</p>
                </div>
                <div className="pt-6">
                  <a href="#enquiry" className="inline-block px-6 py-3 text-xs font-black uppercase tracking-wider" style={{ backgroundColor: 'var(--site-accent)', color: '#0A1020', borderRadius: 'var(--site-radius)' }}>
                    {hero.ctaText || 'Start Training'}
                  </a>
                </div>
              </div>
              <div className="lg:col-span-4 grid grid-cols-1 gap-4">
                {about.stats.slice(0, 3).map((s) => (
                  <div key={s.id} className="border-2 p-5 flex items-baseline justify-between" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 25%, transparent)', borderRadius: 'var(--site-radius)' }}>
                    <span className="text-xs uppercase font-bold" style={{ color: 'var(--site-muted)' }}>{s.label}</span>
                    <span className="text-3xl font-black tabular-nums" style={{ color: 'var(--site-primary)', fontFamily: 'var(--site-font-heading)' }}>{s.value}</span>
                  </div>
                ))}
              </div>
            </section>

            {plans.length > 0 && (
              <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {plans.map((p) => (
                  <div key={p.id} className="border-2 p-6" style={{ borderColor: p.featured ? 'var(--site-accent)' : 'color-mix(in srgb, var(--site-text) 20%, transparent)', borderRadius: 'var(--site-radius)' }}>
                    <h3 className="text-xl font-black uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>{p.name}</h3>
                    <p className="mt-2 text-3xl font-black tabular-nums">₹{p.price.toLocaleString('en-IN')}</p>
                    <p className="text-xs mt-1" style={{ color: 'var(--site-muted)' }}>{p.durationDays} days</p>
                  </div>
                ))}
              </section>
            )}

            <section id="enquiry" className="border-2 p-6 sm:p-8" style={{ borderColor: 'var(--site-primary)', borderRadius: 'var(--site-radius)' }}>
              <h2 className="text-2xl font-black uppercase mb-4" style={{ fontFamily: 'var(--site-font-heading)' }}>Drop-In / Trial</h2>
              <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
            </section>
          </>
        )}
        {page === 'machines' && <SiteMachinesGrid machines={machines} />}
        {page === 'gallery' && <SiteGalleryLightbox items={gallery} />}
        {page === 'about' && (
          <div className="space-y-8">
            <h1 className="text-4xl font-black uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>The Box</h1>
            <p className="text-sm max-w-2xl" style={{ color: 'var(--site-muted)' }}>{about.text}</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {trainers.map((t) => (
                <div key={t.id} className="border-2 p-4" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 20%, transparent)' }}>
                  <p className="font-bold uppercase">{t.name}</p>
                  <p className="text-xs" style={{ color: 'var(--site-accent)' }}>{t.speciality}</p>
                </div>
              ))}
            </div>
            {timings.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {timings.map((t) => (
                  <div key={t.day} className="border p-2.5" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 15%, transparent)' }}>
                    <p className="font-bold">{t.day}</p>
                    <p style={{ color: 'var(--site-muted)' }}>{t.closed ? 'Closed' : `${t.open} – ${t.close}`}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {page === 'contact' && (
          <div id="enquiry" className="max-w-2xl space-y-6">
            <h1 className="text-4xl font-black uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>Join The Floor</h1>
            <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
          </div>
        )}
      </main>
      <SiteMobileCtaBar phone={contact.phone || gymProfile.phone} whatsapp={socialLinks.whatsapp} basePath={basePath} />
    </SiteThemeProvider>
  );
}
