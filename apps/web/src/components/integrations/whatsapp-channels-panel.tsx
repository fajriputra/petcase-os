'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, MessageSquare, Plug, Plus, QrCode, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { CheckboxField, Field, Input } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { QrCodeImage } from '@/components/ui/qr-code-image';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import type { WhatsappChannelItem } from './integrations.types';

interface WhatsappQrPairing {
  channel_id: string;
  session_name: string;
  mode: 'LIVE' | 'SANDBOX';
  connection_status: string;
  qr_code_text: string | null;
  qr_image_data_url: string | null;
  expires_at: string;
  instructions: string[];
}

interface WhatsappAntiBlockConfig {
  channel_id: string;
  max_messages_per_minute: number;
  random_delay_min_ms: number;
  random_delay_max_ms: number;
  daily_cap_per_number: number;
  quiet_hours_enabled: boolean;
  quiet_hours_start: number;
  quiet_hours_end: number;
}

export function WhatsappChannelsPanel({ orgId, orgSlug }: { orgId: string; orgSlug: string }) {
  const qc = useQueryClient();
  const [qrChannelId, setQrChannelId] = useState<string | null>(null);
  const [guardChannelId, setGuardChannelId] = useState<string | null>(null);
  const [maxPerMin, setMaxPerMin] = useState('15');
  const [delayMin, setDelayMin] = useState('2500');
  const [delayMax, setDelayMax] = useState('6500');
  const [dailyCap, setDailyCap] = useState('250');
  const [quietEnabled, setQuietEnabled] = useState(true);
  const [quietStart, setQuietStart] = useState('21');
  const [quietEnd, setQuietEnd] = useState('8');

  const waQuery = useQuery({
    queryKey: ['whatsapp-channels', orgId],
    queryFn: async () =>
      (await apiRequest<WhatsappChannelItem[]>('/integrations/whatsapp', { organizationId: orgId }))
        .data,
  });

  const qrQuery = useQuery({
    queryKey: ['whatsapp-qr', orgId, qrChannelId],
    enabled: Boolean(qrChannelId),
    queryFn: async () =>
      (
        await apiRequest<WhatsappQrPairing>(`/integrations/whatsapp/${qrChannelId}/qr`, {
          organizationId: orgId,
        })
      ).data,
  });

  const guardQuery = useQuery({
    queryKey: ['whatsapp-anti-block', orgId, guardChannelId],
    enabled: Boolean(guardChannelId),
    queryFn: async () =>
      (
        await apiRequest<WhatsappAntiBlockConfig>(
          `/integrations/whatsapp/${guardChannelId}/anti-block`,
          { organizationId: orgId },
        )
      ).data,
  });

  useEffect(() => {
    if (guardQuery.data) {
      setMaxPerMin(String(guardQuery.data.max_messages_per_minute));
      setDelayMin(String(guardQuery.data.random_delay_min_ms));
      setDelayMax(String(guardQuery.data.random_delay_max_ms));
      setDailyCap(String(guardQuery.data.daily_cap_per_number));
      setQuietEnabled(guardQuery.data.quiet_hours_enabled);
      setQuietStart(String(guardQuery.data.quiet_hours_start));
      setQuietEnd(String(guardQuery.data.quiet_hours_end));
    }
  }, [guardQuery.data]);

  const confirmQrMut = useMutation({
    mutationFn: (channelId: string) =>
      apiRequest(`/integrations/whatsapp/${channelId}/qr/confirm`, {
        method: 'POST',
        organizationId: orgId,
      }),
    onSuccess: () => {
      toast.success('Nomor WhatsApp berhasil tertaut dan aktif.');
      setQrChannelId(null);
      void qc.invalidateQueries({ queryKey: ['whatsapp-channels', orgId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal mengonfirmasi koneksi QR.')),
  });

  const saveGuardMut = useMutation({
    mutationFn: () =>
      apiRequest(`/integrations/whatsapp/${guardChannelId}/anti-block`, {
        method: 'PUT',
        organizationId: orgId,
        body: {
          max_messages_per_minute: Number(maxPerMin) || 15,
          random_delay_min_ms: Number(delayMin) || 2500,
          random_delay_max_ms: Number(delayMax) || 6500,
          daily_cap_per_number: Number(dailyCap) || 250,
          quiet_hours_enabled: quietEnabled,
          quiet_hours_start: Number(quietStart) || 21,
          quiet_hours_end: Number(quietEnd) || 8,
        },
      }),
    onSuccess: () => {
      toast.success('Pengaturan proteksi anti-blokir WhatsApp berhasil disimpan.');
      setGuardChannelId(null);
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menyimpan proteksi anti-blokir.')),
  });

  return (
    <div className="space-y-5">
      <Panel
        title="Nomor WhatsApp Bisnis (Cloud API & Scan QR)"
        description="Hubungkan nomor WhatsApp toko Anda sendiri melalui API resmi atau Scan QR, lengkap dengan proteksi jeda acak & jam tenang anti-blokir."
        actions={
          <Link
            href={`/org/${orgSlug}/settings/integrations/whatsapp/new`}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Tambah Nomor WA
          </Link>
        }
      >
        {!waQuery.isLoading && (waQuery.data ?? []).length === 0 ? (
          <EmptyState
            compact
            icon={<Plug className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada nomor WhatsApp terhubung"
            description="Tambahkan nomor WhatsApp bisnis agar pengingat pelanggan dapat dikirim otomatis."
          />
        ) : (
          <div className="space-y-2.5">
            {(waQuery.data ?? []).map((ch) => (
              <div
                key={ch.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white p-3.5"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
                    <MessageSquare className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-semibold text-ink">{ch.phone_number_display}</p>
                    <p className="text-xs text-ink-soft">
                      {ch.adapter_type === 'WHATSAPP_CLOUD_OFFICIAL'
                        ? 'WhatsApp Cloud Resmi'
                        : 'Gateway Scan QR / Kustom'}{' '}
                      · {ch.sender_identifier}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={ch.connection_status === 'CONNECTED' ? 'ok' : 'warn'}>
                    {ch.connection_status === 'CONNECTED' ? 'Terhubung' : 'Belum Terhubung'}
                  </Badge>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    iconLeft={<QrCode className="h-3.5 w-3.5" />}
                    onClick={() => setQrChannelId(ch.id)}
                  >
                    Scan QR
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    iconLeft={<ShieldCheck className="h-3.5 w-3.5" />}
                    onClick={() => setGuardChannelId(ch.id)}
                  >
                    Anti-Blokir
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {qrChannelId && qrQuery.data && (
        <Panel
          title={`Tautkan Perangkat via Scan QR (${qrQuery.data.mode})`}
          description={`Sesi: ${qrQuery.data.session_name}`}
          actions={
            <Button type="button" size="sm" variant="ghost" onClick={() => setQrChannelId(null)}>
              Tutup
            </Button>
          }
        >
          <div className="flex flex-wrap items-start gap-6">
            {qrQuery.data.qr_image_data_url ? (
              <img
                src={qrQuery.data.qr_image_data_url}
                alt="QR Tautkan WhatsApp"
                className="h-48 w-48 rounded-xl border border-line bg-white p-2"
              />
            ) : (
              <QrCodeImage
                value={qrQuery.data.qr_code_text ?? qrQuery.data.session_name}
                size={192}
                alt="QR Tautkan WhatsApp"
              />
            )}
            <div className="min-w-[240px] flex-1 space-y-3 text-sm">
              <ol className="list-decimal space-y-1.5 pl-4 text-xs text-ink-soft">
                {qrQuery.data.instructions.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  loading={confirmQrMut.isPending}
                  iconLeft={<CheckCircle2 className="h-3.5 w-3.5" />}
                  onClick={() => confirmQrMut.mutate(qrChannelId)}
                >
                  Konfirmasi Sudah Terpindai
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => void qrQuery.refetch()}
                >
                  Muat Ulang QR
                </Button>
              </div>
            </div>
          </div>
        </Panel>
      )}

      {guardChannelId && (
        <Panel
          title="Pengaturan Proteksi Anti-Blokir WhatsApp"
          description="Batasi laju pengiriman, aktifkan jeda acak antar pesan, dan terapkan jam tenang otomatis."
          actions={
            <Button type="button" size="sm" variant="ghost" onClick={() => setGuardChannelId(null)}>
              Tutup
            </Button>
          }
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Maks. Pesan / Menit" htmlFor="wa-mpm">
              <Input
                id="wa-mpm"
                type="number"
                value={maxPerMin}
                placeholder="15"
                onChange={(e) => setMaxPerMin(e.target.value)}
              />
            </Field>
            <Field label="Batas Harian / Nomor" htmlFor="wa-cap">
              <Input
                id="wa-cap"
                type="number"
                value={dailyCap}
                placeholder="250"
                onChange={(e) => setDailyCap(e.target.value)}
              />
            </Field>
            <Field label="Jeda Acak Min (ms)" htmlFor="wa-dmin">
              <Input
                id="wa-dmin"
                type="number"
                value={delayMin}
                placeholder="2500"
                onChange={(e) => setDelayMin(e.target.value)}
              />
            </Field>
            <Field label="Jeda Acak Maks (ms)" htmlFor="wa-dmax">
              <Input
                id="wa-dmax"
                type="number"
                value={delayMax}
                placeholder="6500"
                onChange={(e) => setDelayMax(e.target.value)}
              />
            </Field>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div className="flex items-center">
              <CheckboxField
                name="wa-quiet"
                label="Aktifkan Jam Tenang Otomatis"
                checked={quietEnabled}
                onChange={(e) => setQuietEnabled(e.target.checked)}
              />
            </div>
            <Field label="Mulai Jam Tenang (WIB)" htmlFor="wa-qs">
              <Input
                id="wa-qs"
                type="number"
                min="0"
                max="23"
                value={quietStart}
                placeholder="21"
                onChange={(e) => setQuietStart(e.target.value)}
              />
            </Field>
            <Field label="Selesai Jam Tenang (WIB)" htmlFor="wa-qe">
              <Input
                id="wa-qe"
                type="number"
                min="0"
                max="23"
                value={quietEnd}
                placeholder="8"
                onChange={(e) => setQuietEnd(e.target.value)}
              />
            </Field>
          </div>
          <div className="mt-4">
            <Button
              type="button"
              size="sm"
              loading={saveGuardMut.isPending}
              onClick={() => saveGuardMut.mutate()}
            >
              Simpan Proteksi Anti-Blokir
            </Button>
          </div>
        </Panel>
      )}
    </div>
  );
}
