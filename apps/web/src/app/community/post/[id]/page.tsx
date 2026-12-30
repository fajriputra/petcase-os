import type { Metadata } from 'next';
import { COMMUNITY_CATEGORY_MAP } from '@/components/community/community.constants';
import { fetchPublicCommunityPostServer } from '@/components/community/community.server';
import { CommunityPostDetailView } from '@/components/community/community-post-detail-view';
import { JsonLd } from '@/components/seo/json-ld';
import { buildBreadcrumbJsonLd, SITE_NAME, toAbsoluteMediaUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

interface CommunityPostPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: CommunityPostPageProps): Promise<Metadata> {
  const { id } = await params;
  const post = await fetchPublicCommunityPostServer(id);
  if (!post) {
    return {
      title: 'Postingan Komunitas',
      description: `Lihat diskusi dan cerita anabul di Komunitas ${SITE_NAME}.`,
    };
  }

  const categoryLabel = COMMUNITY_CATEGORY_MAP[post.category]?.label ?? 'Komunitas';
  const snippet = post.content.trim().slice(0, 155);
  const title = `${post.author_name} (@${post.author_handle}) · ${categoryLabel}`;
  const description = snippet
    ? `${snippet}${post.content.trim().length > 155 ? '…' : ''}`
    : `Postingan ${categoryLabel} oleh ${post.author_name} di Komunitas ${SITE_NAME}.`;
  const firstImage = !post.is_sensitive_medical
    ? post.media.find((m) => m.media_type === 'IMAGE')
    : null;
  const ogImage = firstImage ? toAbsoluteMediaUrl(firstImage.url) : null;

  return {
    title,
    description,
    alternates: { canonical: `/community/post/${post.id}` },
    openGraph: {
      type: 'article',
      title: `${title} · ${SITE_NAME}`,
      description,
      url: `/community/post/${post.id}`,
      publishedTime: post.created_at,
      modifiedTime: post.updated_at,
      ...(ogImage ? { images: [{ url: ogImage }] } : {}),
    },
  };
}

export default async function CommunityPostDetailPage({ params }: CommunityPostPageProps) {
  const { id } = await params;
  const initialPost = await fetchPublicCommunityPostServer(id);

  return (
    <>
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: 'Beranda', path: '/' },
          { name: 'Komunitas', path: '/community' },
          {
            name: initialPost ? `Postingan ${initialPost.author_name}` : 'Detail Postingan',
            path: `/community/post/${id}`,
          },
        ])}
      />
      <CommunityPostDetailView postId={id} initialPost={initialPost} />
    </>
  );
}
