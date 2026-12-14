import React from 'react';
import Link from 'next/link';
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

export function BoldSplitTemplate({ data, page, basePath }: TemplateProps) {
  const { gymProfile, websiteConfig, plans, trainers, machines, gallery } = data;
  const { theme, hero, about, socialLinks, contact, pages } = websiteConfig;
  const visibleNav = NAV.filter((n) => pages[n.key] !== false);

  return (
    <SiteThemeProvider theme={theme}>
      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-screen">
        {/* Sticky Left Color-Blocked Panel */}
        <aside
          className="lg:col-span-4 lg:sticky lg:top-0 lg:h-screen p-6 sm:p-10 flex flex-col justify-between border-b lg:border-b-0 lg:border-r"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--site-primary) 12%, var(--site-bg))',
            borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)',
          }}
        >
          <div className="space-y-6">
            <Link href={basePath} className="text-2xl font-bold uppercase tracking-tight" style={{ fontFamily: 'var(--site-font-heading)' }}>
              {gymProfile.name}
            </Link>
            <nav className="flex flex-wrap lg:flex-col gap-3 text-xs font-bold uppercase tracking-widest">
              {visibleNav.map((n) => (
                <Link key={n.key} href={`${basePath}${n.suffix}`} style={{ color: page === n.key ? 'var(--site-primary)' : 'var(--site-muted)' }}>
                  {n.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="hidden lg:block space-y-3 pt-8">
            <p className="text-xs" style={{ color: 'var(--site-muted)' }}>{contact.address || gymProfile.address}</p>
            <a href={`${basePath}/contact#enquiry`} className="inline-block px-5 py-2.5 text-xs font-bold uppercase" style={{ backgroundColor: 'var(--site-primary)', color: '#0A1020', borderRadius: 'var(--site-radius)' }}>
              {hero.ctaText || 'Join Today'}
            </a>
          </div>
        </aside>

        {/* Scrolling Right Content */}
        <main className="lg:col-span-8 p-6 sm:p-12 space-y-14 pb-24 lg:pb-12">
          {page === 'home' && (
            <>
              <section className="space-y-5">
                <h1 className="text-4xl sm:text-6xl font-bold uppercase leading-[0.98]" style={{ fontFamily: 'var(--site-font-heading)' }}>
                  {hero.title}
                </h1>
                <p className="max-w-xl text-base" style={{ color: 'var(--site-muted)' }}>{hero.subtitle}</p>
                {hero.image && <img src={hero.image} alt={gymProfile.name} className="w-full h-72 sm:h-96 object-cover" style={{ borderRadius: 'var(--site-radius)' }} />}
              </section>
              {plans.length > 0 && (
                <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {plans.map((p) => (
                    <div key={p.id} className="p-6 border" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 14%, transparent)' }}>
                      <h3 className="text-xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>{p.name}</h3>
                      <p className="mt-2 text-2xl font-bold tabular-nums" style={{ color: 'var(--site-accent)' }}>₹{p.price.toLocaleString('en-IN')}</p>
                      <p className="mt-1 text-xs" style={{ color: 'var(--site-muted)' }}>{p.durationDays} days</p>
                    </div>
                  ))}
                </section>
              )}
              <section id="enquiry" className="p-6 border" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-primary) 30%, transparent)' }}>
                <h2 className="text-2xl font-bold uppercase mb-4" style={{ fontFamily: 'var(--site-font-heading)' }}>Book a Trial</h2>
                <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
              </section>
            </>
          )}
          {page === 'machines' && <SiteMachinesGrid machines={machines} />}
          {page === 'gallery' && <SiteGalleryLightbox items={gallery} />}
          {page === 'about' && (
            <div className="space-y-8">
              <h1 className="text-4xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>About</h1>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--site-muted)' }}>{about.text}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {trainers.map((t) => (
                  <div key={t.id} className="p-4 border" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
                    <p className="font-bold">{t.name}</p>
                    <p className="text-xs" style={{ color: 'var(--site-primary)' }}>{t.speciality}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
          {page === 'contact' && (
            <div id="enquiry" className="space-y-6">
              <h1 className="text-4xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>Contact</h1>
              <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
            </div>
          )}
        </main>
      </div>
      <SiteMobileCtaBar phone={contact.phone || gymProfile.phone} whatsapp={socialLinks.whatsapp} basePath={basePath} />
    </SiteThemeProvider>
  );
}
