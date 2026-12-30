import type { Metadata } from 'next';
import { fetchPublicCommunityProfileServer } from '@/components/community/community.server';
import { CommunityProfileView } from '@/components/community/community-profile-view';
import { JsonLd } from '@/components/seo/json-ld';
import { buildBreadcrumbJsonLd, SITE_NAME } from '@/lib/seo';

export const dynamic = 'force-dynamic';

interface CommunityProfilePageProps {
  params: Promise<{ handle: string }>;
}

export async function generateMetadata({ params }: CommunityProfilePageProps): Promise<Metadata> {
  const { handle } = await params;
  const cleanHandle = decodeURIComponent(handle).replace(/^@/, '');
  const profile = await fetchPublicCommunityProfileServer(cleanHandle);

  if (!profile) {
    return {
      title: `@${cleanHandle} · Komunitas ${SITE_NAME}`,
      description: `Profil komunitas @${cleanHandle} di ${SITE_NAME}.`,
    };
  }

  const title = `${profile.display_name} (@${profile.handle})`;
  const description =
    profile.bio?.trim() ||
    `Profil komunitas ${profile.display_name} (${profile.role_label ?? 'Anggota Komunitas'}) dengan ${profile.posts_count} postingan di ${SITE_NAME}.`;

  return {
    title,
    description,
    alternates: { canonical: `/community/u/${profile.handle}` },
    openGraph: {
      type: 'profile',
      title: `${title} · Komunitas ${SITE_NAME}`,
      description,
      url: `/community/u/${profile.handle}`,
    },
  };
}

export default async function CommunityProfilePage({ params }: CommunityProfilePageProps) {
  const { handle } = await params;
  const cleanHandle = decodeURIComponent(handle).replace(/^@/, '');
  const initialProfile = await fetchPublicCommunityProfileServer(cleanHandle);

  return (
    <>
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: 'Beranda', path: '/' },
          { name: 'Komunitas', path: '/community' },
          { name: `@${initialProfile?.handle ?? cleanHandle}`, path: `/community/u/${cleanHandle}` },
        ])}
      />
      <CommunityProfileView handle={cleanHandle} initialProfile={initialProfile} />
    </>
  );
}
