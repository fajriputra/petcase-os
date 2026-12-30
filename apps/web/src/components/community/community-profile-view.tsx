'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  ChevronRight,
  MapPin,
  PawPrint,
  Pencil,
  Plus,
  Stethoscope,
  Store,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PublicNavbar } from '@/components/public/public-navbar';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { TablePagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useOptionalSession } from '@/hooks/use-optional-session';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';
import { resolveApiMediaUrl } from '@/lib/media-url';
import { toast } from '@/stores/toast.store';
import type {
  CommunityBlockToggleResponse,
  CommunityFollowToggleResponse,
  CommunityPostView,
  CommunityProfileView,
  CommunityUpdateProfilePayload,
} from './community.types';
import { CommunityCommentsDrawer } from './community-comments-drawer';
import { CommunityComposerDrawer } from './community-composer-drawer';
import { CommunityPetMiniModal } from './community-pet-mini-modal';
import { CommunityPostCard } from './community-post-card';
import { CommunityReportDrawer } from './community-report-drawer';

export interface CommunityProfileViewProps {
  handle: string;
  initialProfile: CommunityProfileView | null;
}

/**
 * Halaman Profil Komunitas (`/community/u/[handle]`) untuk anggota pribadi maupun akun resmi cabang bisnis.
 * Postingan yang disematkan tampil paling atas, lengkap dengan Ikuti, Edit Profil & Handle, Kunjungi Toko, & Blokir.
 */
