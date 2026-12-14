import React from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Dumbbell, MapPin, MessageCircle, Phone, Star } from 'lucide-react';
import { TemplateProps, WebsitePageKey } from '@/lib/website-types';
import { SiteThemeProvider } from '@/components/site/SiteThemeProvider';
import { SiteEnquiryForm } from '@/components/site/SiteEnquiryForm';
import { SiteGalleryLightbox } from '@/components/site/SiteGalleryLightbox';
import { SiteMachinesGrid } from '@/components/site/SiteMachinesGrid';
import { SiteMobileCtaBar } from '@/components/site/SiteMobileCtaBar';

const NAV_PAGES: Array<{ key: WebsitePageKey; label: string; suffix: string }> = [
  { key: 'home', label: 'Home', suffix: '' },
  { key: 'machines', label: 'Machines', suffix: '/machines' },
  { key: 'gallery', label: 'Gallery', suffix: '/gallery' },
  { key: 'about', label: 'About', suffix: '/about' },
  { key: 'contact', label: 'Contact', suffix: '/contact' },
];

export function DarkAthleticTemplate({ data, page, basePath }: TemplateProps) {
  const { gymProfile, websiteConfig, plans, trainers, machines, gallery, testimonials } = data;
  const { theme, hero, about, timings, socialLinks, contact, pages, homeSections } = websiteConfig;

  const waDigits = (socialLinks.whatsapp || contact.phone || gymProfile.phone || '').replace(/\D/g, '');
  const waHref = waDigits ? `https://wa.me/${waDigits.length === 10 ? `91${waDigits}` : waDigits}` : '';

  const visibleNav = NAV_PAGES.filter((n) => pages[n.key] !== false);
  const orderedSections = [...homeSections].filter((s) => s.visible !== false).sort((a, b) => a.order - b.order);

  const renderSection = (type: string) => {
    switch (type) {
      case 'hero':
        return (
          <section
            key="hero"
            className="relative overflow-hidden border-b py-20 sm:py-28"
            style={{ borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)' }}
          >
            {hero.image && (
              <img
                src={hero.image}
                alt={gymProfile.name}
                className="absolute inset-0 h-full w-full object-cover opacity-30"
              />
            )}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(110deg, var(--site-bg) 35%, color-mix(in srgb, var(--site-bg) 65%, transparent) 100%)',
              }}
            />
            <div className="relative mx-auto max-w-6xl px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
              <div className="lg:col-span-8 space-y-5">
                <p
                  className="inline-block px-3 py-1 text-xs font-bold uppercase tracking-[0.2em]"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--site-primary) 18%, transparent)',
                    color: 'var(--site-primary)',
                    borderRadius: 'var(--site-radius)',
                  }}
                >
                  {gymProfile.tagline || 'Strength & Conditioning'}
                </p>
                <h1
                  className="text-4xl sm:text-6xl lg:text-7xl font-bold uppercase leading-[0.95] tracking-tight"
                  style={{ fontFamily: 'var(--site-font-heading)' }}
                >
                  {hero.title}
                </h1>
                <p className="max-w-xl text-base sm:text-lg leading-relaxed" style={{ color: 'var(--site-muted)' }}>
                  {hero.subtitle}
                </p>
                <div className="flex flex-wrap gap-3 pt-2">
                  <a
                    href={hero.ctaLink || '#enquiry'}
                    className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-bold uppercase tracking-wider"
                    style={{
                      borderRadius: 'var(--site-radius)',
                      backgroundColor: 'var(--site-primary)',
                      color: '#0A1020',
                    }}
                  >
                    <span>{hero.ctaText || 'Book a Free Trial'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </a>
                  {waHref && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-3.5 text-sm font-semibold border"
                      style={{
                        borderRadius: 'var(--site-radius)',
                        borderColor: 'color-mix(in srgb, var(--site-accent) 50%, transparent)',
                        color: 'var(--site-accent)',
                      }}
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>WhatsApp Desk</span>
                    </a>
                  )}
                </div>
              </div>
              {about.stats.length > 0 && (
                <div className="lg:col-span-4 grid grid-cols-3 lg:grid-cols-1 gap-4 border-t lg:border-t-0 lg:border-l pt-6 lg:pt-0 lg:pl-8" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
                  {about.stats.slice(0, 3).map((st) => (
                    <div key={st.id}>
                      <p className="text-3xl sm:text-4xl font-bold tabular-nums" style={{ fontFamily: 'var(--site-font-heading)', color: 'var(--site-accent)' }}>
                        {st.value}
                      </p>
                      <p className="text-xs uppercase tracking-wider" style={{ color: 'var(--site-muted)' }}>
                        {st.label}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        );

      case 'highlights':
        return about.values.length > 0 ? (
          <section key="highlights" className="mx-auto max-w-6xl px-4 sm:px-6 py-16">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {about.values.map((v, i) => (
                <div
                  key={v.id}
                  className="p-6 border"
                  style={{
                    borderRadius: 'var(--site-radius)',
                    borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)',
                    backgroundColor: 'color-mix(in srgb, var(--site-text) 3%, transparent)',
                  }}
                >
                  <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--site-primary)' }}>
                    0{i + 1}
                  </span>
                  <h3 className="mt-2 text-lg font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>
                    {v.title}
                  </h3>
                  <p className="mt-1.5 text-sm" style={{ color: 'var(--site-muted)' }}>
                    {v.text}
                  </p>
                </div>
              ))}
            </div>
          </section>
        ) : null;

      case 'machines':
        return machines.length > 0 ? (
          <section key="machines" className="mx-auto max-w-6xl px-4 sm:px-6 py-14 space-y-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: 'var(--site-primary)' }}>
                  Calibrated Floor
                </p>
                <h2 className="text-3xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>
                  Machines &amp; Zones
                </h2>
              </div>
              <Link href={`${basePath}/machines`} className="text-xs font-semibold underline" style={{ color: 'var(--site-accent)' }}>
                View all ({machines.length})
              </Link>
            </div>
            <div className="flex gap-4 overflow-x-auto pb-3 snap-x">
              {machines.slice(0, 8).map((m) => (
                <div
                  key={m.id}
                  className="w-64 shrink-0 snap-start overflow-hidden border"
                  style={{
                    borderRadius: 'var(--site-radius)',
                    borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)',
                    backgroundColor: 'color-mix(in srgb, var(--site-text) 3%, transparent)',
                  }}
                >
                  {m.image ? (
                    <img src={m.image} alt={m.name} loading="lazy" className="h-36 w-full object-cover" />
                  ) : (
                    <div className="flex h-36 items-center justify-center" style={{ backgroundColor: 'color-mix(in srgb, var(--site-primary) 10%, transparent)' }}>
                      <Dumbbell className="h-8 w-8 opacity-40" style={{ color: 'var(--site-primary)' }} />
                    </div>
                  )}
                  <div className="p-3.5">
                    <p className="text-[11px] uppercase" style={{ color: 'var(--site-accent)' }}>{m.muscleGroup}</p>
                    <p className="text-sm font-semibold">{m.name}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null;

      case 'plans':
        return plans.length > 0 ? (
          <section key="plans" className="mx-auto max-w-6xl px-4 sm:px-6 py-14 space-y-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: 'var(--site-primary)' }}>
                Memberships
              </p>
              <h2 className="text-3xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>
                Choose Your Plan
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {plans.map((p) => (
                <div
                  key={p.id}
                  className="p-6 border flex flex-col justify-between"
                  style={{
                    borderRadius: 'var(--site-radius)',
                    borderColor: p.featured ? 'var(--site-primary)' : 'color-mix(in srgb, var(--site-text) 12%, transparent)',
                    backgroundColor: p.featured
                      ? 'color-mix(in srgb, var(--site-primary) 8%, transparent)'
                      : 'color-mix(in srgb, var(--site-text) 3%, transparent)',
                  }}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>
                        {p.name}
                      </h3>
                      {p.featured && (
                        <span className="px-2 py-0.5 text-[10px] font-bold uppercase" style={{ backgroundColor: 'var(--site-accent)', color: '#0A1020', borderRadius: 'var(--site-radius)' }}>
                          Popular
                        </span>
                      )}
                    </div>
                    <p className="mt-3 text-3xl font-bold tabular-nums">
                      ₹{p.price.toLocaleString('en-IN')}
                      <span className="text-xs font-normal ml-1" style={{ color: 'var(--site-muted)' }}>
                        / {p.durationDays} days
                      </span>
                    </p>
                    {p.description && (
                      <p className="mt-3 text-xs leading-relaxed" style={{ color: 'var(--site-muted)' }}>
                        {p.description}
                      </p>
                    )}
                  </div>
                  <a
                    href="#enquiry"
                    className="mt-6 inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold uppercase"
                    style={{
                      borderRadius: 'var(--site-radius)',
                      backgroundColor: p.featured ? 'var(--site-primary)' : 'transparent',
                      border: p.featured ? 'none' : '1px solid color-mix(in srgb, var(--site-text) 20%, transparent)',
                      color: p.featured ? '#0A1020' : 'var(--site-text)',
                    }}
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Join Today</span>
                  </a>
                </div>
              ))}
            </div>
          </section>
        ) : null;

      case 'trainers':
        return trainers.length > 0 ? (
          <section key="trainers" className="mx-auto max-w-6xl px-4 sm:px-6 py-14 space-y-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: 'var(--site-primary)' }}>
                Coaching Staff
              </p>
              <h2 className="text-3xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>
                Meet Your Trainers
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {trainers.map((t) => (
                <div
                  key={t.id}
                  className="overflow-hidden border"
                  style={{
                    borderRadius: 'var(--site-radius)',
                    borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)',
                  }}
                >
                  {t.photo ? (
                    <img src={t.photo} alt={t.name} loading="lazy" className="h-52 w-full object-cover" />
                  ) : (
                    <div className="flex h-52 items-center justify-center text-2xl font-bold" style={{ backgroundColor: 'color-mix(in srgb, var(--site-primary) 12%, transparent)' }}>
                      {t.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="p-4">
                    <h3 className="text-base font-bold">{t.name}</h3>
                    <p className="text-xs" style={{ color: 'var(--site-accent)' }}>{t.speciality}</p>
                    <p className="mt-1 text-[11px]" style={{ color: 'var(--site-muted)' }}>{t.experienceYears}+ yrs experience</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null;

      case 'testimonials':
        return testimonials.length > 0 ? (
          <section key="testimonials" className="mx-auto max-w-6xl px-4 sm:px-6 py-14 space-y-6">
            <h2 className="text-3xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>
              Member Results
            </h2>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {testimonials.map((tm) => (
                <div
                  key={tm.id}
                  className="p-5 border space-y-3"
                  style={{
                    borderRadius: 'var(--site-radius)',
                    borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)',
                  }}
                >
                  <div className="flex gap-1" style={{ color: 'var(--site-accent)' }}>
                    {Array.from({ length: tm.rating || 5 }).map((_, i) => (
                      <Star key={i} className="h-3.5 w-3.5 fill-current" />
                    ))}
                  </div>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--site-muted)' }}>“{tm.text}”</p>
                  <p className="text-xs font-semibold">{tm.name}</p>
                </div>
              ))}
            </div>
          </section>
        ) : null;

      case 'enquiry':
      case 'cta':
        if (type === 'cta') return null;
        return (
          <section key="enquiry" id="enquiry" className="mx-auto max-w-4xl px-4 sm:px-6 py-16">
            <div
              className="p-6 sm:p-10 border"
              style={{
                borderRadius: 'var(--site-radius)',
                borderColor: 'color-mix(in srgb, var(--site-primary) 35%, transparent)',
                backgroundColor: 'color-mix(in srgb, var(--site-text) 4%, transparent)',
              }}
            >
              <h2 className="text-3xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>
                Book a Free Trial Session
              </h2>
              <p className="mt-1 mb-6 text-sm" style={{ color: 'var(--site-muted)' }}>
                Leave your number and our floor coach will call you with slot availability.
              </p>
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
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--site-bg) 88%, transparent)',
          borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)',
        }}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href={basePath} className="flex items-center gap-2.5 font-bold tracking-wider uppercase">
            {gymProfile.logo ? (
              <img src={gymProfile.logo} alt={gymProfile.name} className="h-8 w-8 rounded object-cover" />
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded" style={{ backgroundColor: 'var(--site-primary)', color: '#0A1020' }}>
                <Dumbbell className="h-4 w-4" />
              </span>
            )}
            <span style={{ fontFamily: 'var(--site-font-heading)' }}>{gymProfile.name}</span>
          </Link>
          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold uppercase tracking-wider">
            {visibleNav.map((n) => (
              <Link
                key={n.key}
                href={`${basePath}${n.suffix}`}
                style={{ color: page === n.key ? 'var(--site-primary)' : 'var(--site-muted)' }}
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <a
            href={`${basePath}/contact#enquiry`}
            className="hidden sm:inline-flex px-4 py-2 text-xs font-bold uppercase"
            style={{
              borderRadius: 'var(--site-radius)',
              backgroundColor: 'var(--site-primary)',
              color: '#0A1020',
            }}
          >
            Join Today
          </a>
        </div>
      </header>

      <main className="pb-20 md:pb-8">
        {page === 'home' && orderedSections.map((s) => renderSection(s.type))}

        {page === 'machines' && (
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 space-y-6">
            <h1 className="text-4xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>
              Floor Equipment &amp; Machines
            </h1>
            <SiteMachinesGrid machines={machines} />
          </div>
        )}

        {page === 'gallery' && (
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 space-y-6">
            <h1 className="text-4xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>
              Training Floor Gallery
            </h1>
            <SiteGalleryLightbox items={gallery} />
          </div>
        )}

        {page === 'about' && (
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 space-y-12">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 items-center">
              <div className="space-y-4">
                <h1 className="text-4xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>
                  About {gymProfile.name}
                </h1>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--site-muted)' }}>
                  {about.text}
                </p>
              </div>
              {about.image && (
                <img src={about.image} alt={gymProfile.name} className="w-full h-72 object-cover" style={{ borderRadius: 'var(--site-radius)' }} />
              )}
            </div>
            {renderSection('trainers')}
            {timings.length > 0 && (
              <div className="border p-6" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
                <h2 className="text-2xl font-bold uppercase mb-4" style={{ fontFamily: 'var(--site-font-heading)' }}>
                  Opening Hours
                </h2>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                  {timings.map((t) => (
                    <div key={t.day} className="flex justify-between border-b py-1.5" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 8%, transparent)' }}>
                      <span className="font-semibold">{t.day}</span>
                      <span style={{ color: 'var(--site-muted)' }}>{t.closed ? 'Closed' : `${t.open} – ${t.close}`}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {page === 'contact' && (
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 grid grid-cols-1 gap-8 lg:grid-cols-2">
            <div className="space-y-6">
              <h1 className="text-4xl font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>
                Visit {gymProfile.name}
              </h1>
              <div className="space-y-3 text-sm" style={{ color: 'var(--site-muted)' }}>
                {(contact.address || gymProfile.address) && (
                  <p className="flex items-start gap-2">
                    <MapPin className="h-4 w-4 shrink-0 mt-0.5" style={{ color: 'var(--site-primary)' }} />
                    <span>{contact.address || gymProfile.address}</span>
                  </p>
                )}
                {(contact.phone || gymProfile.phone) && (
                  <p className="flex items-center gap-2">
                    <Phone className="h-4 w-4 shrink-0" style={{ color: 'var(--site-primary)' }} />
                    <a href={`tel:${contact.phone || gymProfile.phone}`}>{contact.phone || gymProfile.phone}</a>
                  </p>
                )}
              </div>
              {contact.mapEmbedUrl && (
                <iframe
                  src={contact.mapEmbedUrl}
                  title="Gym Location Map"
                  className="h-64 w-full border"
                  style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}
                  loading="lazy"
                />
              )}
            </div>
            <div id="enquiry" className="p-6 border" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
              <h2 className="text-2xl font-bold uppercase mb-4" style={{ fontFamily: 'var(--site-font-heading)' }}>
                Send an Enquiry
              </h2>
              <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
            </div>
          </div>
        )}
      </main>

      <footer className="border-t py-8 text-xs" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)', color: 'var(--site-muted)' }}>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <span>© {new Date().getFullYear()} {gymProfile.name}</span>
          <div className="flex gap-4">
            {visibleNav.map((n) => (
              <Link key={n.key} href={`${basePath}${n.suffix}`}>{n.label}</Link>
            ))}
          </div>
        </div>
      </footer>

      <SiteMobileCtaBar
        phone={contact.phone || gymProfile.phone}
        whatsapp={socialLinks.whatsapp}
        basePath={basePath}
      />
    </SiteThemeProvider>
  );
}
