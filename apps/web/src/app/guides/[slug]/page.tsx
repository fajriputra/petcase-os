import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GuideDetailView } from '@/components/public/guide-detail-view';
import { findPetCareGuideBySlug, PET_CARE_GUIDES } from '@/components/public/guides.constants';
import { JsonLd } from '@/components/seo/json-ld';
import { fetchPublicDiscoverServer } from '@/lib/public-server-api';
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildGuideArticleJsonLd,
  SITE_NAME,
} from '@/lib/seo';

interface GuideDetailPageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return PET_CARE_GUIDES.map((guide) => ({ slug: guide.slug }));
}

export async function generateMetadata({ params }: GuideDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const guide = findPetCareGuideBySlug(slug);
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
  const guide = findPetCareGuideBySlug(slug);
  if (!guide) {
    notFound();
  }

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
      <GuideDetailView guide={guide} recommendedBranches={recommendedBranches} />
    </>
  );
}
