import React from 'react';
import Link from 'next/link';
import { TemplateProps, WebsitePageKey } from '@/lib/website-types';
import { SiteThemeProvider } from '@/components/site/SiteThemeProvider';
import { SiteEnquiryForm } from '@/components/site/SiteEnquiryForm';
import { SiteGalleryLightbox } from '@/components/site/SiteGalleryLightbox';
import { SiteMachinesGrid } from '@/components/site/SiteMachinesGrid';
import { SiteMobileCtaBar } from '@/components/site/SiteMobileCtaBar';

const NAV: Array<{ key: WebsitePageKey; label: string; suffix: string }> = [
  { key: 'home', label: '01 / HOME', suffix: '' },
  { key: 'machines', label: '02 / SPECS', suffix: '/machines' },
  { key: 'gallery', label: '03 / FLOOR', suffix: '/gallery' },
  { key: 'about', label: '04 / CREW', suffix: '/about' },
  { key: 'contact', label: '05 / ENTRY', suffix: '/contact' },
];

export function IndustrialWarehouseTemplate({ data, page, basePath }: TemplateProps) {
  const { gymProfile, websiteConfig, plans, trainers, machines, gallery } = data;
  const { theme, hero, about, socialLinks, contact, pages } = websiteConfig;
  const visibleNav = NAV.filter((n) => pages[n.key] !== false);

  return (
    <SiteThemeProvider theme={theme}>
      <div
        style={{
          backgroundImage:
            'linear-gradient(to right, color-mix(in srgb, var(--site-text) 4%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--site-text) 4%, transparent) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      >
        <header className="border-b" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 16%, transparent)' }}>
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 font-mono text-xs">
            <Link href={basePath} className="font-bold uppercase tracking-widest">{gymProfile.name}</Link>
            <nav className="hidden md:flex gap-5">
              {visibleNav.map((n) => (
                <Link key={n.key} href={`${basePath}${n.suffix}`} style={{ color: page === n.key ? 'var(--site-primary)' : 'var(--site-muted)' }}>
                  {n.label}
                </Link>
              ))}
            </nav>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 sm:px-6 py-12 space-y-12 pb-24 md:pb-12">
          {page === 'home' && (
            <>
              <section className="border p-8 sm:p-12 space-y-5" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 20%, transparent)', backgroundColor: 'color-mix(in srgb, var(--site-bg) 90%, transparent)' }}>
                <p className="font-mono text-xs uppercase" style={{ color: 'var(--site-accent)' }}>{'// '} {gymProfile.city || 'WAREHOUSE'} · IRON FLOOR</p>
                <h1 className="text-4xl sm:text-6xl font-bold uppercase tracking-tight" style={{ fontFamily: 'var(--site-font-heading)' }}>{hero.title}</h1>
                <p className="text-sm max-w-xl" style={{ color: 'var(--site-muted)' }}>{hero.subtitle}</p>
                <a href="#enquiry" className="inline-block border px-5 py-2.5 font-mono text-xs font-bold uppercase" style={{ borderColor: 'var(--site-primary)', color: 'var(--site-primary)' }}>
                  {hero.ctaText || 'REQUEST ACCESS ->'}
                </a>
              </section>
              {plans.length > 0 && (
                <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {plans.map((p) => (
                    <div key={p.id} className="border p-5 font-mono" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 16%, transparent)', backgroundColor: 'var(--site-bg)' }}>
                      <p className="text-xs" style={{ color: 'var(--site-muted)' }}>{p.planType}</p>
                      <h3 className="text-lg font-bold mt-1">{p.name}</h3>
                      <p className="text-2xl font-bold mt-2 tabular-nums" style={{ color: 'var(--site-primary)' }}>₹{p.price.toLocaleString('en-IN')}</p>
                    </div>
                  ))}
                </section>
              )}
              <section id="enquiry" className="border p-6" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 20%, transparent)', backgroundColor: 'var(--site-bg)' }}>
                <h2 className="font-mono text-lg font-bold uppercase mb-4">{'// '} Trial Pass</h2>
                <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
              </section>
            </>
          )}
          {page === 'machines' && <SiteMachinesGrid machines={machines} />}
          {page === 'gallery' && <SiteGalleryLightbox items={gallery} />}
          {page === 'about' && (
            <div className="space-y-6">
              <h1 className="text-4xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>Warehouse Specs</h1>
              <p className="text-sm max-w-2xl" style={{ color: 'var(--site-muted)' }}>{about.text}</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {trainers.map((t) => (
                  <div key={t.id} className="border p-4 font-mono text-xs">
                    <p className="font-bold">{t.name}</p>
                    <p style={{ color: 'var(--site-accent)' }}>{t.speciality}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
          {page === 'contact' && (
            <div id="enquiry" className="max-w-2xl">
              <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
            </div>
          )}
        </main>
        <SiteMobileCtaBar phone={contact.phone || gymProfile.phone} whatsapp={socialLinks.whatsapp} basePath={basePath} />
      </div>
    </SiteThemeProvider>
  );
}
