import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();
  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/discover',
          '/discover/',
          '/stores/',
          '/community',
          '/community/',
          '/guides',
          '/guides/',
          '/emergency',
          '/app',
          '/about',
          '/help',
          '/privacy',
          '/terms',
        ],
        disallow: [
          '/org/',
          '/platform',
          '/platform/',
          '/select-org',
          '/auth/',
          '/me/',
          '/onboarding',
          '/portal',
          '/portal/',
          '/account-deletion',
          '/api/',
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
