'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Monitor, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useBranchRealtime } from '@/hooks/use-branch-realtime';
import { ApiClientError, apiRequest, setActiveWorkspaceContext } from '@/lib/api-client';
import type { MyOrganizationSummary } from '@/components/workspace-shell.types';
import {
  buildQueueTvSnapshotMap,
  detectQueueTvAnnouncements,
  queueTvAudioEngine,
  type QueueTicketAudioSnapshot,
  type QueueTvAnnouncementEvent,
} from './queue-tv-audio';
import { QueueTvDisplay } from './queue-tv-display';
import type { QueueTicketItem } from './scheduling.types';
import { getLocalIsoDate } from './scheduling.utils';

export function QueueTvPageClient({ orgSlug }: { orgSlug: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const queryBranchCode = searchParams.get('branch');
  const initialService = searchParams.get('service') ?? '';
  const queryDate = searchParams.get('date');

  const [serviceFilter, setServiceFilter] = useState(initialService);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [recentAnnouncement, setRecentAnnouncement] = useState<QueueTvAnnouncementEvent | null>(
    null,
  );
  const prevSnapshotRef = useRef<Map<string, QueueTicketAudioSnapshot>>(new Map());
  const clearBannerTimerRef = useRef<number | null>(null);

  const orgsQuery = useQuery({
    queryKey: ['me', 'organizations'],
    queryFn: async () => (await apiRequest<MyOrganizationSummary[]>('/me/organizations')).data,
    retry: (count, err) => !(err instanceof ApiClientError && err.isUnauthenticated) && count < 2,
  });

  useEffect(() => {
    if (orgsQuery.error instanceof ApiClientError && orgsQuery.error.isUnauthenticated) {
      queryClient.clear();
      router.replace(
        `/auth/login?next=${encodeURIComponent(`/org/${orgSlug}/queues/tv${queryBranchCode ? `?branch=${queryBranchCode}` : ''}`)}`,
      );
    }
  }, [orgsQuery.error, orgSlug, queryBranchCode, queryClient, router]);

  const activeOrg = orgsQuery.data?.find((o) => o.slug === orgSlug);
  const activeBranch = activeOrg
    ? (activeOrg.branches.find((b) => b.code === queryBranchCode) ?? activeOrg.branches[0])
    : undefined;
  const orgId = activeOrg?.organization_id;
  const branchId = activeBranch?.id;
  const timeZone = activeOrg?.timezone || 'Asia/Jakarta';
  const queueDate = queryDate || getLocalIsoDate(new Date(), timeZone);

  const effectivePermissions =
    (activeBranch?.id ? activeOrg?.permissions_by_branch?.[activeBranch.id] : undefined) ??
    activeOrg?.org_wide_permissions ??
    activeOrg?.permissions ??
    [];
  const canReadQueues = effectivePermissions.includes('scheduling.appointment.read');

  useEffect(() => {
    setActiveWorkspaceContext(orgId ?? null, branchId);
    return () => setActiveWorkspaceContext(null, null);
  }, [orgId, branchId]);

  // Sinkronisasi Real-Time SSE (instant begitu resepsionis klik Panggil/Selesai di Monitor 1)
  useBranchRealtime(orgId, branchId);

  const queuesQuery = useQuery({
    queryKey: ['queues', orgId, branchId, 'tv-display', queueDate, serviceFilter],
    enabled: Boolean(orgId && branchId && canReadQueues),
    refetchInterval: 5_000,
    queryFn: async () => {
      const qs = new URLSearchParams({
        queue_date: queueDate,
        page: '1',
        page_size: '100',
      });
      if (serviceFilter) qs.set('service_type', serviceFilter);
      const res = await apiRequest<{ items: QueueTicketItem[] }>(`/queues?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
      return res.data.items ?? [];
    },
  });

  const items = useMemo(() => queuesQuery.data ?? [], [queuesQuery.data]);

  const activeTickets = useMemo(
    () =>
      items
        .filter((t) => t.status === 'CALLED' || t.status === 'IN_SERVICE')
        .sort((a, b) => {
          if (a.status !== b.status) return a.status === 'CALLED' ? -1 : 1;
          const aTime = new Date(a.called_at ?? a.created_at).getTime();
          const bTime = new Date(b.called_at ?? b.created_at).getTime();
          return bTime - aTime;
        }),
    [items],
  );

  const upcomingTickets = useMemo(
    () =>
      items
        .filter((t) => t.status === 'WAITING')
        .sort((a, b) => {
          if (b.priority !== a.priority) return b.priority - a.priority;
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        }),
    [items],
  );

  // Deteksi perubahan antrean (CALLED / RECALL / COMPLETED -> PREPARE_NEXT) & bunyikan audio
  useEffect(() => {
    if (!queuesQuery.data) return;
    const events = detectQueueTvAnnouncements(prevSnapshotRef.current, queuesQuery.data);
    prevSnapshotRef.current = buildQueueTvSnapshotMap(queuesQuery.data);

    if (events.length > 0) {
      const latest = events[events.length - 1]!;
      setRecentAnnouncement(latest);
      if (clearBannerTimerRef.current) {
        window.clearTimeout(clearBannerTimerRef.current);
      }
      clearBannerTimerRef.current = window.setTimeout(() => {
        setRecentAnnouncement(null);
      }, 14_000);

      if (audioEnabled) {
        queueTvAudioEngine.enqueue(events, true);
      }
    }
  }, [queuesQuery.data, audioEnabled]);

  useEffect(() => {
    return () => {
      if (clearBannerTimerRef.current) {
        window.clearTimeout(clearBannerTimerRef.current);
      }
      queueTvAudioEngine.clear();
    };
  }, []);

  function handleToggleAudio() {
    if (audioEnabled) {
      queueTvAudioEngine.clear();
      setAudioEnabled(false);
      return;
    }
    setAudioEnabled(true);
    void queueTvAudioEngine.unlock();
  }

  function handleTestAudio() {
    const sample = activeTickets[0] ?? upcomingTickets[0];
    const sampleEvent: QueueTvAnnouncementEvent = {
      kind: 'CALL',
      ticketId: sample?.id ?? 'test',
      ticketNumber: sample?.ticket_number ?? 'A-001',
      petName: sample?.pet_name ?? 'Mochi',
      serviceLabel: 'Klinis Dokter Hewan',
      bannerTitle: `Tes Suara · ${sample?.ticket_number ?? 'A-001'}`,
      bannerSubtitle: 'Sistem audio panggilan ruang tunggu siap digunakan',
      spokenText: `Tes suara berhasil. Nomor antrean ${sample?.ticket_number ?? 'A kosong satu'}, silakan menuju loket Klinis Dokter Hewan.`,
    };
    setRecentAnnouncement(sampleEvent);
    queueTvAudioEngine.enqueue([sampleEvent], true);
    if (clearBannerTimerRef.current) window.clearTimeout(clearBannerTimerRef.current);
    clearBannerTimerRef.current = window.setTimeout(() => setRecentAnnouncement(null), 8_000);
  }

  if (orgsQuery.isLoading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#0d2219] text-emerald-100">
        <Monitor className="h-10 w-10 animate-pulse text-emerald-300" aria-hidden="true" />
        <p className="text-sm font-medium">Menyiapkan Layar TV Ruang Tunggu…</p>
      </div>
    );
  }

  if (!activeOrg || !canReadQueues) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#0d2219] px-6 text-center text-white">
        <ShieldAlert className="h-10 w-10 text-amber-300" aria-hidden="true" />
        <h1 className="font-display text-2xl font-semibold">
          Akses Layar TV Ruang Tunggu Tidak Tersedia
        </h1>
        <p className="max-w-md text-sm text-emerald-100/75">
          Pastikan Anda masuk menggunakan akun staf cabang yang memiliki izin melihat antrean
          (`scheduling.appointment.read`).
        </p>
        <Link
          href={`/org/${orgSlug}/queues`}
          className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-[#091812] hover:bg-emerald-400"
        >
          Kembali ke Papan Antrean
        </Link>
      </div>
    );
  }

  return (
    <QueueTvDisplay
      open
      standalone
      orgName={activeOrg.name}
      branchName={activeBranch?.name}
      timeZone={timeZone}
      serviceFilter={serviceFilter}
      onServiceFilterChange={(next) => {
        prevSnapshotRef.current = new Map();
        setServiceFilter(next);
      }}
      activeTickets={activeTickets}
      upcomingTickets={upcomingTickets}
      audioEnabled={audioEnabled}
      onToggleAudio={() => void handleToggleAudio()}
      onTestAudio={handleTestAudio}
      recentAnnouncement={recentAnnouncement}
      isLiveConnected={!queuesQuery.isError}
    />
  );
}
