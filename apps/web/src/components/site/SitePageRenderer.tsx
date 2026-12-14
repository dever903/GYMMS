import React from 'react';
import { PublicSiteResponse, SiteData, WebsitePageKey } from '@/lib/website-types';
import { getTemplateEntry } from '@/templates/registry';
import { SiteComingSoon } from '@/components/site/SiteComingSoon';
import { buildAboutPersonJsonLd, buildHealthClubJsonLd } from '@/components/site/SiteDataFetcher';

export function SitePageRenderer({
  res,
  slug,
  page,
}: {
  res: PublicSiteResponse | null;
  slug: string;
  page: WebsitePageKey;
}) {
  if (!res || res.comingSoon || !res.gymProfile || !res.websiteConfig) {
    return <SiteComingSoon gymName={res?.gymName} />;
  }

  if (res.websiteConfig.pages?.[page] === false) {
    return <SiteComingSoon gymName={res.gymProfile.name} />;
  }

  const data: SiteData = {
    gymProfile: res.gymProfile,
    websiteConfig: res.websiteConfig,
    plans: res.plans || [],
    trainers: res.trainers || [],
    machines: res.machines || [],
    gallery: res.gallery || [],
    testimonials: res.testimonials || [],
  };

  const entry = getTemplateEntry(data.websiteConfig.templateId);
  const TemplateComponent = entry.Component;
  const jsonLd = page === 'home' || page === 'about' ? buildHealthClubJsonLd(data) : null;
  const personJsonLd = page === 'about' ? buildAboutPersonJsonLd(data) : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      {personJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd) }}
        />
      )}
      <TemplateComponent data={data} page={page} basePath={`/site/${slug}`} />
    </>
  );
}
