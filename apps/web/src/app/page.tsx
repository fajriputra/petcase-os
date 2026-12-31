import type { Metadata } from 'next';
import { HomePageContent } from '@/components/home/home-page-content';
import { JsonLd } from '@/components/seo/json-ld';
import { fetchPublicSiteConfigServer } from '@/lib/public-server-api';
import {
  buildFaqJsonLd,
  buildOrganizationJsonLd,
  buildSoftwareApplicationJsonLd,
  buildWebsiteJsonLd,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TAGLINE,
} from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const siteConfig = await fetchPublicSiteConfigServer();
  const profile = siteConfig?.site_profile;
  const brandName = profile?.brand_name?.trim() || SITE_NAME;
  const tagline = profile?.tagline?.trim() || SITE_TAGLINE;
  const description = profile?.description?.trim() || SITE_DESCRIPTION;

  return {
    title: `${brandName} — ${tagline}`,
    description,
    alternates: {
      canonical: '/',
    },
  };
}

export default async function HomePage() {
  const siteConfig = await fetchPublicSiteConfigServer();
  const faqs = siteConfig?.home_faqs ?? [];
  const jsonLdEntries = [
    buildOrganizationJsonLd(siteConfig?.site_profile),
    buildWebsiteJsonLd(siteConfig?.site_profile),
    buildSoftwareApplicationJsonLd(siteConfig?.plans),
    ...(faqs.length > 0 ? [buildFaqJsonLd(faqs)] : []),
  ];

  return (
    <>
      <JsonLd data={jsonLdEntries} />
      <HomePageContent />
    </>
  );
}
