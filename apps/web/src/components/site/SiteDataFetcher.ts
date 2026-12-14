import type { Metadata } from 'next';
import { PublicSiteResponse, SiteData } from '@/lib/website-types';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://127.0.0.1:4000/api';

export async function fetchPublicSite(slug: string): Promise<PublicSiteResponse | null> {
  try {
    const res = await fetch(`${API_BASE}/public/gym/${encodeURIComponent(slug)}`, {
      next: { revalidate: 30 },
    });
    const json = await res.json().catch(() => null);
    return (json?.data ?? null) as PublicSiteResponse | null;
  } catch {
    return null;
  }
}

export function buildSiteMetadata(res: PublicSiteResponse | null, slug: string, pageTitle?: string): Metadata {
  if (!res || res.comingSoon || !res.gymProfile || !res.websiteConfig) {
    return {
      title: `${res?.gymName || 'Fitness Club'} — Coming Soon`,
      description: 'Website coming soon.',
    };
  }
  const baseTitle = res.websiteConfig.seo.title || res.gymProfile.name;
  const title = pageTitle ? `${pageTitle} · ${res.gymProfile.name}` : baseTitle;
  const description = res.websiteConfig.seo.description || res.gymProfile.tagline;
  const ogImage = res.websiteConfig.seo.ogImage || res.websiteConfig.hero.image || res.gymProfile.logo || undefined;

  return {
    title,
    description,
    alternates: { canonical: pageTitle ? `/site/${slug}/${pageTitle.toLowerCase()}` : `/site/${slug}` },
    openGraph: {
      title,
      description,
      images: ogImage ? [{ url: ogImage }] : undefined,
    },
  };
}

export function buildAboutPersonJsonLd(data: SiteData) {
  const owner = data.websiteConfig.about?.owner;
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: owner?.name || `${data.gymProfile.name} Founder`,
    jobTitle: owner?.title || 'Founder & Head Coach',
    description: owner?.bio || data.websiteConfig.about.text,
    image: owner?.photo || undefined,
    worksFor: {
      '@type': 'HealthClub',
      name: data.gymProfile.name,
      telephone: data.gymProfile.phone || undefined,
      address: data.gymProfile.address || undefined,
    },
  };
}

export function buildHealthClubJsonLd(data: SiteData) {
  return {
    '@context': 'https://schema.org',
    '@type': 'HealthClub',
    name: data.gymProfile.name,
    description: data.websiteConfig.seo.description || data.websiteConfig.about.text,
    telephone: data.gymProfile.phone || undefined,
    email: data.gymProfile.email || undefined,
    address: data.gymProfile.address
      ? {
          '@type': 'PostalAddress',
          streetAddress: data.gymProfile.address,
          addressLocality: data.gymProfile.city || undefined,
          addressCountry: 'IN',
        }
      : undefined,
  };
}
