import React from 'react';
import Link from 'next/link';
import { TemplateProps, WebsitePageKey } from '@/lib/website-types';
import { SiteThemeProvider } from '@/components/site/SiteThemeProvider';
import { SiteEnquiryForm } from '@/components/site/SiteEnquiryForm';
import { SiteGalleryLightbox } from '@/components/site/SiteGalleryLightbox';
import { SiteMachinesGrid } from '@/components/site/SiteMachinesGrid';
import { SiteMobileCtaBar } from '@/components/site/SiteMobileCtaBar';

const NAV: Array<{ key: WebsitePageKey; label: string; suffix: string }> = [
  { key: 'home', label: 'Sanctuary', suffix: '' },
  { key: 'machines', label: 'Studio', suffix: '/machines' },
  { key: 'gallery', label: 'Moments', suffix: '/gallery' },
  { key: 'about', label: 'Guides', suffix: '/about' },
  { key: 'contact', label: 'Book', suffix: '/contact' },
];

export function BoutiqueWellnessTemplate({ data, page, basePath }: TemplateProps) {
  const { gymProfile, websiteConfig, plans, trainers, machines, gallery } = data;
  const { theme, hero, about, socialLinks, contact, pages } = websiteConfig;
  const visibleNav = NAV.filter((n) => pages[n.key] !== false);

  return (
    <SiteThemeProvider theme={theme}>
      <header className="py-5">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href={basePath} className="text-xl font-medium" style={{ fontFamily: 'var(--site-font-heading)' }}>
            {gymProfile.name}
          </Link>
          <nav className="hidden md:flex gap-6 text-xs" style={{ color: 'var(--site-muted)' }}>
            {visibleNav.map((n) => (
              <Link key={n.key} href={`${basePath}${n.suffix}`} style={{ color: page === n.key ? 'var(--site-primary)' : undefined }}>
                {n.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6 space-y-16 py-8 pb-24 md:pb-12">
        {page === 'home' && (
          <>
            <section className="rounded-3xl p-8 sm:p-14 text-center space-y-5" style={{ backgroundColor: 'color-mix(in srgb, var(--site-primary) 10%, transparent)' }}>
              <p className="text-xs uppercase tracking-[0.25em]" style={{ color: 'var(--site-primary)' }}>{gymProfile.tagline || 'Movement & Mind'}</p>
              <h1 className="text-4xl sm:text-5xl font-normal max-w-2xl mx-auto" style={{ fontFamily: 'var(--site-font-heading)' }}>{hero.title}</h1>
              <p className="text-sm max-w-lg mx-auto" style={{ color: 'var(--site-muted)' }}>{hero.subtitle}</p>
              <a href="#enquiry" className="inline-block rounded-full px-7 py-3 text-xs font-semibold" style={{ backgroundColor: 'var(--site-primary)', color: '#0A1020' }}>
                {hero.ctaText || 'Book a Free Class'}
              </a>
            </section>
            {plans.length > 0 && (
              <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {plans.map((p) => (
                  <div key={p.id} className="rounded-3xl border p-6 text-center space-y-2" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
                    <h3 className="text-lg font-medium">{p.name}</h3>
                    <p className="text-2xl font-semibold tabular-nums" style={{ color: 'var(--site-primary)' }}>₹{p.price.toLocaleString('en-IN')}</p>
                    <p className="text-xs" style={{ color: 'var(--site-muted)' }}>{p.durationDays} days</p>
                  </div>
                ))}
              </section>
            )}
            <section id="enquiry" className="rounded-3xl border p-8" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
              <h2 className="text-2xl mb-4" style={{ fontFamily: 'var(--site-font-heading)' }}>Reserve Your Mat</h2>
              <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
            </section>
          </>
        )}
        {page === 'machines' && <SiteMachinesGrid machines={machines} />}
        {page === 'gallery' && <SiteGalleryLightbox items={gallery} />}
        {page === 'about' && (
          <div className="space-y-8">
            <h1 className="text-4xl" style={{ fontFamily: 'var(--site-font-heading)' }}>Our Philosophy</h1>
            <p className="text-sm leading-relaxed max-w-2xl" style={{ color: 'var(--site-muted)' }}>{about.text}</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              {trainers.map((t) => (
                <div key={t.id} className="rounded-2xl border p-4" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
                  <p className="font-medium">{t.name}</p>
                  <p className="text-xs" style={{ color: 'var(--site-primary)' }}>{t.speciality}</p>
                </div>
              ))}
            </div>
          </div>
        )}
        {page === 'contact' && (
          <div id="enquiry" className="max-w-xl mx-auto">
            <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
          </div>
        )}
      </main>
      <SiteMobileCtaBar phone={contact.phone || gymProfile.phone} whatsapp={socialLinks.whatsapp} basePath={basePath} />
    </SiteThemeProvider>
  );
}
