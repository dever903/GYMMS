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

export function BrushSportTemplate({ data, page, basePath }: TemplateProps) {
  const { gymProfile, websiteConfig, plans, trainers, machines, gallery } = data;
  const { theme, hero, about, timings, socialLinks, contact, pages } = websiteConfig;
  const visibleNav = NAV.filter((n) => pages[n.key] !== false);
  const phone = contact.phone || gymProfile.phone;

  return (
    <SiteThemeProvider theme={theme}>
      <header className="border-b" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)' }}>
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href={basePath} className="flex items-center gap-2.5">
            {gymProfile.logo && <img src={gymProfile.logo} alt={gymProfile.name} className="h-9 w-9 rounded object-cover" />}
            <span className="text-xl font-black uppercase tracking-tight" style={{ fontFamily: 'var(--site-font-heading)' }}>
              {gymProfile.name}
            </span>
          </Link>
          <nav className="hidden md:flex items-center gap-6 text-xs font-bold uppercase tracking-wider">
            {visibleNav.map((n) => (
              <Link
                key={n.key}
                href={`${basePath}${n.suffix}`}
                className={page === n.key ? 'px-3 py-1 rounded-full text-[#0A1020]' : ''}
                style={{
                  backgroundColor: page === n.key ? 'var(--site-primary)' : 'transparent',
                  color: page === n.key ? '#0A1020' : 'var(--site-text)',
                }}
              >
                {n.label}
              </Link>
            ))}
          </nav>
          {phone && (
            <a href={`tel:${phone}`} className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--site-primary)' }}>
              <Phone className="h-3.5 w-3.5" />
              <span>{phone}</span>
            </a>
          )}
        </div>
      </header>

      <main className="pb-24 md:pb-12">
        {page === 'home' && (
          <>
            <section className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-16">
              {/* Tilted Photo Frame */}
              <div className="lg:col-span-5">
                <div
                  className="-rotate-2 overflow-hidden border-2 p-2 shadow-2xl"
                  style={{
                    borderRadius: 'var(--site-radius)',
                    borderColor: 'var(--site-primary)',
                    backgroundColor: 'color-mix(in srgb, var(--site-text) 5%, transparent)',
                  }}
                >
                  {hero.image ? (
                    <img src={hero.image} alt={gymProfile.name} className="h-72 w-full object-cover sm:h-96" style={{ borderRadius: 'var(--site-radius)' }} />
                  ) : (
                    <div className="flex h-72 items-center justify-center sm:h-96" style={{ backgroundColor: 'color-mix(in srgb, var(--site-primary) 15%, var(--site-bg))' }}>
                      <span className="text-3xl font-black uppercase opacity-35" style={{ fontFamily: 'var(--site-font-heading)' }}>{gymProfile.name}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Bold Sport Copy */}
              <div className="space-y-5 lg:col-span-7">
                <p className="text-sm font-bold italic" style={{ color: 'var(--site-primary)' }}>
                  {gymProfile.tagline || 'Become Stronger Every Day'}
                </p>
                <h1 className="text-4xl font-black uppercase leading-[0.95] sm:text-6xl" style={{ fontFamily: 'var(--site-font-heading)' }}>
                  {hero.title}
                </h1>
                <p className="max-w-xl text-sm sm:text-base" style={{ color: 'var(--site-muted)' }}>
                  {hero.subtitle}
                </p>
                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <a
                    href={`${basePath}/contact#enquiry`}
                    className="px-6 py-3 text-xs font-black uppercase tracking-wider text-[#0A1020]"
                    style={{ borderRadius: 'var(--site-radius)', backgroundColor: 'var(--site-primary)' }}
                  >
                    {hero.ctaText || 'Join Membership'}
                  </a>
                  <Link
                    href={`${basePath}/machines`}
                    className="border px-6 py-3 text-xs font-bold uppercase tracking-wider"
                    style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 24%, transparent)' }}
                  >
                    Explore Machines
                  </Link>
                </div>
              </div>
            </section>

            {machines.length > 0 && (
              <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
                <h2 className="mb-6 text-2xl font-black uppercase sm:text-3xl" style={{ fontFamily: 'var(--site-font-heading)' }}>
                  Machines &amp; Equipment
                </h2>
                <SiteMachinesGrid machines={machines.slice(0, 6)} />
              </section>
            )}

            {plans.length > 0 && (
              <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
                <h2 className="mb-6 text-2xl font-black uppercase sm:text-3xl" style={{ fontFamily: 'var(--site-font-heading)' }}>Plans</h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {plans.map((p) => (
                    <div key={p.id} className="border p-6" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 14%, transparent)' }}>
                      <h3 className="text-lg font-bold uppercase">{p.name}</h3>
                      <p className="mt-2 text-2xl font-black tabular-nums" style={{ color: 'var(--site-primary)' }}>₹{p.price.toLocaleString('en-IN')}</p>
                      <p className="text-xs mt-1" style={{ color: 'var(--site-muted)' }}>{p.durationDays} days</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section id="enquiry" className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
              <div className="border p-6 sm:p-8" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-primary) 30%, transparent)' }}>
                <h2 className="mb-4 text-2xl font-black uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>Join Our Gym</h2>
                <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
              </div>
            </section>
          </>
        )}

        {page === 'machines' && (
          <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 space-y-6">
            <h1 className="text-3xl font-black uppercase sm:text-5xl" style={{ fontFamily: 'var(--site-font-heading)' }}>Machines</h1>
            <SiteMachinesGrid machines={machines} />
          </section>
        )}

        {page === 'gallery' && (
          <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 space-y-6">
            <h1 className="text-3xl font-black uppercase sm:text-5xl" style={{ fontFamily: 'var(--site-font-heading)' }}>Gallery</h1>
            <SiteGalleryLightbox items={gallery} />
          </section>
        )}

        {page === 'about' && (
          <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 space-y-8">
            <h1 className="text-3xl font-black uppercase sm:text-5xl" style={{ fontFamily: 'var(--site-font-heading)' }}>About {gymProfile.name}</h1>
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
              <h1 className="text-3xl font-black uppercase sm:text-5xl" style={{ fontFamily: 'var(--site-font-heading)' }}>Contact</h1>
              <p className="text-sm" style={{ color: 'var(--site-muted)' }}>{contact.address || gymProfile.address}</p>
              <div className="space-y-1.5 text-xs">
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
