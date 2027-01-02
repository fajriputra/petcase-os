'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarCheck2,
  CalendarPlus,
  Check,
  Copy,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Unlink,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Alert, Skeleton } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type {
  CalendarConnectionStatus,
  CalendarGoogleConnectUrlResponse,
  CalendarSyncPanelProps,
} from './calendar-sync-panel.types';

/**
 * Panel integrasi kalender universal (Tahap 1: Feed .ics + Subscribe Google/Apple/Outlook + Email Invite)
 * sekaligus siap aktif untuk Google Calendar API Real-Time OAuth (Tahap 2).
 */
export function CalendarSyncPanel({ audience, returnPath }: CalendarSyncPanelProps) {
  const qc = useQueryClient();
  const [copied, setCopied] = useState(false);
  const [confirmRotateFeed, setConfirmRotateFeed] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const connQuery = useQuery({
    queryKey: ['calendar', 'connection'],
    staleTime: 60_000,
    queryFn: async () => (await apiRequest<CalendarConnectionStatus>('/calendar/connection')).data,
  });

  const rotateFeedMutation = useMutation({
    mutationFn: () => apiRequest<CalendarConnectionStatus>('/calendar/feed/rotate', { method: 'POST' }),
    onSuccess: (res) => {
      setConfirmRotateFeed(false);
      qc.setQueryData(['calendar', 'connection'], res.data);
      toast.success('Tautan feed kalender rahasia berhasil dirotasi. Langganan lama otomatis dicabut.');
    },
    onError: (err) => {
      setConfirmRotateFeed(false);
      toast.error(describeApiError(err, 'Gagal merotasi tautan feed kalender.'));
    },
  });

  const connectGoogleMutation = useMutation({
    mutationFn: async () => {
      const qs = returnPath ? `?return_path=${encodeURIComponent(returnPath)}` : '';
      return (await apiRequest<CalendarGoogleConnectUrlResponse>(`/calendar/google/url${qs}`)).data;
    },
    onSuccess: (res) => {
      if (res.authorization_url) {
        window.location.href = res.authorization_url;
        return;
      }
      toast.info(res.message ?? 'Sinkronisasi real-time Google Calendar belum diaktifkan.');
    },
    onError: (err) =>
      toast.error(describeApiError(err, 'Gagal memulai koneksi Google Calendar.')),
  });

  const toggleSyncMutation = useMutation({
    mutationFn: (nextEnabled: boolean) =>
      apiRequest<CalendarConnectionStatus>('/calendar/google/settings', {
        method: 'PATCH',
        body: { sync_enabled: nextEnabled },
      }),
    onSuccess: (res) => {
      qc.setQueryData(['calendar', 'connection'], res.data);
      toast.success(
        res.data.sync_enabled
          ? 'Sinkronisasi otomatis Google Calendar diaktifkan.'
          : 'Sinkronisasi otomatis Google Calendar dijeda.',
      );
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memperbarui setelan sinkronisasi.')),
  });

  const disconnectGoogleMutation = useMutation({
    mutationFn: () => apiRequest('/calendar/google', { method: 'DELETE' }),
    onSuccess: () => {
      setConfirmDisconnect(false);
      toast.success('Koneksi Google Calendar berhasil diputus.');
      void qc.invalidateQueries({ queryKey: ['calendar', 'connection'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memutus koneksi Google Calendar.')),
  });

  const scopeLabel =
    audience === 'staff'
      ? 'Janji temu pasien, penugasan grooming, dan jadwal tim operasi Anda.'
      : 'Janji temu klinik, jadwal grooming, check-in/out pet hotel, booster vaksin, dan operasi anabul Anda.';

  async function handleCopyFeedUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success('URL feed kalender (.ics) disalin ke papan klip.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Tidak dapat menyalin otomatis. Silakan salin URL secara manual.');
    }
  }

  return (
    <div id="sinkron-kalender">
      <Panel
        title="Sinkronisasi Kalender (Google Calendar, Apple Calendar & Outlook)"
        description={`Tarik otomatis jadwal Anda ke kalender HP/laptop. Mencakup: ${scopeLabel}`}
      >
        {connQuery.isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : connQuery.isError || !connQuery.data ? (
          <Alert>Gagal memuat konfigurasi kalender Anda. Silakan muat ulang halaman.</Alert>
        ) : (
          <div className="space-y-4">
            {/* Tahap 1: Langganan Feed Kalender Universal (.ics / webcal) — AKTIF SEKARANG */}
            <div className="rounded-xl border border-forest-200 bg-forest-50/45 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarCheck2 className="h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
                  <p className="text-sm font-semibold text-ink">
                    Langganan Kalender Otomatis
                  </p>
                </div>
                <Badge tone="ok">Aktif Sekarang</Badge>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">
                Klik sekali untuk berlangganan di Google Calendar, Apple Calendar (iPhone/Mac), atau
                Outlook. Setiap jadwal baru, perubahan jam, maupun pembatalan ikut tersinkron
                berkala — plus undangan kalender otomatis dikirim ke email Anda dengan pengingat
                H-24 jam &amp; H-1 jam.
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <a
                  href={connQuery.data.google_subscribe_url}
                  target="_blank"
                  rel="noreferrer"
                  className="touch-press inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-xs font-semibold text-white hover:bg-forest-800"
                >
                  <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Langganan Google Calendar</span>
                  <ExternalLink className="h-3 w-3 opacity-80" aria-hidden="true" />
                </a>
                <a
                  href={connQuery.data.webcal_url}
                  className="touch-press inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3.5 text-xs font-medium text-ink hover:bg-paper-deep"
                >
                  <CalendarCheck2 className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                  <span>Apple Calendar / Outlook</span>
                </a>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  iconLeft={
                    copied ? (
                      <Check className="h-3.5 w-3.5 text-forest-700" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )
                  }
                  onClick={() => void handleCopyFeedUrl(connQuery.data!.feed_url)}
                >
                  {copied ? 'Tersalin' : 'Salin URL .ics'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  loading={rotateFeedMutation.isPending}
                  iconLeft={<RefreshCw className="h-3.5 w-3.5" />}
                  onClick={() => setConfirmRotateFeed(true)}
                >
                  Rotasi Tautan
                </Button>
              </div>

              <div className="mt-3 rounded-lg border border-line bg-white/90 px-3 py-2">
                <p className="text-[11px] font-medium text-ink-mute">
                  Tautan feed privat (jangan dibagikan ke orang lain):
                </p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-ink-soft">
                  {connQuery.data.feed_url}
                </p>
              </div>
            </div>

            {/* Tahap 2: Koneksi Real-Time Google Calendar API (OAuth 2.0) */}
            <div className="rounded-xl border border-line bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
                  <p className="text-sm font-semibold text-ink">
                    Sinkronisasi Instan Google Calendar (Real-Time)
                  </p>
                </div>
                {connQuery.data.google_connected ? (
                  <Badge tone="ok">Terhubung</Badge>
                ) : connQuery.data.google_sync_feature_enabled &&
                  connQuery.data.google_oauth_configured ? (
                  <Badge tone="forest">Tersedia</Badge>
                ) : (
                  <Badge tone="neutral">Segera Hadir</Badge>
                )}
              </div>

              {connQuery.data.google_connected ? (
                <div className="mt-2.5 space-y-2.5">
                  <p className="text-xs text-ink-soft">
                    Akun Google terhubung:{' '}
                    <strong className="font-mono text-ink">
                      {connQuery.data.google_email ?? 'Akun Google'}
                    </strong>
                    {connQuery.data.last_synced_at
                      ? ` · Terakhir sinkron ${formatDateTime(connQuery.data.last_synced_at)}`
                      : ''}
                  </p>
                  {connQuery.data.last_sync_error && (
                    <Alert tone="warn">{connQuery.data.last_sync_error}</Alert>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={connQuery.data.sync_enabled ? 'secondary' : 'primary'}
                      loading={toggleSyncMutation.isPending}
                      onClick={() => toggleSyncMutation.mutate(!connQuery.data!.sync_enabled)}
                    >
                      {connQuery.data.sync_enabled
                        ? 'Jeda Sinkronisasi Otomatis'
                        : 'Aktifkan Sinkronisasi Otomatis'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      loading={disconnectGoogleMutation.isPending}
                      iconLeft={<Unlink className="h-3.5 w-3.5 text-danger-600" />}
                      onClick={() => setConfirmDisconnect(true)}
                    >
                      Putuskan Google Calendar
                    </Button>
                  </div>
                </div>
              ) : connQuery.data.google_sync_feature_enabled &&
                connQuery.data.google_oauth_configured ? (
                <div className="mt-2.5 space-y-2.5">
                  <p className="text-xs leading-relaxed text-ink-soft">
                    Hubungkan akun Google Anda agar setiap jadwal baru, perubahan jam, atau
                    pembatalan langsung masuk ke Google Calendar dalam hitungan detik beserta alarm
                    H-24 jam &amp; H-1 jam.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    loading={connectGoogleMutation.isPending}
                    iconLeft={<CalendarPlus className="h-3.5 w-3.5" />}
                    onClick={() => connectGoogleMutation.mutate()}
                  >
                    Hubungkan Google Calendar (Real-Time)
                  </Button>
                </div>
              ) : (
                <p className="mt-2 text-xs leading-relaxed text-ink-soft">
                  Sinkronisasi instan langsung ke Google Calendar sedang dalam tahap aktivasi.
                  Sementara ini, gunakan <strong>Langganan Kalender Otomatis</strong> di atas yang
                  sudah langsung bekerja di Google Calendar, Apple Calendar (iPhone), dan Outlook.
                </p>
              )}
            </div>
          </div>
        )}
      </Panel>

      <ConfirmDialog
        open={confirmRotateFeed}
        onCancel={() => {
          if (!rotateFeedMutation.isPending) setConfirmRotateFeed(false);
        }}
        onConfirm={() => rotateFeedMutation.mutate()}
        loading={rotateFeedMutation.isPending}
        tone="danger"
        title="Rotasi tautan feed kalender (.ics)?"
        description="URL feed .ics yang lama akan langsung dinonaktifkan dan tidak lagi memperbarui jadwal. Semua perangkat yang menggunakan tautan lama harus berlangganan ulang dengan tautan baru."
        confirmLabel="Ya, rotasi tautan"
      />

      <ConfirmDialog
        open={confirmDisconnect}
        onCancel={() => setConfirmDisconnect(false)}
        onConfirm={() => disconnectGoogleMutation.mutate()}
        loading={disconnectGoogleMutation.isPending}
        tone="danger"
        title="Putuskan koneksi Google Calendar?"
        description="Sinkronisasi real-time ke Google Calendar akan dihentikan. Anda tetap bisa menghubungkannya kembali kapan saja atau memakai langganan feed .ics."
        confirmLabel="Ya, putuskan koneksi"
      />
    </div>
  );
}
