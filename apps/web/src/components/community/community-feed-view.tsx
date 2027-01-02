'use client';

import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Bookmark,
  BookOpen,
  Compass,
  Flame,
  Hash,
  HeartHandshake,
  Home,
  ImagePlus,
  LogIn,
  MapPin,
  PawPrint,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  User,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { PublicNavbar } from '@/components/public/public-navbar';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { TablePagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useOptionalSession } from '@/hooks/use-optional-session';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import {
  COMMUNITY_CATEGORY_LIST,
  COMMUNITY_ETHICS_GUIDELINES,
  COMMUNITY_FEED_TABS,
} from './community.constants';
import type {
  CommunityCategory,
  CommunityFeedMode,
  CommunityIdentitiesResponse,
  CommunityPostView,
  CommunityTrendingTag,
} from './community.types';
import { normalizeNotificationsEnvelope } from './community.utils';
import { CommunityCommentsDrawer } from './community-comments-drawer';
import { CommunityComposerDrawer } from './community-composer-drawer';
import { CommunityNotificationsDrawer } from './community-notifications-drawer';
import { CommunityPetMiniModal } from './community-pet-mini-modal';
import { CommunityPostCard } from './community-post-card';
import { CommunityReportDrawer } from './community-report-drawer';

function renderFeedTabIcon(mode: CommunityFeedMode, active: boolean) {
  const cls = cn('h-4 w-4 shrink-0', active ? 'text-white' : 'text-forest-700');
  switch (mode) {
    case 'for_you':
      return <Sparkles className={cls} aria-hidden="true" />;
    case 'following':
      return <Users className={cls} aria-hidden="true" />;
    case 'vet_qa':
      return <Stethoscope className={cls} aria-hidden="true" />;
    case 'lost_found':
      return <AlertTriangle className={cn('h-4 w-4 shrink-0', active ? 'text-white' : 'text-danger-600')} aria-hidden="true" />;
    case 'adoption':
      return <HeartHandshake className={cn('h-4 w-4 shrink-0', active ? 'text-white' : 'text-clay-600')} aria-hidden="true" />;
    case 'bookmarks':
      return <Bookmark className={cn('h-4 w-4 shrink-0', active ? 'text-white' : 'text-amber-600')} aria-hidden="true" />;
  }
}

/**
 * Halaman Utama Media Sosial Khusus Hewan Pawsnora (`/community`) — layout 3-kolom responsif
 * dengan tab linimasa, notifikasi komunitas, quick composer, filter pencarian/kota/tag,
 * trending #hashtag, dan etika komunitas.
 */
