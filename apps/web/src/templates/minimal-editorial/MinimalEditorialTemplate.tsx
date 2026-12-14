import React from 'react';
import Link from 'next/link';
import { ArrowRight, MapPin, Phone } from 'lucide-react';
import { TemplateProps, WebsitePageKey } from '@/lib/website-types';
import { SiteThemeProvider } from '@/components/site/SiteThemeProvider';
import { SiteEnquiryForm } from '@/components/site/SiteEnquiryForm';
import { SiteGalleryLightbox } from '@/components/site/SiteGalleryLightbox';
import { SiteMachinesGrid } from '@/components/site/SiteMachinesGrid';
import { SiteMobileCtaBar } from '@/components/site/SiteMobileCtaBar';

const NAV: Array<{ key: WebsitePageKey; label: string; suffix: string }> = [
  { key: 'home', label: 'Journal', suffix: '' },
  { key: 'machines', label: 'Equipment', suffix: '/machines' },
  { key: 'gallery', label: 'Gallery', suffix: '/gallery' },
  { key: 'about', label: 'Story', suffix: '/about' },
  { key: 'contact', label: 'Visit', suffix: '/contact' },
];

export function MinimalEditorialTemplate({ data, page, basePath }: TemplateProps) {
  const { gymProfile, websiteConfig, plans, trainers, machines, gallery } = data;
  const { theme, hero, about, timings, socialLinks, contact, pages } = websiteConfig;
  const visibleNav = NAV.filter((n) => pages[n.key] !== false);

  return (
    <SiteThemeProvider theme={theme}>
      <header className="border-b" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)' }}>
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href={basePath} className="text-lg tracking-tight" style={{ fontFamily: 'var(--site-font-heading)' }}>
            {gymProfile.name}
          </Link>
          <nav className="hidden md:flex gap-8 text-xs tracking-wide" style={{ color: 'var(--site-muted)' }}>
            {visibleNav.map((n) => (
              <Link key={n.key} href={`${basePath}${n.suffix}`} style={{ color: page === n.key ? 'var(--site-primary)' : undefined }}>
                {n.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <main className="pb-20 md:pb-12">
        {page === 'home' && (
          <div className="mx-auto max-w-5xl px-4 sm:px-6 divide-y" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)' }}>
            <section className="py-16 sm:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-7 space-y-5">
                <p className="text-[11px] uppercase tracking-[0.25em]" style={{ color: 'var(--site-primary)' }}>
                  {gymProfile.city || 'Editorial Fitness'}
                </p>
                <h1 className="text-4xl sm:text-6xl font-normal leading-[1.06]" style={{ fontFamily: 'var(--site-font-heading)' }}>
                  {hero.title}
                </h1>
                <p className="text-sm sm:text-base leading-relaxed max-w-md" style={{ color: 'var(--site-muted)' }}>
                  {hero.subtitle}
                </p>
                <a href={hero.ctaLink || '#enquiry'} className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest border-b pb-1" style={{ borderColor: 'var(--site-primary)', color: 'var(--site-primary)' }}>
                  <span>{hero.ctaText || 'Book a Free Trial'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </a>
              </div>
              <div className="lg:col-span-5">
                {hero.image ? (
                  <img src={hero.image} alt={gymProfile.name} className="w-full h-80 object-cover" style={{ borderRadius: 'var(--site-radius)' }} />
                ) : (
                  <div className="h-80 border flex items-center justify-center text-xs" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)', color: 'var(--site-muted)' }}>
                    {gymProfile.tagline || gymProfile.name}
                  </div>
                )}
              </div>
            </section>

            {plans.length > 0 && (
              <section className="py-16 grid grid-cols-1 lg:grid-cols-12 gap-8">
                <div className="lg:col-span-4">
                  <p className="text-xs uppercase tracking-[0.2em]" style={{ color: 'var(--site-primary)' }}>Memberships</p>
                  <h2 className="mt-2 text-3xl" style={{ fontFamily: 'var(--site-font-heading)' }}>Simple Access</h2>
                </div>
                <div className="lg:col-span-8 space-y-4">
                  {plans.map((p) => (
                    <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 border-b pb-4" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)' }}>
                      <div>
                        <h3 className="text-lg" style={{ fontFamily: 'var(--site-font-heading)' }}>{p.name}</h3>
                        <p className="text-xs" style={{ color: 'var(--site-muted)' }}>{p.durationDays} days · {p.description}</p>
                      </div>
                      <p className="text-xl font-medium tabular-nums">₹{p.price.toLocaleString('en-IN')}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section id="enquiry" className="py-16 grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-4">
                <h2 className="text-3xl" style={{ fontFamily: 'var(--site-font-heading)' }}>Visit Us</h2>
                <p className="mt-2 text-xs" style={{ color: 'var(--site-muted)' }}>Book a quiet walkthrough with our head coach.</p>
              </div>
              <div className="lg:col-span-8">
                <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
              </div>
            </section>
          </div>
        )}

        {page === 'machines' && (
          <div className="mx-auto max-w-5xl px-4 sm:px-6 py-14 space-y-6">
            <h1 className="text-4xl" style={{ fontFamily: 'var(--site-font-heading)' }}>Equipment</h1>
            <SiteMachinesGrid machines={machines} />
          </div>
        )}
        {page === 'gallery' && (
          <div className="mx-auto max-w-5xl px-4 sm:px-6 py-14 space-y-6">
            <h1 className="text-4xl" style={{ fontFamily: 'var(--site-font-heading)' }}>Gallery</h1>
            <SiteGalleryLightbox items={gallery} />
          </div>
        )}
        {page === 'about' && (
          <div className="mx-auto max-w-5xl px-4 sm:px-6 py-14 space-y-10">
            <h1 className="text-4xl" style={{ fontFamily: 'var(--site-font-heading)' }}>Our Story</h1>
            <p className="max-w-2xl text-sm leading-relaxed" style={{ color: 'var(--site-muted)' }}>{about.text}</p>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
              {trainers.map((t) => (
                <div key={t.id} className="border-t pt-3" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
                  <p className="font-medium">{t.name}</p>
                  <p className="text-xs" style={{ color: 'var(--site-primary)' }}>{t.speciality}</p>
                </div>
              ))}
            </div>
            {timings.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {timings.map((t) => (
                  <div key={t.day}>
                    <p className="font-semibold">{t.day}</p>
                    <p style={{ color: 'var(--site-muted)' }}>{t.closed ? 'Closed' : `${t.open} – ${t.close}`}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {page === 'contact' && (
          <div className="mx-auto max-w-5xl px-4 sm:px-6 py-14 grid grid-cols-1 lg:grid-cols-2 gap-10">
            <div className="space-y-3 text-sm" style={{ color: 'var(--site-muted)' }}>
              <h1 className="text-4xl" style={{ fontFamily: 'var(--site-font-heading)', color: 'var(--site-text)' }}>Contact</h1>
              {(contact.address || gymProfile.address) && <p className="flex items-start gap-2"><MapPin className="h-4 w-4 mt-0.5" /><span>{contact.address || gymProfile.address}</span></p>}
              {(contact.phone || gymProfile.phone) && <p className="flex items-center gap-2"><Phone className="h-4 w-4" /><span>{contact.phone || gymProfile.phone}</span></p>}
            </div>
            <div id="enquiry"><SiteEnquiryForm slug={gymProfile.slug} plans={plans} /></div>
          </div>
        )}
      </main>
      <SiteMobileCtaBar phone={contact.phone || gymProfile.phone} whatsapp={socialLinks.whatsapp} basePath={basePath} />
    </SiteThemeProvider>
  );
}
