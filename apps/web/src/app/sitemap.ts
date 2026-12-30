import type { MetadataRoute } from 'next';
import { PET_CARE_GUIDES } from '@/components/public/guides.constants';
import { fetchPublicCmsArticlesServer, fetchPublicSeoIndexServer } from '@/lib/public-server-api';
import { SEO_CATEGORY_DEFINITIONS, slugifyCity, toAbsoluteSiteUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const [seoIndex, cmsArticles] = await Promise.all([
    fetchPublicSeoIndexServer(),
    fetchPublicCmsArticlesServer(),
  ]);

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: toAbsoluteSiteUrl('/'), lastModified: now, changeFrequency: 'daily', priority: 1.0 },
    {
      url: toAbsoluteSiteUrl('/discover'),
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.95,
    },
    {
      url: toAbsoluteSiteUrl('/discover/products'),
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: toAbsoluteSiteUrl('/emergency'),
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.95,
    },
    {
      url: toAbsoluteSiteUrl('/community'),
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: toAbsoluteSiteUrl('/guides'),
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    {
      url: toAbsoluteSiteUrl('/app'),
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: toAbsoluteSiteUrl('/about'),
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.65,
    },
    {
      url: toAbsoluteSiteUrl('/help'),
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.65,
    },
    {
      url: toAbsoluteSiteUrl('/privacy'),
      lastModified: now,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: toAbsoluteSiteUrl('/terms'),
      lastModified: now,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ];

  const guideRoutes: MetadataRoute.Sitemap =
    cmsArticles.length > 0
      ? cmsArticles.map((art) => ({
          url: toAbsoluteSiteUrl(`/guides/${art.slug}`),
          lastModified: new Date(art.updated_at),
          changeFrequency: 'monthly',
          priority: 0.8,
        }))
      : PET_CARE_GUIDES.map((guide) => ({
          url: toAbsoluteSiteUrl(`/guides/${guide.slug}`),
          lastModified: new Date(guide.updatedAt),
          changeFrequency: 'monthly',
          priority: 0.8,
        }));

  const branchRoutes: MetadataRoute.Sitemap = seoIndex.branches.map((branch) => ({
    url: toAbsoluteSiteUrl(`/stores/${branch.org_slug}/${branch.branch_code}`),
    lastModified: branch.updated_at ? new Date(branch.updated_at) : now,
    changeFrequency: 'daily',
    priority: branch.is_featured ? 0.92 : 0.85,
  }));

  // Hanya masukkan kota yang benar-benar memiliki cabang aktif tampil di direktori publik
  const citySlugs = new Set<string>();
  for (const city of seoIndex.cities) {
    const slug = slugifyCity(city);
    if (slug) citySlugs.add(slug);
  }

  const cityRoutes: MetadataRoute.Sitemap = [];
  for (const citySlug of citySlugs) {
    cityRoutes.push({
      url: toAbsoluteSiteUrl(`/discover/${citySlug}`),
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.85,
    });
    for (const cat of SEO_CATEGORY_DEFINITIONS) {
      cityRoutes.push({
        url: toAbsoluteSiteUrl(`/discover/${citySlug}/${cat.slug}`),
        lastModified: now,
        changeFrequency: 'weekly',
        priority: 0.78,
      });
    }
  }

  return [...staticRoutes, ...branchRoutes, ...cityRoutes, ...guideRoutes];
}