export function CommunityProfileView({ handle, initialProfile }: CommunityProfileViewProps) {
  const router = useRouter();
  const qc = useQueryClient();
  const isMobile = useIsMobile();
  const sessionQuery = useOptionalSession();
  const isAuthenticated = Boolean(sessionQuery.data);

  const cleanHandle = handle.trim().replace(/^@/, '').toLowerCase();
  const pagination = useServerPagination(10, `profile|${cleanHandle}`);

  // Edit profile drawer state
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [handleDraft, setHandleDraft] = useState('');
  const [bioDraft, setBioDraft] = useState('');

  // Action modals & drawers
  const [confirmBlockOpen, setConfirmBlockOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [repostTarget, setRepostTarget] = useState<CommunityPostView | null>(null);
  const [editPostTarget, setEditPostTarget] = useState<CommunityPostView | null>(null);
  const [commentsPost, setCommentsPost] = useState<CommunityPostView | null>(null);
  const [reportPost, setReportPost] = useState<CommunityPostView | null>(null);
  const [petModalPost, setPetModalPost] = useState<CommunityPostView | null>(null);

  const profileQuery = useQuery<CommunityProfileView>({
    queryKey: ['public', 'community', 'profile', cleanHandle, isAuthenticated],
    initialData: !isAuthenticated ? (initialProfile ?? undefined) : undefined,
    placeholderData: initialProfile ?? undefined,
    staleTime: 20_000,
    queryFn: async () =>
      (
        await apiRequest<CommunityProfileView>(
          `/public/community/u/${encodeURIComponent(cleanHandle)}`,
        )
      ).data,
  });

  const profile = profileQuery.data ?? null;

  useEffect(() => {
    if (editProfileOpen && profile) {
      setHandleDraft(profile.handle);
      setBioDraft(profile.bio ?? '');
    }
  }, [editProfileOpen, profile]);

  const postsQuery = useQuery({
    queryKey: [
      'public',
      'community',
      'posts',
      'author',
      cleanHandle,
      pagination.page,
      pagination.pageSize,
      isAuthenticated,
    ],
    enabled: Boolean(profile) && !profile?.viewer_blocked,
    placeholderData: keepPreviousData,
    staleTime: 20_000,
    queryFn: async () => {
      const qs = new URLSearchParams({
        author_handle: cleanHandle,
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      const res = await apiRequest<CommunityPostView[]>(`/public/community/posts?${qs.toString()}`);
      return {
        items: Array.isArray(res.data) ? res.data : [],
        meta: res.meta,
      };
    },
  });

  const followMutation = useMutation({
    mutationFn: () => {
      if (!profile) throw new Error('Profil belum dimuat.');
      return apiRequest<CommunityFollowToggleResponse>('/community/follow', {
        method: 'POST',
        body: {
          target_type: profile.kind,
          target_id: profile.id,
        },
      });
    },
    onSuccess: (res) => {
      toast.success(
        res.data.following
          ? `Anda mulai mengikuti @${profile?.handle ?? cleanHandle}.`
          : `Berhenti mengikuti @${profile?.handle ?? cleanHandle}.`,
      );
      void qc.invalidateQueries({ queryKey: ['public', 'community', 'profile', cleanHandle] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Masuk terlebih dahulu untuk mengikuti profil ini.'));
    },
  });

  const blockMutation = useMutation({
    mutationFn: () => {
      if (!profile) throw new Error('Profil belum dimuat.');
      return apiRequest<CommunityBlockToggleResponse>(`/community/block/${profile.id}`, {
        method: 'POST',
      });
    },
    onSuccess: (res) => {
      setConfirmBlockOpen(false);
      toast.success(
        res.data.blocked
          ? `@${profile?.handle ?? cleanHandle} telah diblokir.`
          : `Blokir terhadap @${profile?.handle ?? cleanHandle} telah dibuka.`,
      );
      void qc.invalidateQueries({ queryKey: ['public', 'community'] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal memperbarui status blokir.'));
    },
  });

  const updateProfileMutation = useMutation({
    mutationFn: (payload: CommunityUpdateProfilePayload) =>
      apiRequest<{ community_handle: string; community_bio: string | null }>(
        '/community/me/profile',
        {
          method: 'PATCH',
          body: payload,
        },
      ),
    onSuccess: (res) => {
      toast.success('Profil komunitas berhasil diperbarui!');
      setEditProfileOpen(false);
      void qc.invalidateQueries({ queryKey: ['public', 'community'] });
      void qc.invalidateQueries({ queryKey: ['community', 'me', 'identities'] });
      if (res.data.community_handle && res.data.community_handle !== cleanHandle) {
        router.replace(`/community/u/${encodeURIComponent(res.data.community_handle)}`);
      }
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menyimpan perubahan profil.'));
    },
  });

  const handleSaveProfile = () => {
    const cleanNextHandle = handleDraft.trim().replace(/^@/, '').toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(cleanNextHandle)) {
      toast.error('Handle harus 3–24 karakter berupa huruf kecil, angka, atau garis bawah (_).');
      return;
    }
    updateProfileMutation.mutate({
      community_handle: cleanNextHandle,
      community_bio: bioDraft.trim() || null,
    });
  };

  const rawRows = postsQuery.data?.items ?? [];
  const displayedPosts = useMobileAccumulatedRows(rawRows, {
    page: pagination.page,
    filterKey: `profile|${cleanHandle}`,
    isMobile,
    isPlaceholderData: postsQuery.isPlaceholderData,
    getKey: (p) => p.id,
  });
  const pageMeta = pagination.resolveMeta(postsQuery.data?.meta, rawRows.length);

  const avatarSrc = resolveApiMediaUrl(profile?.avatar_url);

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
            <span className="font-semibold text-ink">@{profile?.handle ?? cleanHandle}</span>
          </div>

          <Link
            href="/community"
            className="touch-press inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kembali ke Linimasa</span>
          </Link>
        </nav>

        {profileQuery.isLoading && !profile ? (
          <Skeleton className="h-56 w-full rounded-2xl" />
        ) : profileQuery.isError && !profile ? (
          <ErrorState error={profileQuery.error} onRetry={() => void profileQuery.refetch()} />
        ) : profile ? (
          <>
            {/* Kartu Profil Hero */}
            <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-xs">
              <div
                className={cn(
                  'h-24 w-full sm:h-28',
                  profile.is_verified_business
                    ? 'bg-gradient-to-r from-sky-700 via-forest-700 to-teal-700'
                    : profile.is_verified_vet
                      ? 'bg-gradient-to-r from-forest-800 via-forest-700 to-emerald-700'
                      : 'bg-gradient-to-r from-forest-700 via-forest-600 to-clay-500',
                )}
              />

              <div className="px-5 pb-5 sm:px-6 sm:pb-6">
                <div className="-mt-10 flex flex-wrap items-end justify-between gap-3">
                  {avatarSrc ? (
                    <img
                      src={avatarSrc}
                      alt={profile.display_name}
                      className="h-20 w-20 rounded-2xl border-4 border-white bg-white object-cover shadow-md"
                    />
                  ) : (
                    <div
                      className={cn(
                        'flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-white text-2xl font-bold shadow-md',
                        profile.is_verified_business
                          ? 'bg-sky-100 text-sky-900'
                          : 'bg-forest-50 text-forest-800',
                      )}
                    >
                      {initials(profile.display_name) || 'PA'}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    {profile.viewer_is_self ? (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => setEditProfileOpen(true)}
                        >
                          Edit Profil & Handle
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => {
                            setRepostTarget(null);
                            setEditPostTarget(null);
                            setComposerOpen(true);
                          }}
                        >
                          Buat Postingan
                        </Button>
                      </>
                    ) : (
                      <>
                        {!profile.viewer_blocked && (
                          <Button
                            size="sm"
                            variant={profile.viewer_following ? 'secondary' : 'primary'}
                            loading={followMutation.isPending}
                            iconLeft={
                              profile.viewer_following ? (
                                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                              )
                            }
                            onClick={() => {
                              if (!isAuthenticated) {
                                toast.info('Masuk terlebih dahulu untuk mengikuti profil ini.');
                                return;
                              }
                              followMutation.mutate();
                            }}
                          >
                            {profile.viewer_following ? 'Mengikuti' : 'Ikuti'}
                          </Button>
                        )}

                        {profile.store_href && (
                          <Link
                            href={profile.store_href}
                            className="touch-press inline-flex h-8 items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-100"
                          >
                            <Store className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Kunjungi Toko Cabang</span>
                          </Link>
                        )}

                        {profile.kind === 'USER' && isAuthenticated && (
                          <Button
                            size="sm"
                            variant={profile.viewer_blocked ? 'secondary' : 'ghost'}
                            onClick={() => setConfirmBlockOpen(true)}
                            iconLeft={<UserX className="h-3.5 w-3.5" aria-hidden="true" />}
                            className={
                              profile.viewer_blocked
                                ? ''
                                : 'text-ink-mute hover:bg-danger-50 hover:text-danger-600'
                            }
                          >
                            {profile.viewer_blocked ? 'Buka Blokir' : 'Blokir'}
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Nama, Badges, Handle & Bio */}
                <div className="mt-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-xl font-semibold text-ink sm:text-2xl">
                      {profile.display_name}
                    </h1>
                    {profile.is_verified_vet && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-forest-50 px-2.5 py-0.5 text-xs font-semibold text-forest-800 ring-1 ring-inset ring-forest-200">
                        <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Dokter Hewan Terverifikasi</span>
                      </span>
                    )}
                    {profile.is_verified_business && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-800 ring-1 ring-inset ring-sky-200">
                        <BadgeCheck className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                        <span>Akun Resmi Mitra</span>
                      </span>
                    )}
                  </div>

                  <p className="mt-0.5 text-sm font-medium text-ink-mute">@{profile.handle}</p>

                  {profile.bio && (
                    <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-ink-soft">
                      {profile.bio}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-ink-mute">
                    {profile.role_label && (
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                        <span>
                          {profile.role_label}
                          {profile.org_name && !profile.is_verified_business
                            ? ` · ${profile.org_name}`
                            : ''}
                        </span>
                      </span>
                    )}
                    {profile.city && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-clay-600" aria-hidden="true" />
                        <span>{profile.city}</span>
                      </span>
                    )}
                  </div>

                  {/* Statistik */}
                  <div className="mt-4 flex flex-wrap items-center gap-5 border-t border-line pt-4 text-sm">
                    <div>
                      <strong className="font-semibold tabular-nums text-ink">
                        {profile.posts_count}
                      </strong>{' '}
                      <span className="text-ink-mute">Postingan</span>
                    </div>
                    <div>
                      <strong className="font-semibold tabular-nums text-ink">
                        {profile.followers_count}
                      </strong>{' '}
                      <span className="text-ink-mute">Pengikut</span>
                    </div>
                    {profile.kind === 'USER' && (
                      <div>
                        <strong className="font-semibold tabular-nums text-ink">
                          {profile.following_count}
                        </strong>{' '}
                        <span className="text-ink-mute">Mengikuti</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Daftar Postingan Profil */}
            {profile.viewer_blocked ? (
              <EmptyState
                framed
                icon={<UserX className="h-5 w-5" aria-hidden="true" />}
                title={`Anda memblokir @${profile.handle}`}
                description="Postingan dari pengguna ini disembunyikan dari tampilan Anda. Buka blokir kapan saja jika ingin melihat kembali."
                action={
                  <Button variant="secondary" onClick={() => setConfirmBlockOpen(true)}>
                    Buka Blokir
                  </Button>
                }
              />
            ) : postsQuery.isLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-52 w-full rounded-2xl" />
                <Skeleton className="h-52 w-full rounded-2xl" />
              </div>
            ) : postsQuery.isError ? (
              <ErrorState error={postsQuery.error} onRetry={() => void postsQuery.refetch()} />
            ) : displayedPosts.length === 0 ? (
              <EmptyState
                framed
                icon={<PawPrint className="h-5 w-5" aria-hidden="true" />}
                title="Belum ada postingan"
                description={
                  profile.viewer_is_self
                    ? 'Mulai bagikan momen anabul pertama Anda agar muncul di profil komunitas ini!'
                    : `@${profile.handle} belum menerbitkan postingan di Komunitas Pawsnora.`
                }
                action={
                  profile.viewer_is_self ? (
                    <Button
                      variant="primary"
                      onClick={() => {
                        setRepostTarget(null);
                        setEditPostTarget(null);
                        setComposerOpen(true);
                      }}
                    >
                      Buat Postingan Pertama
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="space-y-4">
                {displayedPosts.map((post) => (
                  <CommunityPostCard
                    key={post.id}
                    post={post}
                    isAuthenticated={isAuthenticated}
                    onHashtagClick={(tag) =>
                      router.push(`/community?tag=${encodeURIComponent(tag)}`)
                    }
                    onOpenComments={(p) => setCommentsPost(p)}
                    onOpenRepost={(p) => {
                      setEditPostTarget(null);
                      setRepostTarget(p);
                      setComposerOpen(true);
                    }}
                    onOpenEdit={(p) => {
                      setRepostTarget(null);
                      setEditPostTarget(p);
                      setComposerOpen(true);
                    }}
                    onOpenReport={(p) => setReportPost(p)}
                    onOpenPetCard={(p) => setPetModalPost(p)}
                  />
                ))}

                <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-xs">
                  <TablePagination
                    currentPage={pageMeta.currentPage}
                    totalPages={pageMeta.totalPages}
                    totalItems={pageMeta.totalItems}
                    pageSize={pageMeta.pageSize}
                    pageSizeOptions={[10, 15, 25]}
                    onPageChange={pagination.setPage}
                    onPageSizeChange={pagination.setPageSize}
                    mobileInfinite={{
                      enabled: isMobile,
                      loadedCount: displayedPosts.length,
                      isLoadingMore: postsQuery.isFetching && pagination.page > 1,
                      onLoadMore: () => pagination.setPage(pagination.page + 1),
                    }}
                  />
                </div>
              </div>
            )}
          </>
        ) : null}
      </main>

      {/* Fixed-Footer Drawer Edit Profil & Handle (Khusus Pemilik Sendiri) */}
      <Drawer
        open={editProfileOpen}
        onClose={() => !updateProfileMutation.isPending && setEditProfileOpen(false)}
        title="Edit Profil Komunitas"
        description="Sesuaikan @handle unik dan bio singkat Anda yang tampil di Komunitas Pawsnora."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={updateProfileMutation.isPending}
              onClick={() => setEditProfileOpen(false)}
            >
              Batal
            </Button>
            <Button
              variant="primary"
              loading={updateProfileMutation.isPending}
              loadingText="Menyimpan…"
              onClick={handleSaveProfile}
            >
              Simpan Profil
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label
              htmlFor="community-handle-input"
              className="mb-1.5 block text-xs font-semibold text-ink"
            >
              Handle Unik (@username)
            </label>
            <div className="flex items-center overflow-hidden rounded-xl border border-line bg-white focus-within:border-forest-600 focus-within:ring-2 focus-within:ring-forest-600/20">
              <span className="bg-paper px-3 py-2.5 text-sm font-semibold text-ink-mute">@</span>
              <input
                id="community-handle-input"
                type="text"
                maxLength={24}
                value={handleDraft}
                onChange={(e) => setHandleDraft(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                placeholder="nama_anabul"
                className="w-full px-2.5 py-2.5 text-sm text-ink focus:outline-none"
              />
            </div>
            <p className="mt-1 text-[11px] text-ink-mute">
              3–24 karakter: huruf kecil, angka, dan garis bawah (_).
            </p>
          </div>

          <div>
            <label
              htmlFor="community-bio-input"
              className="mb-1.5 block text-xs font-semibold text-ink"
            >
              Bio Singkat
            </label>
            <textarea
              id="community-bio-input"
              rows={4}
              maxLength={240}
              value={bioDraft}
              onChange={(e) => setBioDraft(e.target.value)}
              placeholder="Contoh: Pawrent dari 2 kucing domestik (Milo & Luna) di Bandung 🐾"
              className="w-full resize-none rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-mute focus:border-forest-600 focus:outline-none focus:ring-2 focus:ring-forest-600/20"
            />
            <p className="mt-1 text-right text-[11px] tabular-nums text-ink-mute">
              {bioDraft.length}/240
            </p>
          </div>
        </div>
      </Drawer>

      {/* Konfirmasi Blokir / Buka Blokir */}
      <ConfirmDialog
        open={confirmBlockOpen}
        title={
          profile?.viewer_blocked
            ? `Buka blokir @${profile.handle}?`
            : `Blokir @${profile?.handle ?? cleanHandle}?`
        }
        description={
          profile?.viewer_blocked
            ? 'Setelah blokir dibuka, postingan dan komentar pengguna ini akan kembali tampil di linimasa Anda.'
            : 'Anda tidak akan melihat postingan atau komentar pengguna ini, dan status mengikuti akan dilepas.'
        }
        confirmLabel={profile?.viewer_blocked ? 'Ya, Buka Blokir' : 'Ya, Blokir Pengguna'}
        tone={profile?.viewer_blocked ? 'primary' : 'danger'}
        loading={blockMutation.isPending}
        onCancel={() => setConfirmBlockOpen(false)}
        onConfirm={() => blockMutation.mutate()}
      />

      <CommunityComposerDrawer
        open={composerOpen}
        onClose={() => {
          setComposerOpen(false);
          setRepostTarget(null);
          setEditPostTarget(null);
        }}
        repostOf={repostTarget}
        editPost={editPostTarget}
      />

      <CommunityCommentsDrawer
        open={Boolean(commentsPost)}
        post={commentsPost}
        isAuthenticated={isAuthenticated}
        onClose={() => setCommentsPost(null)}
        onHashtagClick={(tag) => router.push(`/community?tag=${encodeURIComponent(tag)}`)}
        onCommentCountDelta={(delta) => {
          if (!commentsPost) return;
          const targetId = commentsPost.id;
          setCommentsPost((prev) =>
            prev && prev.id === targetId
              ? { ...prev, comments_count: Math.max(0, prev.comments_count + delta) }
              : prev,
          );
          qc.setQueriesData<{ items: CommunityPostView[]; meta: unknown }>(
            { queryKey: ['public', 'community', 'posts'] },
            (old) => {
              if (!old || !Array.isArray(old.items)) return old;
              return {
                ...old,
                items: old.items.map((item) =>
                  item.id === targetId
                    ? { ...item, comments_count: Math.max(0, item.comments_count + delta) }
                    : item,
                ),
              };
            },
          );
        }}
      />

      <CommunityReportDrawer
        open={Boolean(reportPost)}
        target={reportPost ? { type: 'POST', id: reportPost.id } : null}
        onClose={() => setReportPost(null)}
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