export function CommunityFeedView() {
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const isMobile = useIsMobile();
  const sessionQuery = useOptionalSession();
  const sessionUser = sessionQuery.data ?? null;
  const isAuthenticated = Boolean(sessionUser);

  // Feed filters
  const [feedMode, setFeedMode] = useState<CommunityFeedMode>('for_you');
  const [categoryFilter, setCategoryFilter] = useState<CommunityCategory | ''>('');
  const [activeTag, setActiveTag] = useState<string>('');
  const [searchInput, setSearchInput] = useState('');
  const [cityInput, setCityInput] = useState('');

  const debouncedSearch = useDebouncedValue(searchInput.trim(), 320);
  const debouncedCity = useDebouncedValue(cityInput.trim(), 320);

  // Sync ?tag= atau ?feed= dari URL saat pertama kali dibuka
  useEffect(() => {
    const tagParam = searchParams.get('tag')?.trim().replace(/^#/, '').toLowerCase() ?? '';
    const feedParam = searchParams.get('feed')?.trim().toLowerCase() as CommunityFeedMode | null;
    if (tagParam) setActiveTag(tagParam);
    if (
      feedParam &&
      COMMUNITY_FEED_TABS.some((tab) => tab.mode === feedParam)
    ) {
      setFeedMode(feedParam);
    }
  }, [searchParams]);

  const effectiveCategory =
    feedMode === 'for_you' || feedMode === 'following' ? categoryFilter : '';

  const filterKey = `${feedMode}|${effectiveCategory}|${activeTag}|${debouncedSearch}|${debouncedCity}`;
  const pagination = useServerPagination(10, filterKey);

  // Drawers & Modals state
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerCategory, setComposerCategory] = useState<CommunityCategory>('MOMEN_LUCU');
  const [composerPollOpen, setComposerPollOpen] = useState(false);
  const [repostTarget, setRepostTarget] = useState<CommunityPostView | null>(null);
  const [editTarget, setEditTarget] = useState<CommunityPostView | null>(null);
  const [commentsPost, setCommentsPost] = useState<CommunityPostView | null>(null);
  const [reportPost, setReportPost] = useState<CommunityPostView | null>(null);
  const [petModalPost, setPetModalPost] = useState<CommunityPostView | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const needsAuthForTab =
    (feedMode === 'following' || feedMode === 'bookmarks') && !isAuthenticated;

  // Query feed posts
  const feedQuery = useQuery({
    queryKey: [
      'public',
      'community',
      'posts',
      feedMode,
      effectiveCategory,
      activeTag,
      debouncedSearch,
      debouncedCity,
      pagination.page,
      pagination.pageSize,
      isAuthenticated,
    ],
    enabled: !needsAuthForTab,
    placeholderData: keepPreviousData,
    staleTime: 20_000,
    queryFn: async () => {
      const qs = new URLSearchParams();
      qs.set('feed', feedMode);
      if (effectiveCategory) qs.set('category', effectiveCategory);
      if (activeTag) qs.set('tag', activeTag);
      if (debouncedCity) qs.set('city', debouncedCity);
      if (debouncedSearch) qs.set('q', debouncedSearch);
      qs.set('page', String(pagination.page));
      qs.set('page_size', String(pagination.pageSize));
      const res = await apiRequest<CommunityPostView[]>(`/public/community/posts?${qs.toString()}`);
      return {
        items: Array.isArray(res.data) ? res.data : [],
        meta: res.meta,
      };
    },
  });

  // Query trending hashtags
  const trendingQuery = useQuery<CommunityTrendingTag[]>({
    queryKey: ['public', 'community', 'trending-tags'],
    staleTime: 60_000,
    queryFn: async () => {
      const res = await apiRequest<CommunityTrendingTag[]>('/public/community/trending-tags');
      return Array.isArray(res.data) ? res.data : [];
    },
  });

  // Query viewer handle & identities (only when logged in)
  const myIdentitiesQuery = useQuery<CommunityIdentitiesResponse>({
    queryKey: ['community', 'me', 'identities'],
    enabled: isAuthenticated,
    staleTime: 5 * 60_000,
    queryFn: async () => (await apiRequest<CommunityIdentitiesResponse>('/community/me/identities')).data,
  });

  // Query unread notifications badge (only when logged in)
  const notifCountQuery = useQuery({
    queryKey: ['community', 'notifications'],
    enabled: isAuthenticated,
    staleTime: 30_000,
    queryFn: async () => {
      const res = await apiRequest<unknown>('/community/notifications?page=1&page_size=20');
      return normalizeNotificationsEnvelope(res);
    },
  });

  const unreadCount = notifCountQuery.data?.unreadCount ?? 0;
  const myHandle = myIdentitiesQuery.data?.user_handle ?? null;

  const rawRows = feedQuery.data?.items ?? [];
  const displayedPosts = useMobileAccumulatedRows(rawRows, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: feedQuery.isPlaceholderData,
    getKey: (p) => p.id,
  });

  const pageMeta = pagination.resolveMeta(feedQuery.data?.meta, rawRows.length);

  const openNewComposer = (opts?: { category?: CommunityCategory; poll?: boolean }) => {
    if (!isAuthenticated) {
      toast.info('Masuk terlebih dahulu untuk membuat postingan di Komunitas Pawsnora.');
      return;
    }
    setRepostTarget(null);
    setEditTarget(null);
    setComposerCategory(opts?.category ?? 'MOMEN_LUCU');
    setComposerPollOpen(Boolean(opts?.poll));
    setComposerOpen(true);
  };

  const activeTabMeta = useMemo(
    () => COMMUNITY_FEED_TABS.find((t) => t.mode === feedMode) ?? COMMUNITY_FEED_TABS[0]!,
    [feedMode],
  );

  const hasActiveFilters = Boolean(
    effectiveCategory || activeTag || debouncedSearch || debouncedCity,
  );

  return (
    <div className="min-h-screen bg-paper">
      <PublicNavbar />

      {/* Header Editorial Hangat */}
      <div className="border-b border-line bg-gradient-to-r from-forest-50/85 via-paper to-amber-50/55">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 sm:px-6">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold text-forest-800 ring-1 ring-forest-200/80">
              <PawPrint className="h-3.5 w-3.5 text-clay-600" aria-hidden="true" />
              <span>Komunitas Pecinta Hewan Pawsnora</span>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Ruang Hangat Pemilik Anabul & Dokter Hewan
            </h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-soft sm:text-sm">
              Bagikan kelucuan anabul, konsultasi santai dengan dokter hewan terverifikasi, serta
              bantu sebarkan info hewan hilang dan adopsi di seluruh Indonesia.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => setNotificationsOpen(true)}
                aria-label="Buka notifikasi komunitas"
                className="touch-press relative inline-flex h-10 items-center gap-2 rounded-xl border border-line-strong bg-white px-3.5 text-xs font-semibold text-ink shadow-2xs transition-colors hover:bg-paper-deep"
              >
                <Bell className="h-4 w-4 text-forest-700" aria-hidden="true" />
                <span className="hidden sm:inline">Notifikasi</span>
                {unreadCount > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-clay-600 px-1.5 text-[10px] font-bold text-white tabular-nums">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>
            )}

            <Button
              variant="primary"
              size="md"
              iconLeft={<Plus className="h-4 w-4" aria-hidden="true" />}
              onClick={() => openNewComposer()}
            >
              Buat Postingan
            </Button>
          </div>
        </div>
      </div>

      {/* Navigasi Feed Horizontal Mobile (< lg) */}
      <div className="sticky top-14 z-30 border-b border-line bg-paper/95 px-4 py-2.5 backdrop-blur-md lg:hidden">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {COMMUNITY_FEED_TABS.map((tab) => {
            const active = feedMode === tab.mode;
            return (
              <button
                key={tab.mode}
                type="button"
                onClick={() => setFeedMode(tab.mode)}
                className={cn(
                  'touch-press inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all',
                  active
                    ? 'bg-forest-700 text-white shadow-2xs'
                    : 'border border-line bg-white text-ink-soft hover:bg-paper-deep hover:text-ink',
                )}
              >
                {renderFeedTabIcon(tab.mode, active)}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Layout 3-Kolom Responsif */}
      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[216px_minmax(0,1fr)] xl:grid-cols-[232px_minmax(0,1fr)_276px]">
        {/* KOLOM KIRI: Menu Linimasa & Profil Saya (Desktop) */}
        <aside className="hidden lg:block">
          <div className="sticky top-20 space-y-4">
            <nav
              aria-label="Menu linimasa komunitas"
              className="rounded-2xl border border-line bg-white p-2.5 shadow-xs"
            >
              <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
                Linimasa
              </p>
              <div className="space-y-1">
                {COMMUNITY_FEED_TABS.map((tab) => {
                  const active = feedMode === tab.mode;
                  return (
                    <button
                      key={tab.mode}
                      type="button"
                      onClick={() => setFeedMode(tab.mode)}
                      className={cn(
                        'touch-press flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-all',
                        active
                          ? 'bg-forest-700 text-white shadow-xs'
                          : 'text-ink-soft hover:bg-paper hover:text-ink',
                      )}
                    >
                      {renderFeedTabIcon(tab.mode, active)}
                      <span className="truncate">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="my-2.5 border-t border-line" />

              {isAuthenticated ? (
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setNotificationsOpen(true)}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-ink-soft transition-colors hover:bg-paper hover:text-ink"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Bell className="h-4 w-4 text-forest-700" aria-hidden="true" />
                      <span>Notifikasi</span>
                    </span>
                    {unreadCount > 0 && (
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-clay-600 px-1.5 text-[10px] font-bold text-white tabular-nums">
                        {unreadCount}
                      </span>
                    )}
                  </button>

                  {myHandle && (
                    <Link
                      href={`/community/u/${encodeURIComponent(myHandle)}`}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-soft transition-colors hover:bg-paper hover:text-ink"
                    >
                      <User className="h-4 w-4 text-forest-700" aria-hidden="true" />
                      <span className="truncate">Profil @{myHandle}</span>
                    </Link>
                  )}
                </div>
              ) : (
                <Link
                  href="/auth/login?next=/community"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-forest-50 px-3 py-2.5 text-xs font-semibold text-forest-800 ring-1 ring-inset ring-forest-200 transition-colors hover:bg-forest-100"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Masuk untuk Ikut Berbagi</span>
                </Link>
              )}
            </nav>
          </div>
        </aside>

        {/* KOLOM TENGAH: Quick Composer, Filter, & Feed Postingan */}
        <section className="min-w-0 space-y-4">
          {/* Quick Composer Prompt Card */}
          <div className="rounded-2xl border border-line bg-white p-4 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-forest-700 text-xs font-bold text-white">
                {sessionUser ? initials(sessionUser.full_name) || 'PA' : '🐾'}
              </div>
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => openNewComposer()}
                  className="flex-1 rounded-xl border border-line bg-paper/65 px-4 py-2.5 text-left text-sm text-ink-mute transition-colors hover:border-forest-300 hover:bg-paper hover:text-ink"
                >
                  Bagikan kelucuan anabul, tips perawatan, atau tanya dokter hewan…
                </button>
              ) : (
                <Link
                  href="/auth/login?next=/community"
                  className="flex-1 rounded-xl border border-line bg-paper/65 px-4 py-2.5 text-left text-sm text-ink-mute transition-colors hover:border-forest-300 hover:bg-paper hover:text-ink"
                >
                  Masuk untuk membagikan cerita anabul, foto lucu, & bertanya ke dokter…
                </Link>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line/80 pt-3">
              <button
                type="button"
                onClick={() => openNewComposer({ category: 'MOMEN_LUCU' })}
                className="touch-press inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100"
              >
                <ImagePlus className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                <span>Foto & Video</span>
              </button>
              <button
                type="button"
                onClick={() => openNewComposer({ category: 'TANYA_DOKTER' })}
                className="touch-press inline-flex items-center gap-1.5 rounded-lg bg-forest-50 px-2.5 py-1.5 text-xs font-semibold text-forest-800 transition-colors hover:bg-forest-100"
              >
                <Stethoscope className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                <span>Tanya Dokter</span>
              </button>
              <button
                type="button"
                onClick={() => openNewComposer({ category: 'MOMEN_LUCU', poll: true })}
                className="touch-press inline-flex items-center gap-1.5 rounded-lg bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-900 transition-colors hover:bg-teal-100"
              >
                <BarChart3 className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                <span>Buat Polling</span>
              </button>
              <button
                type="button"
                onClick={() => openNewComposer({ category: 'HEWAN_HILANG' })}
                className="touch-press inline-flex items-center gap-1.5 rounded-lg bg-danger-50 px-2.5 py-1.5 text-xs font-semibold text-danger-600 transition-colors hover:bg-danger-100"
              >
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Info Hewan Hilang</span>
              </button>
            </div>
          </div>

          {/* Filter Bar Pencarian, Kota & Kategori */}
          <div className="space-y-3 rounded-2xl border border-line bg-white p-3.5 shadow-xs">
            <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_185px]">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Cari cerita, @handle, atau topik anabul…"
                  className="h-10 w-full rounded-xl border border-line bg-paper/45 pl-9 pr-3 text-sm text-ink placeholder:text-ink-mute focus:border-forest-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div className="relative">
                <MapPin
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={cityInput}
                  onChange={(e) => setCityInput(e.target.value)}
                  placeholder="Filter kota…"
                  className="h-10 w-full rounded-xl border border-line bg-paper/45 pl-9 pr-3 text-sm text-ink placeholder:text-ink-mute focus:border-forest-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {(feedMode === 'for_you' || feedMode === 'following') && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('')}
                  className={cn(
                    'shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                    categoryFilter === ''
                      ? 'bg-ink text-white'
                      : 'bg-paper text-ink-soft hover:bg-paper-deep hover:text-ink',
                  )}
                >
                  Semua Kategori
                </button>
                {COMMUNITY_CATEGORY_LIST.map((cat) => {
                  const active = categoryFilter === cat.code;
                  return (
                    <button
                      key={cat.code}
                      type="button"
                      onClick={() => setCategoryFilter(active ? '' : cat.code)}
                      className={cn(
                        'inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                        active
                          ? cat.activeClass
                          : 'bg-paper text-ink-soft hover:bg-paper-deep hover:text-ink',
                      )}
                    >
                      <span>{cat.emoji}</span>
                      <span>{cat.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Chip filter #hashtag aktif + tombol reset */}
            {(activeTag || hasActiveFilters) && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/80 pt-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  {activeTag && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-clay-50 px-2.5 py-1 font-semibold text-clay-600 ring-1 ring-inset ring-orange-200">
                      <Hash className="h-3 w-3" aria-hidden="true" />
                      <span>{activeTag}</span>
                      <button
                        type="button"
                        onClick={() => setActiveTag('')}
                        aria-label="Hapus filter tagar"
                        className="ml-0.5 rounded-full hover:bg-orange-200/70"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  )}
                  <span className="text-ink-mute">{activeTabMeta.description}</span>
                </div>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter('');
                      setActiveTag('');
                      setSearchInput('');
                      setCityInput('');
                    }}
                    className="font-semibold text-forest-700 hover:underline"
                  >
                    Reset Filter
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Daftar Postingan */}
          {needsAuthForTab ? (
            <EmptyState
              framed
              icon={<LogIn className="h-5 w-5" aria-hidden="true" />}
              title={
                feedMode === 'following'
                  ? 'Masuk untuk melihat linimasa Mengikuti'
                  : 'Masuk untuk melihat postingan Tersimpan'
              }
              description={
                feedMode === 'following'
                  ? 'Ikuti dokter hewan, klinik favorit, dan sesama pemilik anabul untuk melihat kabar mereka di sini.'
                  : 'Simpan tips perawatan dan jawaban dokter favorit agar mudah dibaca kembali kapan saja.'
              }
              action={
                <Link
                  href="/auth/login?next=/community"
                  className="inline-flex h-10 items-center justify-center rounded-lg bg-forest-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-forest-800"
                >
                  Masuk ke Pawsnora
                </Link>
              }
            />
          ) : feedQuery.isLoading ? (
            <div className="space-y-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="space-y-3 rounded-2xl border border-line bg-white p-5">
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-11 w-11 rounded-full" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-44" />
                      <Skeleton className="h-3 w-28" />
                    </div>
                  </div>
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-52 w-full rounded-xl" />
                </div>
              ))}
            </div>
          ) : feedQuery.isError ? (
            <ErrorState error={feedQuery.error} onRetry={() => void feedQuery.refetch()} />
          ) : displayedPosts.length === 0 ? (
            <EmptyState
              framed
              icon={<PawPrint className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada postingan pada filter ini"
              description={
                hasActiveFilters
                  ? 'Coba ubah kata kunci pencarian, kota, atau kategori agar lebih banyak cerita anabul muncul.'
                  : 'Jadilah yang pertama membagikan momen seru anabul atau mengajukan pertanyaan di Komunitas Pawsnora!'
              }
              action={
                <>
                  {hasActiveFilters && (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setCategoryFilter('');
                        setActiveTag('');
                        setSearchInput('');
                        setCityInput('');
                      }}
                    >
                      Lihat Semua Postingan
                    </Button>
                  )}
                  <Button variant="primary" onClick={() => openNewComposer()}>
                    Buat Postingan Pertama
                  </Button>
                </>
              }
            />
          ) : (
            <div className="space-y-4">
              {displayedPosts.map((post) => (
                <CommunityPostCard
                  key={post.id}
                  post={post}
                  isAuthenticated={isAuthenticated}
                  onHashtagClick={(tag) => setActiveTag(tag)}
                  onOpenComments={(p) => setCommentsPost(p)}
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
                    isLoadingMore: feedQuery.isFetching && pagination.page > 1,
                    onLoadMore: () => pagination.setPage(pagination.page + 1),
                  }}
                />
              </div>
            </div>
          )}
        </section>

        {/* KOLOM KANAN: Trending #Hashtag, Etika Komunitas & Tautan Cepat */}
        <aside className="hidden space-y-4 xl:block">
          <div className="space-y-4 xl:sticky xl:top-20">
            {/* Trending #Hashtag */}
            <div className="rounded-2xl border border-line bg-white p-4 shadow-xs">
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-clay-600" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-ink">
                  Topik Hangat #Hashtag
                </h2>
              </div>

              {trendingQuery.isLoading ? (
                <div className="mt-3 space-y-2">
                  <Skeleton className="h-8 w-full rounded-lg" />
                  <Skeleton className="h-8 w-5/6 rounded-lg" />
                  <Skeleton className="h-8 w-4/5 rounded-lg" />
                </div>
              ) : (trendingQuery.data ?? []).length === 0 ? (
                <p className="mt-2.5 text-xs leading-relaxed text-ink-mute">
                  Gunakan <strong className="text-clay-600">#hashtag</strong> di postingan Anda
                  seperti <span className="font-medium text-ink">#kucinglucu</span> atau{' '}
                  <span className="font-medium text-ink">#tanyadokter</span> agar muncul di sini.
                </p>
              ) : (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(trendingQuery.data ?? []).map((item) => {
                    const active = activeTag === item.tag;
                    return (
                      <button
                        key={item.tag}
                        type="button"
                        onClick={() => setActiveTag(active ? '' : item.tag)}
                        className={cn(
                          'touch-press inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors',
                          active
                            ? 'border-clay-600 bg-clay-600 text-white'
                            : 'border-line bg-paper/65 text-ink hover:border-clay-500/50 hover:bg-clay-50 hover:text-clay-600',
                        )}
                      >
                        <span>#{item.tag}</span>
                        <span
                          className={cn(
                            'text-[10px] tabular-nums',
                            active ? 'text-white/85' : 'text-ink-mute',
                          )}
                        >
                          {item.posts_count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Etika Komunitas Pawsnora */}
            <div className="rounded-2xl border border-forest-200/80 bg-forest-50/55 p-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-forest-700" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-forest-950">
                  Etika Komunitas Pawsnora
                </h2>
              </div>
              <ul className="mt-3 space-y-2.5">
                {COMMUNITY_ETHICS_GUIDELINES.map((item) => (
                  <li key={item.title} className="text-xs leading-relaxed">
                    <p className="font-semibold text-forest-900">{item.title}</p>
                    <p className="text-ink-soft">{item.detail}</p>
                  </li>
                ))}
              </ul>
            </div>

            {/* Tautan Cepat Ekosistem Pawsnora */}
            <div className="rounded-2xl border border-line bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                Jelajahi Ekosistem Pawsnora
              </p>
              <div className="mt-2.5 space-y-1.5">
                <Link
                  href="/guides"
                  className="flex items-center gap-2.5 rounded-xl border border-line/80 bg-paper/45 px-3 py-2.5 text-xs font-semibold text-ink transition-colors hover:border-forest-300 hover:bg-forest-50/60"
                >
                  <BookOpen className="h-4 w-4 text-forest-700" aria-hidden="true" />
                  <span>Panduan Perawatan & Vaksinasi</span>
                </Link>
                <Link
                  href="/discover"
                  className="flex items-center gap-2.5 rounded-xl border border-line/80 bg-paper/45 px-3 py-2.5 text-xs font-semibold text-ink transition-colors hover:border-forest-300 hover:bg-forest-50/60"
                >
                  <Compass className="h-4 w-4 text-clay-600" aria-hidden="true" />
                  <span>Cari Klinik, Grooming & Petshop</span>
                </Link>
                <Link
                  href="/emergency"
                  className="flex items-center gap-2.5 rounded-xl border border-danger-100 bg-danger-50/55 px-3 py-2.5 text-xs font-semibold text-danger-600 transition-colors hover:bg-danger-50"
                >
                  <Home className="h-4 w-4" aria-hidden="true" />
                  <span>Direktori IGD Hewan 24 Jam</span>
                </Link>
              </div>
            </div>
          </div>
        </aside>
      </main>

      {/* Drawers & Modals */}
      <CommunityComposerDrawer
        open={composerOpen}
        onClose={() => {
          setComposerOpen(false);
          setRepostTarget(null);
          setEditTarget(null);
        }}
        repostOf={repostTarget}
        editPost={editTarget}
        initialCategory={composerCategory}
        initialPollOpen={composerPollOpen}
      />

      <CommunityCommentsDrawer
        open={Boolean(commentsPost)}
        post={commentsPost}
        isAuthenticated={isAuthenticated}
        onClose={() => setCommentsPost(null)}
        onHashtagClick={(tag) => setActiveTag(tag)}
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

      <CommunityNotificationsDrawer
        open={notificationsOpen}
        isAuthenticated={isAuthenticated}
        onClose={() => setNotificationsOpen(false)}
      />
    </div>
  );
}
