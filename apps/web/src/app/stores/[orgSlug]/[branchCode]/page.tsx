import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BranchStorefrontView } from '@/components/public/branch-storefront-view';
import { JsonLd } from '@/components/seo/json-ld';
import { businessTypeLabel } from '@/lib/format';
import { fetchPublicBranchDetailServer } from '@/lib/public-server-api';
import {
  buildBranchJsonLd,
  buildBreadcrumbJsonLd,
  SITE_NAME,
  slugifyCity,
  toAbsoluteMediaUrl,
} from '@/lib/seo';

export const dynamic = 'force-dynamic';

interface BranchStorefrontPageProps {
  params: Promise<{ orgSlug: string; branchCode: string }>;
}

export async function generateMetadata({ params }: BranchStorefrontPageProps): Promise<Metadata> {
  const { orgSlug, branchCode } = await params;
  const detail = await fetchPublicBranchDetailServer(orgSlug, branchCode);
  const canonical = `/stores/${orgSlug}/${branchCode}`;

  if (!detail) {
    return {
      title: `Etalase Cabang ${branchCode}`,
      description: `Lihat profil cabang, katalog produk, jadwal booking online & ulasan terverifikasi di ${SITE_NAME}.`,
      alternates: { canonical },
    };
  }

  const { profile } = detail;
  const typeLabel = businessTypeLabel(profile.business_type);
  const locationPart = [profile.city, profile.province].filter(Boolean).join(', ');
  const ratingText =
    profile.review_count > 0
      ? `Rating ${Number(profile.average_rating).toFixed(1)}★ (${profile.review_count} ulasan). `
      : '';
  const title = locationPart
    ? `${profile.branch_name} (${profile.org_name}) — ${typeLabel} di ${profile.city}`
    : `${profile.branch_name} — ${profile.org_name}`;
  const description =
    profile.description ||
    `${ratingText}${profile.branch_name} (${typeLabel}) di ${locationPart || 'Indonesia'}. Booking jadwal 24/7, cek promo aktif, galeri fasilitas & belanja produk petshop dengan kurir cepat di ${SITE_NAME}.`;
  const coverImage = toAbsoluteMediaUrl(profile.cover_image_url);

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title: `${title} · ${SITE_NAME}`,
      description,
      url: canonical,
      type: 'website',
      images: coverImage
        ? [{ url: coverImage, width: 1200, height: 630, alt: profile.branch_name }]
        : [
            {
              url: `${canonical}/opengraph-image`,
              width: 1200,
              height: 630,
              alt: profile.branch_name,
            },
          ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [coverImage ?? `${canonical}/opengraph-image`],
    },
  };
}

export default async function BranchStorefrontPage({ params }: BranchStorefrontPageProps) {
  const { orgSlug, branchCode } = await params;
  const detail = await fetchPublicBranchDetailServer(orgSlug, branchCode);

  const breadcrumbs: Array<{ name: string; path: string }> = [
    { name: 'Beranda', path: '/' },
    { name: 'Direktori', path: '/discover' },
  ];
  if (detail?.profile.city) {
    breadcrumbs.push({
      name: detail.profile.city,
      path: `/discover/${slugifyCity(detail.profile.city)}`,
    });
  }
  breadcrumbs.push({
    name: detail ? `${detail.profile.org_name} — ${detail.profile.branch_name}` : 'Detail Cabang',
    path: `/stores/${orgSlug}/${branchCode}`,
  });

  return (
    <>
      {detail && <JsonLd data={[buildBranchJsonLd(detail), buildBreadcrumbJsonLd(breadcrumbs)]} />}
      <Suspense fallback={null}>
        <BranchStorefrontView orgSlug={orgSlug} branchCode={branchCode} initialDetail={detail} />
      </Suspense>
    </>
  );
}
