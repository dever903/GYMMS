import React from 'react';
import type { Metadata } from 'next';
import { buildSiteMetadata, fetchPublicSite } from '@/components/site/SiteDataFetcher';
import { SitePageRenderer } from '@/components/site/SitePageRenderer';

export const revalidate = 30;

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const res = await fetchPublicSite(params.slug);
  return buildSiteMetadata(res, params.slug, 'Machines & Equipment');
}

export default async function GymSiteMachinesPage({ params }: { params: { slug: string } }) {
  const res = await fetchPublicSite(params.slug);
  return <SitePageRenderer res={res} slug={params.slug} page="machines" />;
}
