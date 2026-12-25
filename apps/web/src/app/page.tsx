import type { Metadata } from 'next';
import { HOME_FAQ_ITEMS } from '@/components/home/home.constants';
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

export const metadata: Metadata = {
  title: `${SITE_NAME} — ${SITE_TAGLINE}`,
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: '/',
  },
};

export default async function HomePage() {
  const siteConfig = await fetchPublicSiteConfigServer();
  const faqs =
    siteConfig?.home_faqs && siteConfig.home_faqs.length > 0
      ? siteConfig.home_faqs
      : HOME_FAQ_ITEMS;

  return (
    <>
      <JsonLd
        data={[
          buildOrganizationJsonLd(siteConfig?.site_profile),
          buildWebsiteJsonLd(),
          buildSoftwareApplicationJsonLd(siteConfig?.plans),
          buildFaqJsonLd(faqs),
        ]}
      />
      <HomePageContent />
    </>
  );
}
