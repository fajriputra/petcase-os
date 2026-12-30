'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Alert, ErrorState, Skeleton } from '@/components/ui/feedback';
import { CheckboxField, Field, Input, Select } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import { QUIET_HOUR_OPTIONS } from './integrations.constants';
import type { WhatsappAntiBlockConfig, WhatsappChannelItem } from './integrations.types';

const ANTIBLOCK_FORM_ID = 'whatsapp-antiblock-drawer-form';

function parseBoundedInt(raw: string, fallback: number): number {
  if (raw.trim() === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

export function WhatsappAntiblockDrawer({
  orgId,
  channel,
  onClose,
}: {
  orgId: string;
  channel: WhatsappChannelItem | null;
  onClose: () => void;
}) {
  const [maxPerMin, setMaxPerMin] = useState('15');
  const [delayMin, setDelayMin] = useState('2500');
  const [delayMax, setDelayMax] = useState('6500');
  const [dailyCap, setDailyCap] = useState('250');
  const [quietEnabled, setQuietEnabled] = useState(true);
  const [quietStart, setQuietStart] = useState('21');
  const [quietEnd, setQuietEnd] = useState('8');
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const guardQuery = useQuery({
    queryKey: ['whatsapp-anti-block', orgId, channel?.id ?? ''],
    enabled: Boolean(channel),
    queryFn: async () =>
      (
        await apiRequest<WhatsappAntiBlockConfig>(
          `/integrations/whatsapp/${channel!.id}/anti-block`,
          { organizationId: orgId },
        )
      ).data,
    retry: false,
  });

  useEffect(() => {
    if (!guardQuery.data) return;
    setMaxPerMin(String(guardQuery.data.max_messages_per_minute));
    setDelayMin(String(guardQuery.data.random_delay_min_ms));
    setDelayMax(String(guardQuery.data.random_delay_max_ms));
    setDailyCap(String(guardQuery.data.daily_cap_per_number));
    setQuietEnabled(guardQuery.data.quiet_hours_enabled);
    setQuietStart(String(guardQuery.data.quiet_hours_start));
    setQuietEnd(String(guardQuery.data.quiet_hours_end));
    setErrMsg(null);
  }, [guardQuery.data]);

  const saveMut = useMutation({
    mutationFn: (payload: Omit<WhatsappAntiBlockConfig, 'channel_id'>) =>
      apiRequest(`/integrations/whatsapp/${channel!.id}/anti-block`, {
        method: 'PUT',
        organizationId: orgId,
        body: payload,
      }),
    onSuccess: () => {
      toast.success('Pengaturan proteksi anti-blokir WhatsApp berhasil disimpan.');
      onClose();
    },
    onError: (err) => setErrMsg(describeApiError(err, 'Gagal menyimpan proteksi anti-blokir.')),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const mpm = parseBoundedInt(maxPerMin, 15);
    const dMin = parseBoundedInt(delayMin, 2500);
    const dMax = parseBoundedInt(delayMax, 6500);
    const cap = parseBoundedInt(dailyCap, 250);
    const qStart = parseBoundedInt(quietStart, 21);
    const qEnd = parseBoundedInt(quietEnd, 8);

    if (mpm < 1 || mpm > 60) {
      setErrMsg('Maksimum pesan per menit harus antara 1 hingga 60.');
      return;
    }
    if (cap < 10 || cap > 5000) {
      setErrMsg('Batas harian per nomor harus antara 10 hingga 5.000 pesan.');
      return;
    }
    if (dMin < 500 || dMin > 30000) {
      setErrMsg('Jeda acak minimum harus antara 500 hingga 30.000 ms.');
      return;
    }
    if (dMax < 1000 || dMax > 60000) {
      setErrMsg('Jeda acak maksimum harus antara 1.000 hingga 60.000 ms.');
      return;
    }
    if (dMax < dMin) {
      setErrMsg('Jeda acak maksimum harus lebih besar atau sama dengan jeda minimum.');
      return;
    }
    if (qStart < 0 || qStart > 23 || qEnd < 0 || qEnd > 23) {
      setErrMsg('Jam tenang harus berada antara 00:00 hingga 23:00 WIB.');
      return;
    }

    setErrMsg(null);
    saveMut.mutate({
      max_messages_per_minute: mpm,
      random_delay_min_ms: dMin,
      random_delay_max_ms: dMax,
      daily_cap_per_number: cap,
      quiet_hours_enabled: quietEnabled,
      quiet_hours_start: qStart,
      quiet_hours_end: qEnd,
    });
  }

  return (
    <Drawer
      open={Boolean(channel)}
      onClose={() => {
        if (!saveMut.isPending) onClose();
      }}
      size="md"
      title="Proteksi Anti-Blokir WhatsApp"
      description={
        channel
          ? `${channel.phone_number_display} — Batasi laju pengiriman, jeda acak manusiawi, dan jam tenang WIB.`
          : undefined
      }
      footer={
        <>
          <Button type="button" variant="secondary" disabled={saveMut.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button
            type="submit"
            form={ANTIBLOCK_FORM_ID}
            loading={saveMut.isPending}
            disabled={guardQuery.isLoading}
            iconLeft={<ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Simpan Pengaturan
          </Button>
        </>
      }
    >
      {guardQuery.isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : guardQuery.isError ? (
        <ErrorState error={guardQuery.error} onRetry={() => void guardQuery.refetch()} />
      ) : (
        <form id={ANTIBLOCK_FORM_ID} noValidate onSubmit={handleSubmit} className="space-y-4">
          {errMsg && <Alert tone="danger">{errMsg}</Alert>}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Maks. Pesan / Menit" hint="Rentang 1–60 pesan/menit" required>
              <Input
                type="number"
                min={1}
                max={60}
                value={maxPerMin}
                onChange={(e) => setMaxPerMin(e.target.value)}
              />
            </Field>
            <Field label="Batas Harian / Nomor" hint="Rentang 10–5.000 pesan/hari" required>
              <Input
                type="number"
                min={10}
                max={5000}
                value={dailyCap}
                onChange={(e) => setDailyCap(e.target.value)}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Jeda Acak Minimum (ms)" hint="500–30.000 ms" required>
              <Input
                type="number"
                min={500}
                max={30000}
                value={delayMin}
                onChange={(e) => setDelayMin(e.target.value)}
              />
            </Field>
            <Field label="Jeda Acak Maksimum (ms)" hint="1.000–60.000 ms (≥ min)" required>
              <Input
                type="number"
                min={1000}
                max={60000}
                value={delayMax}
                onChange={(e) => setDelayMax(e.target.value)}
              />
            </Field>
          </div>

          <div className="space-y-3 rounded-xl border border-line bg-paper/45 p-3.5">
            <CheckboxField
              name="wa-ab-quiet"
              label="Aktifkan Jam Tenang Otomatis (WIB)"
              description="Pengingat jadwal, vaksin, dan kampanye ditunda sementara selama jam tenang agar pelanggan tidak terganggu malam hari."
              checked={quietEnabled}
              onChange={(e) => setQuietEnabled(e.target.checked)}
            />
            {quietEnabled && (
              <div className="grid gap-3 pt-1 sm:grid-cols-2">
                <Field label="Mulai Jam Tenang">
                  <Select
                    value={quietStart}
                    options={QUIET_HOUR_OPTIONS}
                    onChange={(e) => setQuietStart(e.target.value)}
                  />
                </Field>
                <Field label="Selesai Jam Tenang">
                  <Select
                    value={quietEnd}
                    options={QUIET_HOUR_OPTIONS}
                    onChange={(e) => setQuietEnd(e.target.value)}
                  />
                </Field>
              </div>
            )}
          </div>
        </form>
      )}
    </Drawer>
  );
}
