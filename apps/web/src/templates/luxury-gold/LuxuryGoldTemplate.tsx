import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, MapPin, MessageCircle, Phone, Star } from 'lucide-react';
import { TemplateProps, WebsitePageKey } from '@/lib/website-types';
import { SiteThemeProvider } from '@/components/site/SiteThemeProvider';
import { SiteEnquiryForm } from '@/components/site/SiteEnquiryForm';
import { SiteGalleryLightbox } from '@/components/site/SiteGalleryLightbox';
import { SiteMachinesGrid } from '@/components/site/SiteMachinesGrid';
import { SiteMobileCtaBar } from '@/components/site/SiteMobileCtaBar';

const NAV_PAGES: Array<{ key: WebsitePageKey; label: string; suffix: string }> = [
  { key: 'home', label: 'Club', suffix: '' },
  { key: 'machines', label: 'Apparatus', suffix: '/machines' },
  { key: 'gallery', label: 'Spaces', suffix: '/gallery' },
  { key: 'about', label: 'Philosophy', suffix: '/about' },
  { key: 'contact', label: 'Concierge', suffix: '/contact' },
];

export function LuxuryGoldTemplate({ data, page, basePath }: TemplateProps) {
  const { gymProfile, websiteConfig, plans, trainers, machines, gallery, testimonials } = data;
  const { theme, hero, about, timings, socialLinks, contact, pages, homeSections } = websiteConfig;
  const visibleNav = NAV_PAGES.filter((n) => pages[n.key] !== false);
  const orderedSections = [...homeSections].filter((s) => s.visible !== false).sort((a, b) => a.order - b.order);

  const waDigits = (socialLinks.whatsapp || contact.phone || gymProfile.phone || '').replace(/\D/g, '');
  const waHref = waDigits ? `https://wa.me/${waDigits.length === 10 ? `91${waDigits}` : waDigits}` : '';

  const renderSection = (type: string) => {
    switch (type) {
      case 'hero':
        return (
          <section key="hero" className="mx-auto max-w-6xl px-4 sm:px-6 py-20 sm:py-28">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-7 space-y-6">
                <p className="text-[11px] uppercase tracking-[0.35em]" style={{ color: 'var(--site-primary)' }}>
                  Private Athletic Club · {gymProfile.city || 'India'}
                </p>
                <h1 className="text-4xl sm:text-6xl font-normal leading-[1.05]" style={{ fontFamily: 'var(--site-font-heading)' }}>
                  {hero.title}
                </h1>
                <p className="max-w-lg text-sm sm:text-base leading-relaxed" style={{ color: 'var(--site-muted)' }}>
                  {hero.subtitle}
                </p>
                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <a
                    href={hero.ctaLink || '#enquiry'}
                    className="inline-flex items-center gap-2 px-7 py-3 text-xs uppercase tracking-[0.2em] font-semibold"
                    style={{
                      borderRadius: 'var(--site-radius)',
                      backgroundColor: 'var(--site-primary)',
                      color: '#0A1020',
                    }}
                  >
                    <span>{hero.ctaText || 'Request Private Tour'}</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </a>
                  {waHref && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] border-b pb-1"
                      style={{ borderColor: 'var(--site-accent)', color: 'var(--site-accent)' }}
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>Concierge</span>
                    </a>
                  )}
                </div>
              </div>
              <div className="lg:col-span-5">
                <div className="overflow-hidden border p-2" style={{ borderColor: 'color-mix(in srgb, var(--site-primary) 35%, transparent)', borderRadius: 'var(--site-radius)' }}>
                  {hero.image ? (
                    <img src={hero.image} alt={gymProfile.name} className="h-80 sm:h-96 w-full object-cover" style={{ borderRadius: 'var(--site-radius)' }} />
                  ) : (
                    <div className="flex h-80 sm:h-96 items-center justify-center text-xs uppercase tracking-[0.25em]" style={{ color: 'var(--site-muted)' }}>
                      {gymProfile.name}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        );

      case 'highlights':
        return about.values.length > 0 ? (
          <section key="highlights" className="border-y py-14" style={{ borderColor: 'color-mix(in srgb, var(--site-primary) 22%, transparent)' }}>
            <div className="mx-auto max-w-6xl px-4 sm:px-6 grid grid-cols-1 gap-8 md:grid-cols-3">
              {about.values.map((v) => (
                <div key={v.id} className="space-y-2">
                  <p className="text-xs uppercase tracking-[0.25em]" style={{ color: 'var(--site-primary)' }}>{v.title}</p>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--site-muted)' }}>{v.text}</p>
                </div>
              ))}
            </div>
          </section>
        ) : null;

      case 'machines':
        return machines.length > 0 ? (
          <section key="machines" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 space-y-8">
            <div className="flex items-end justify-between border-b pb-4" style={{ borderColor: 'color-mix(in srgb, var(--site-primary) 22%, transparent)' }}>
              <h2 className="text-3xl font-normal" style={{ fontFamily: 'var(--site-font-heading)' }}>Selected Apparatus</h2>
              <Link href={`${basePath}/machines`} className="text-xs uppercase tracking-[0.2em]" style={{ color: 'var(--site-primary)' }}>
                Explore All
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
              {machines.slice(0, 3).map((m) => (
                <div key={m.id} className="border p-4 space-y-3" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)', borderRadius: 'var(--site-radius)' }}>
                  {m.image && <img src={m.image} alt={m.name} loading="lazy" className="h-44 w-full object-cover" />}
                  <p className="text-[11px] uppercase tracking-[0.2em]" style={{ color: 'var(--site-primary)' }}>{m.category}</p>
                  <h3 className="text-lg" style={{ fontFamily: 'var(--site-font-heading)' }}>{m.name}</h3>
                </div>
              ))}
            </div>
          </section>
        ) : null;

      case 'plans':
        return plans.length > 0 ? (
          <section key="plans" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 space-y-8">
            <div className="text-center space-y-2">
              <p className="text-[11px] uppercase tracking-[0.35em]" style={{ color: 'var(--site-primary)' }}>Membership Tiers</p>
              <h2 className="text-3xl sm:text-4xl font-normal" style={{ fontFamily: 'var(--site-font-heading)' }}>Curated Access</h2>
            </div>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {plans.map((p) => (
                <div
                  key={p.id}
                  className="border p-8 flex flex-col justify-between"
                  style={{
                    borderRadius: 'var(--site-radius)',
                    borderColor: p.featured ? 'var(--site-primary)' : 'color-mix(in srgb, var(--site-text) 12%, transparent)',
                  }}
                >
                  <div className="space-y-3">
                    <p className="text-xs uppercase tracking-[0.25em]" style={{ color: 'var(--site-primary)' }}>{p.planType}</p>
                    <h3 className="text-2xl" style={{ fontFamily: 'var(--site-font-heading)' }}>{p.name}</h3>
                    <p className="text-3xl font-light tabular-nums">₹{p.price.toLocaleString('en-IN')}</p>
                    <p className="text-xs" style={{ color: 'var(--site-muted)' }}>{p.durationDays} days access</p>
                    {p.description && <p className="text-xs leading-relaxed pt-2" style={{ color: 'var(--site-muted)' }}>{p.description}</p>}
                  </div>
                  <a
                    href="#enquiry"
                    className="mt-8 block border py-2.5 text-center text-xs uppercase tracking-[0.2em]"
                    style={{ borderColor: 'var(--site-primary)', color: 'var(--site-primary)', borderRadius: 'var(--site-radius)' }}
                  >
                    Inquire
                  </a>
                </div>
              ))}
            </div>
          </section>
        ) : null;

      case 'trainers':
        return trainers.length > 0 ? (
          <section key="trainers" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 space-y-8">
            <h2 className="text-3xl font-normal" style={{ fontFamily: 'var(--site-font-heading)' }}>Master Coaches</h2>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {trainers.map((t) => (
                <div key={t.id} className="space-y-2">
                  {t.photo ? (
                    <img src={t.photo} alt={t.name} loading="lazy" className="h-60 w-full object-cover" style={{ borderRadius: 'var(--site-radius)' }} />
                  ) : (
                    <div className="flex h-60 items-center justify-center border text-lg" style={{ borderColor: 'color-mix(in srgb, var(--site-primary) 25%, transparent)' }}>
                      {t.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <h3 className="text-base font-medium">{t.name}</h3>
                  <p className="text-xs uppercase tracking-wider" style={{ color: 'var(--site-primary)' }}>{t.speciality}</p>
                </div>
              ))}
            </div>
          </section>
        ) : null;

      case 'testimonials':
        return testimonials.length > 0 ? (
          <section key="testimonials" className="mx-auto max-w-6xl px-4 sm:px-6 py-14 space-y-6">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {testimonials.map((tm) => (
                <div key={tm.id} className="border-l pl-5 space-y-2" style={{ borderColor: 'var(--site-primary)' }}>
                  <div className="flex gap-1" style={{ color: 'var(--site-primary)' }}>
                    {Array.from({ length: tm.rating || 5 }).map((_, i) => (
                      <Star key={i} className="h-3 w-3 fill-current" />
                    ))}
                  </div>
                  <p className="text-sm italic" style={{ color: 'var(--site-muted)' }}>“{tm.text}”</p>
                  <p className="text-xs uppercase tracking-wider">{tm.name}</p>
                </div>
              ))}
            </div>
          </section>
        ) : null;

      case 'enquiry':
        return (
          <section key="enquiry" id="enquiry" className="mx-auto max-w-3xl px-4 sm:px-6 py-16">
            <div className="border p-8 sm:p-12 space-y-6" style={{ borderColor: 'color-mix(in srgb, var(--site-primary) 30%, transparent)', borderRadius: 'var(--site-radius)' }}>
              <div className="text-center space-y-1">
                <p className="text-[11px] uppercase tracking-[0.3em]" style={{ color: 'var(--site-primary)' }}>Private Consultation</p>
                <h2 className="text-3xl font-normal" style={{ fontFamily: 'var(--site-font-heading)' }}>Schedule a Club Visit</h2>
              </div>
              <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
            </div>
          </section>
        );

      default:
        return null;
    }
  };

  return (
    <SiteThemeProvider theme={theme}>
      <header className="sticky top-0 z-30 border-b backdrop-blur-md" style={{ backgroundColor: 'color-mix(in srgb, var(--site-bg) 90%, transparent)', borderColor: 'color-mix(in srgb, var(--site-primary) 20%, transparent)' }}>
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href={basePath} className="text-base tracking-[0.25em] uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>
            {gymProfile.name}
          </Link>
          <nav className="hidden md:flex items-center gap-7 text-[11px] uppercase tracking-[0.22em]">
            {visibleNav.map((n) => (
              <Link key={n.key} href={`${basePath}${n.suffix}`} style={{ color: page === n.key ? 'var(--site-primary)' : 'var(--site-muted)' }}>
                {n.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <main className="pb-20 md:pb-8">
        {page === 'home' && orderedSections.map((s) => renderSection(s.type))}
        {page === 'machines' && (
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-14 space-y-6">
            <h1 className="text-4xl font-normal" style={{ fontFamily: 'var(--site-font-heading)' }}>Club Apparatus</h1>
            <SiteMachinesGrid machines={machines} />
          </div>
        )}
        {page === 'gallery' && (
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-14 space-y-6">
            <h1 className="text-4xl font-normal" style={{ fontFamily: 'var(--site-font-heading)' }}>Spaces &amp; Atmosphere</h1>
            <SiteGalleryLightbox items={gallery} />
          </div>
        )}
        {page === 'about' && (
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-14 space-y-12">
            <div className="max-w-2xl space-y-4">
              <h1 className="text-4xl font-normal" style={{ fontFamily: 'var(--site-font-heading)' }}>Our Philosophy</h1>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--site-muted)' }}>{about.text}</p>
            </div>
            {renderSection('trainers')}
            {timings.length > 0 && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 max-w-xl text-xs">
                {timings.map((t) => (
                  <div key={t.day} className="flex justify-between border-b py-2" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)' }}>
                    <span>{t.day}</span>
                    <span style={{ color: 'var(--site-muted)' }}>{t.closed ? 'Closed' : `${t.open} – ${t.close}`}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {page === 'contact' && (
          <div className="mx-auto max-w-5xl px-4 sm:px-6 py-14 grid grid-cols-1 gap-10 lg:grid-cols-2">
            <div className="space-y-4">
              <h1 className="text-4xl font-normal" style={{ fontFamily: 'var(--site-font-heading)' }}>Concierge</h1>
              {(contact.address || gymProfile.address) && (
                <p className="flex items-start gap-2 text-sm" style={{ color: 'var(--site-muted)' }}>
                  <MapPin className="h-4 w-4 mt-0.5" style={{ color: 'var(--site-primary)' }} />
                  <span>{contact.address || gymProfile.address}</span>
                </p>
              )}
              {(contact.phone || gymProfile.phone) && (
                <p className="flex items-center gap-2 text-sm" style={{ color: 'var(--site-muted)' }}>
                  <Phone className="h-4 w-4" style={{ color: 'var(--site-primary)' }} />
                  <a href={`tel:${contact.phone || gymProfile.phone}`}>{contact.phone || gymProfile.phone}</a>
                </p>
              )}
            </div>
            <div id="enquiry">
              <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
            </div>
          </div>
        )}
      </main>

      <footer className="border-t py-8 text-[11px] uppercase tracking-[0.2em]" style={{ borderColor: 'color-mix(in srgb, var(--site-primary) 18%, transparent)', color: 'var(--site-muted)' }}>
        <div className="mx-auto flex max-w-6xl justify-between px-4 sm:px-6">
          <span>{gymProfile.name}</span>
          <span>© {new Date().getFullYear()}</span>
        </div>
      </footer>

      <SiteMobileCtaBar phone={contact.phone || gymProfile.phone} whatsapp={socialLinks.whatsapp} basePath={basePath} />
    </SiteThemeProvider>
  );
}
