'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PublicNavbar } from '@/components/public/public-navbar';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useOptionalSession } from '@/hooks/use-optional-session';
import { apiRequest } from '@/lib/api-client';
import type { CommunityPostView } from './community.types';
import { CommunityInlineCommentsSection } from './community-comments-drawer';
import { CommunityComposerDrawer } from './community-composer-drawer';
import { CommunityPetMiniModal } from './community-pet-mini-modal';
import { CommunityPostCard } from './community-post-card';
import { CommunityReportDrawer } from './community-report-drawer';

export interface CommunityPostDetailViewProps {
  postId: string;
  initialPost: CommunityPostView | null;
}

/**
 * Halaman Detail Postingan Komunitas (`/community/post/[id]`) dengan kolom komentar 2-level
 * terbuka langsung di bawah postingan.
 */
export function CommunityPostDetailView({ postId, initialPost }: CommunityPostDetailViewProps) {
  const router = useRouter();
  const sessionQuery = useOptionalSession();
  const isAuthenticated = Boolean(sessionQuery.data);

  const [composerOpen, setComposerOpen] = useState(false);
  const [repostTarget, setRepostTarget] = useState<CommunityPostView | null>(null);
  const [editTarget, setEditTarget] = useState<CommunityPostView | null>(null);
  const [reportTarget, setReportTarget] = useState<CommunityPostView | null>(null);
  const [petModalPost, setPetModalPost] = useState<CommunityPostView | null>(null);

  const postQuery = useQuery<CommunityPostView>({
    queryKey: ['public', 'community', 'post', postId, isAuthenticated],
    initialData: !isAuthenticated ? (initialPost ?? undefined) : undefined,
    placeholderData: initialPost ?? undefined,
    staleTime: 15_000,
    queryFn: async () =>
      (await apiRequest<CommunityPostView>(`/public/community/posts/${encodeURIComponent(postId)}`))
        .data,
  });

  const post = postQuery.data ?? null;

  return (
    <div className="min-h-screen bg-paper">
      <PublicNavbar />

      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs text-ink-mute">
            <Link href="/community" className="font-medium hover:text-forest-700 hover:underline">
              Komunitas
            </Link>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-semibold text-ink">Detail Postingan</span>
          </div>

          <Link
            href="/community"
            className="touch-press inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kembali ke Linimasa</span>
          </Link>
        </nav>

        {postQuery.isLoading && !post ? (
          <div className="space-y-4">
            <Skeleton className="h-64 w-full rounded-2xl" />
            <Skeleton className="h-44 w-full rounded-2xl" />
          </div>
        ) : postQuery.isError && !post ? (
          <ErrorState error={postQuery.error} onRetry={() => void postQuery.refetch()} />
        ) : post ? (
          <>
            <CommunityPostCard
              post={post}
              isAuthenticated={isAuthenticated}
              isDetailView
              onHashtagClick={(tag) => router.push(`/community?tag=${encodeURIComponent(tag)}`)}
              onOpenRepost={(p) => {
                setEditTarget(null);
                setRepostTarget(p);
                setComposerOpen(true);
              }}
              onOpenEdit={(p) => {
                setRepostTarget(null);
                setEditTarget(p);
                setComposerOpen(true);
              }}
              onOpenReport={(p) => setReportTarget(p)}
              onOpenPetCard={(p) => setPetModalPost(p)}
              onDeleted={() => router.push('/community')}
            />

            <CommunityInlineCommentsSection
              post={post}
              isAuthenticated={isAuthenticated}
              onHashtagClick={(tag) => router.push(`/community?tag=${encodeURIComponent(tag)}`)}
            />
          </>
        ) : null}
      </main>

      <CommunityComposerDrawer
        open={composerOpen}
        onClose={() => {
          setComposerOpen(false);
          setRepostTarget(null);
          setEditTarget(null);
        }}
        repostOf={repostTarget}
        editPost={editTarget}
      />

      <CommunityReportDrawer
        open={Boolean(reportTarget)}
        target={reportTarget ? { type: 'POST', id: reportTarget.id } : null}
        onClose={() => setReportTarget(null)}
      />

      <CommunityPetMiniModal
        open={Boolean(petModalPost?.pet_tag)}
        petTag={petModalPost?.pet_tag ?? null}
        ownerName={petModalPost?.author_name ?? ''}
        ownerHandle={petModalPost?.author_handle ?? ''}
        onClose={() => setPetModalPost(null)}
      />
    </div>
  );
}
