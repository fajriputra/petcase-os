import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GuideDetailView } from '@/components/public/guide-detail-view';
import { PET_CARE_GUIDES } from '@/components/public/guides.constants';
import { type GuideDetailPageProps, mapCmsArticleToGuide } from '@/components/public/guides.types';
import { JsonLd } from '@/components/seo/json-ld';
import {
  fetchPublicCmsArticlesServer,
  fetchPublicDiscoverServer,
  resolvePublicGuideServer,
} from '@/lib/public-server-api';
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildGuideArticleJsonLd,
  SITE_NAME,
} from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: GuideDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const guide = await resolvePublicGuideServer(slug);
  if (!guide) {
    return { title: 'Panduan Tidak Ditemukan' };
  }
  return {
    title: guide.title,
    description: guide.summary,
    keywords: [...guide.keywords],
    alternates: { canonical: `/guides/${guide.slug}` },
    openGraph: {
      type: 'article',
      title: `${guide.title} · ${SITE_NAME}`,
      description: guide.summary,
      url: `/guides/${guide.slug}`,
      publishedTime: guide.publishedAt,
      modifiedTime: guide.updatedAt,
    },
  };
}

export default async function GuideDetailPage({ params }: GuideDetailPageProps) {
  const { slug } = await params;
  const [guide, allCmsArticles] = await Promise.all([
    resolvePublicGuideServer(slug),
    fetchPublicCmsArticlesServer(),
  ]);
  if (!guide) {
    notFound();
  }

  const allGuides =
    allCmsArticles.length > 0 ? allCmsArticles.map(mapCmsArticleToGuide) : [...PET_CARE_GUIDES];
  const relatedGuides = allGuides.filter((g) => g.slug !== guide.slug).slice(0, 3);

  const recommendedBranches = await fetchPublicDiscoverServer({
    business_type: guide.recommendedBusinessType,
  });

  const schemas: Record<string, unknown>[] = [
    buildBreadcrumbJsonLd([
      { name: 'Beranda', path: '/' },
      { name: 'Panduan', path: '/guides' },
      { name: guide.title, path: `/guides/${guide.slug}` },
    ]),
    buildGuideArticleJsonLd(guide, recommendedBranches[0] ?? null),
  ];

  if (guide.faqs.length > 0) {
    schemas.push(buildFaqJsonLd(guide.faqs));
  }

  return (
    <>
      <JsonLd data={schemas} />
      <GuideDetailView
        guide={guide}
        recommendedBranches={recommendedBranches}
        relatedGuides={relatedGuides}
      />
    </>
  );
}
