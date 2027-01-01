'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  HeartHandshake,
  MessagesSquare,
  PenSquare,
  Plus,
  QrCode,
  ShieldCheck,
  UserCircle2,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { CommunityIdentitiesResponse } from '@/components/community/community.types';
import { PortalCheckinQrDrawer } from '@/components/portal/portal-checkin-qr-drawer';
import { PortalMergeSuggestionsBanner } from '@/components/portal/portal-merge-suggestions-banner';
import { PortalPersonalPetDrawer } from '@/components/portal/portal-personal-pet-drawer';
import {
  PortalPassportTabContent,
  PortalUnifiedPetsCardsList,
} from '@/components/portal/portal-pets-passport-section';
import { CalendarSyncPanel } from '@/components/shared/calendar-sync-panel';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import {
  usePetMergeSuggestions,
  usePortalUnifiedPassport,
  usePortalUnifiedPets,
} from '@/hooks/use-portal-personal-pets';
import { usePortalRealtime } from '@/hooks/use-portal-realtime';
import { apiRequest, hasBrowserSessionHint } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import type { PortalUnifiedPetItem } from '@/lib/portal-pets.types';
import { PortalArticlesTab } from './portal-articles-tab';
import { PortalChatTab } from './portal-chat-tab';
import { PortalLiveTab } from './portal-live-tab';
import { PortalMembershipCardsSection } from './portal-membership-cards-section';
import { PortalOrdersBookingsTab } from './portal-orders-bookings-tab';
import { PortalPhoneLinkPanel } from './portal-phone-link-panel';
import { PORTAL_TABS, type PortalTabId } from './portal.constants';
import type { PortalDashboardPayload, PortalMembershipCardItem } from './portal.types';

function resolvePortalTabFromParam(raw: string | null): PortalTabId {
  if (raw && PORTAL_TABS.some((t) => t.id === raw)) {
    return raw as PortalTabId;
  }
  return 'overview';
}

