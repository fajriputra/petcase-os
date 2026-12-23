import type { Metadata } from 'next';
import { HOME_FAQ_ITEMS } from '@/components/home/home.constants';
import { HomePageContent } from '@/components/home/home-page-content';
import { JsonLd } from '@/components/seo/json-ld';
import {
  buildFaqJsonLd,
  buildOrganizationJsonLd,
  buildSoftwareApplicationJsonLd,
  buildWebsiteJsonLd,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TAGLINE,
} from '@/lib/seo';

export const metadata: Metadata = {
  title: `${SITE_NAME} — ${SITE_TAGLINE}`,
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: '/',
  },
};

export default function HomePage() {
  return (
    <>
      <JsonLd
        data={[
          buildOrganizationJsonLd(),
          buildWebsiteJsonLd(),
          buildSoftwareApplicationJsonLd(),
          buildFaqJsonLd(HOME_FAQ_ITEMS),
        ]}
      />
      <HomePageContent />
    </>
  );
}
