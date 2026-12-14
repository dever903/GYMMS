import React from 'react';
import Link from 'next/link';
import { TemplateProps, WebsitePageKey } from '@/lib/website-types';
import { SiteThemeProvider } from '@/components/site/SiteThemeProvider';
import { SiteEnquiryForm } from '@/components/site/SiteEnquiryForm';
import { SiteGalleryLightbox } from '@/components/site/SiteGalleryLightbox';
import { SiteMachinesGrid } from '@/components/site/SiteMachinesGrid';
import { SiteMobileCtaBar } from '@/components/site/SiteMobileCtaBar';

const NAV: Array<{ key: WebsitePageKey; label: string; suffix: string }> = [
  { key: 'home', label: 'Studio', suffix: '' },
  { key: 'machines', label: 'Equipment', suffix: '/machines' },
  { key: 'gallery', label: 'Gallery', suffix: '/gallery' },
  { key: 'about', label: 'Team', suffix: '/about' },
  { key: 'contact', label: 'Contact', suffix: '/contact' },
];

export function ModernStudioTemplate({ data, page, basePath }: TemplateProps) {
  const { gymProfile, websiteConfig, plans, trainers, machines, gallery } = data;
  const { theme, hero, about, socialLinks, contact, pages } = websiteConfig;
  const visibleNav = NAV.filter((n) => pages[n.key] !== false);

  return (
    <SiteThemeProvider theme={theme}>
      <div
        style={{
          backgroundImage:
            'radial-gradient(600px circle at 15% 10%, color-mix(in srgb, var(--site-primary) 16%, transparent), transparent 60%), radial-gradient(500px circle at 85% 20%, color-mix(in srgb, var(--site-accent) 12%, transparent), transparent 60%)',
        }}
      >
        <header className="sticky top-0 z-30 border-b backdrop-blur-md" style={{ backgroundColor: 'color-mix(in srgb, var(--site-bg) 82%, transparent)', borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)' }}>
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
            <Link href={basePath} className="text-base font-bold">{gymProfile.name}</Link>
            <nav className="hidden md:flex gap-6 text-xs font-medium">
              {visibleNav.map((n) => (
                <Link key={n.key} href={`${basePath}${n.suffix}`} style={{ color: page === n.key ? 'var(--site-primary)' : 'var(--site-muted)' }}>
                  {n.label}
                </Link>
              ))}
            </nav>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 sm:px-6 py-12 space-y-14 pb-24 md:pb-12">
          {page === 'home' && (
            <>
              <section className="rounded-2xl border p-8 sm:p-14 backdrop-blur-md space-y-5" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)', backgroundColor: 'color-mix(in srgb, var(--site-text) 4%, transparent)' }}>
                <h1 className="text-4xl sm:text-6xl font-bold tracking-tight" style={{ fontFamily: 'var(--site-font-heading)' }}>{hero.title}</h1>
                <p className="text-sm sm:text-base max-w-xl" style={{ color: 'var(--site-muted)' }}>{hero.subtitle}</p>
                <a href="#enquiry" className="inline-block rounded-xl px-6 py-3 text-xs font-semibold" style={{ backgroundColor: 'var(--site-primary)', color: '#0A1020' }}>
                  {hero.ctaText || 'Start Free Trial'}
                </a>
              </section>
              {plans.length > 0 && (
                <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {plans.map((p) => (
                    <div key={p.id} className="rounded-2xl border p-6 backdrop-blur-md" style={{ borderColor: p.featured ? 'var(--site-primary)' : 'color-mix(in srgb, var(--site-text) 12%, transparent)', backgroundColor: 'color-mix(in srgb, var(--site-text) 4%, transparent)' }}>
                      <h3 className="text-lg font-semibold">{p.name}</h3>
                      <p className="mt-2 text-3xl font-bold tabular-nums">₹{p.price.toLocaleString('en-IN')}</p>
                      <p className="text-xs mt-1" style={{ color: 'var(--site-muted)' }}>{p.durationDays} days</p>
                    </div>
                  ))}
                </section>
              )}
              <section id="enquiry" className="rounded-2xl border p-8 backdrop-blur-md" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)', backgroundColor: 'color-mix(in srgb, var(--site-text) 4%, transparent)' }}>
                <h2 className="text-2xl font-bold mb-4">Book a Studio Tour</h2>
                <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
              </section>
            </>
          )}
          {page === 'machines' && <SiteMachinesGrid machines={machines} />}
          {page === 'gallery' && <SiteGalleryLightbox items={gallery} />}
          {page === 'about' && (
            <div className="space-y-8">
              <h1 className="text-4xl font-bold">Our Studio</h1>
              <p className="text-sm max-w-2xl" style={{ color: 'var(--site-muted)' }}>{about.text}</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {trainers.map((t) => (
                  <div key={t.id} className="rounded-2xl border p-4" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
                    <p className="font-semibold">{t.name}</p>
                    <p className="text-xs" style={{ color: 'var(--site-accent)' }}>{t.speciality}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
          {page === 'contact' && (
            <div id="enquiry" className="max-w-xl">
              <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
            </div>
          )}
        </main>
        <SiteMobileCtaBar phone={contact.phone || gymProfile.phone} whatsapp={socialLinks.whatsapp} basePath={basePath} />
      </div>
    </SiteThemeProvider>
  );
}