export function PortalAuthenticatedDashboard() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab');
  const [hasSession, setHasSession] = useState(false);
  const [tab, setTab] = useState<PortalTabId>(() => resolvePortalTabFromParam(tabParam));
  const [selectedPetId, setSelectedPetId] = useState<string>('');
  const [petDrawerOpen, setPetDrawerOpen] = useState(false);
  const [editingPet, setEditingPet] = useState<PortalUnifiedPetItem | null>(null);
  const [qrDrawerOpen, setQrDrawerOpen] = useState(false);
  const [qrInitialPetId, setQrInitialPetId] = useState<string | null>(null);

  useEffect(() => {
    setHasSession(hasBrowserSessionHint());
  }, []);

  useEffect(() => {
    if (tabParam && PORTAL_TABS.some((t) => t.id === tabParam)) {
      setTab(tabParam as PortalTabId);
    }
  }, [tabParam]);

  const dashQuery = useQuery({
    queryKey: ['portal', 'me', 'dashboard'],
    enabled: hasSession,
    retry: false,
    queryFn: async () => (await apiRequest<PortalDashboardPayload>('/portal/me/dashboard')).data,
  });

  const isAuthenticated = hasSession && !dashQuery.isError && Boolean(dashQuery.data);
  usePortalRealtime(isAuthenticated);

  const petsQuery = usePortalUnifiedPets(
    isAuthenticated && (tab === 'passport' || tab === 'overview' || tab === 'articles' || qrDrawerOpen),
  );

  const mergeSuggestionsQuery = usePetMergeSuggestions(
    isAuthenticated && (tab === 'overview' || tab === 'passport'),
  );

  const membershipCardsQuery = useQuery({
    queryKey: ['portal', 'me', 'membership-cards'],
    enabled: isAuthenticated && tab === 'overview',
    queryFn: async () =>
      (await apiRequest<PortalMembershipCardItem[]>('/portal/me/membership-cards')).data,
  });

  const communityIdentityQuery = useQuery<CommunityIdentitiesResponse>({
    queryKey: ['community', 'me', 'identities'],
    enabled: isAuthenticated && tab === 'overview',
    retry: false,
    staleTime: 5 * 60_000,
    queryFn: async () =>
      (await apiRequest<CommunityIdentitiesResponse>('/community/me/identities')).data,
  });

  const communityHandle = communityIdentityQuery.data?.user_handle?.trim() || null;
  const communityProfileHref = communityHandle
    ? `/community/u/${encodeURIComponent(communityHandle)}`
    : '/community';

  const unifiedPets = petsQuery.data ?? [];
  const activePet =
    unifiedPets.find((p) => p.id === selectedPetId) ?? unifiedPets[0] ?? null;
  const activePetId = activePet?.id ?? '';

  const passportQuery = usePortalUnifiedPassport(activePet, isAuthenticated && tab === 'passport');

  if (hasSession && dashQuery.isLoading) return <Skeleton className="h-36 w-full" />;

  if (!isAuthenticated) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-forest-700/20 bg-forest-50/55 p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest-700 text-white">
            <HeartHandshake className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-base font-semibold text-ink">
              Masuk ke Akun Pemilik Hewan (Portal Anabul Penuh)
            </p>
            <p className="mt-0.5 text-sm text-ink-soft">
              Akses Buku Vaksin Digital, progres grooming live, foto harian pet hotel, dan chat dua
              arah / Tele-Triage dokter hewan gratis 100%.
            </p>
          </div>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
          <Link
            href={
              tabParam === 'articles'
                ? `/auth/login?next=${encodeURIComponent('/portal?tab=articles')}`
                : '/auth/login'
            }
            className="touch-press inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg border border-line-strong bg-white px-4 text-sm font-medium text-ink hover:bg-paper-deep"
          >
            Masuk Akun
          </Link>
          <Link
            href="/auth/register?type=pet_parent"
            className="touch-press inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-white hover:bg-forest-800"
          >
            Daftar Akun Gratis
          </Link>
        </div>
      </div>
    );
  }

  const dash = dashQuery.data!;
  const isPhoneVerified = Boolean(dash.profile.phone_verified_at && dash.profile.phone);

  return (
    <section className="space-y-5 overflow-hidden rounded-2xl border border-forest-700/20 bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div className="min-w-0">
          <p className="font-mono text-xs uppercase tracking-[0.1em] text-forest-700">
            Portal Anabul Terautentikasi
          </p>
          <h2 className="mt-1 break-words font-display text-xl text-ink sm:text-2xl">
            Halo, {dash.profile.full_name}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-soft">
            <span className="break-all">
              {dash.profile.email} {dash.profile.phone ? `· ${dash.profile.phone}` : ''}
            </span>
            {isPhoneVerified && (
              <Badge tone="ok">
                <ShieldCheck className="mr-1 h-3 w-3" aria-hidden="true" />
                Nomor Terverifikasi
              </Badge>
            )}
          </div>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <div className="flex flex-wrap gap-2">
            <Badge tone="forest">{dash.summary.pets_count} Anabul</Badge>
            <Badge tone="ok">{dash.summary.linked_clinics_count} Klinik Terhubung</Badge>
            <Badge tone="warn">{dash.summary.unread_chat_count} Chat Belum Dibaca</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              iconLeft={<QrCode className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => {
                setQrInitialPetId(null);
                setQrDrawerOpen(true);
              }}
            >
              QR Check-In Klinik
            </Button>
            <Button
              type="button"
              size="sm"
              iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => {
                setEditingPet(null);
                setPetDrawerOpen(true);
              }}
            >
              Tambah Anabul
            </Button>
          </div>
        </div>
      </div>

      {/* Tab Navigasi Portal */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
        {PORTAL_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'shrink-0 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors',
              tab === t.id
                ? 'border-forest-700 bg-forest-700 text-white'
                : 'border-line bg-paper/45 text-ink-soft hover:text-ink',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-4">
          <PortalMergeSuggestionsBanner suggestions={mergeSuggestionsQuery.data ?? []} />
          <PortalMembershipCardsSection cards={membershipCardsQuery.data ?? []} />
          <div className="flex flex-col gap-4 rounded-xl border border-forest-700/20 bg-gradient-to-r from-forest-50/75 via-paper/80 to-amber-50/45 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest-700 text-white shadow-2xs">
                <MessagesSquare className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-ink">
                    Komunitas &amp; Profil Sosial Anabul
                  </h3>
                  {communityHandle && (
                    <Badge tone="forest" className="font-mono">
                      <span>@{communityHandle}</span>
                    </Badge>
                  )}
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">
                  Bagikan momen foto &amp; video anabul, diskusi dengan dokter hewan, pantau info
                  hewan hilang &amp; adopsi, atau tulis artikel pengalaman merawat anabul.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
              <Link
                href="/community"
                className="touch-press inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-forest-800"
              >
                <MessagesSquare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Buka Feed Komunitas</span>
              </Link>
              <Link
                href={communityProfileHref}
                className="touch-press inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3.5 text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
              >
                <UserCircle2 className="h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
                <span>Profil Komunitas Saya</span>
                <ArrowUpRight className="h-3 w-3 shrink-0 text-ink-mute" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={() => setTab('articles')}
                className="touch-press inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-forest-700/25 bg-white px-3.5 text-xs font-medium text-forest-800 transition-colors hover:bg-forest-50"
              >
                <PenSquare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Tulis Artikel</span>
              </button>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <PortalPhoneLinkPanel
              profileEmail={dash.profile.email}
              savedPhone={dash.profile.phone}
              phoneVerifiedAt={dash.profile.phone_verified_at}
            />
            <Panel
              title="Anabul Terdaftar"
              actions={
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => {
                    setEditingPet(null);
                    setPetDrawerOpen(true);
                  }}
                >
                  Tambah
                </Button>
              }
            >
              <PortalUnifiedPetsCardsList
                pets={unifiedPets}
                onOpenPassport={(petId) => {
                  setSelectedPetId(petId);
                  setTab('passport');
                }}
                onEditPersonalPet={(pet) => {
                  setEditingPet(pet);
                  setPetDrawerOpen(true);
                }}
                onCreatePersonalPet={() => {
                  setEditingPet(null);
                  setPetDrawerOpen(true);
                }}
                onOpenCheckinQr={(userPetId) => {
                  setQrInitialPetId(userPetId ?? null);
                  setQrDrawerOpen(true);
                }}
              />
            </Panel>
          </div>
          <CalendarSyncPanel audience="pet_parent" returnPath="/portal" />
        </div>
      )}

      {tab === 'passport' && (
        <PortalPassportTabContent
          pets={unifiedPets}
          activePet={activePet}
          activePetId={activePetId}
          onSelectPetId={setSelectedPetId}
          passport={passportQuery.data}
          passportLoading={passportQuery.isLoading}
          mergeSuggestions={mergeSuggestionsQuery.data ?? []}
          onCreatePersonalPet={() => {
            setEditingPet(null);
            setPetDrawerOpen(true);
          }}
          onEditPersonalPet={(pet) => {
            setEditingPet(pet);
            setPetDrawerOpen(true);
          }}
          onOpenCheckinQr={(userPetId) => {
            setQrInitialPetId(userPetId ?? null);
            setQrDrawerOpen(true);
          }}
        />
      )}

      {tab === 'orders' && <PortalOrdersBookingsTab enabled={isAuthenticated} />}
      {tab === 'live' && <PortalLiveTab enabled={isAuthenticated} />}
      {tab === 'chat' && <PortalChatTab enabled={isAuthenticated} />}
      {tab === 'articles' && (
        <PortalArticlesTab
          enabled={isAuthenticated}
          emailVerified={Boolean(dash.profile.email_verified_at)}
          pets={unifiedPets}
        />
      )}

      <PortalPersonalPetDrawer
        open={petDrawerOpen}
        onClose={() => {
          setPetDrawerOpen(false);
          setEditingPet(null);
        }}
        editingPet={editingPet}
        onSaved={(saved) => {
          setSelectedPetId(saved.id);
        }}
      />

      <PortalCheckinQrDrawer
        open={qrDrawerOpen}
        onClose={() => setQrDrawerOpen(false)}
        pets={unifiedPets}
        initialSelectedUserPetId={qrInitialPetId}
      />
    </section>
  );
}
