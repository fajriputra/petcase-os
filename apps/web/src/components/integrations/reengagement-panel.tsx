'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, MessageSquare, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CheckboxField, Field, Input, Select, Textarea } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { REENGAGEMENT_SEGMENT_OPTIONS } from './integrations.constants';
import type {
  AutoSchedulePayload,
  ReengagementCampaignItem,
  ReengagementPanelProps,
} from './integrations.types';

export function ReengagementPanel({ orgId, branchId }: ReengagementPanelProps) {
  const qc = useQueryClient();
  const campPag = useServerPagination(5);
  const [segmentType, setSegmentType] = useState('INACTIVE_30D');
  const [days, setDays] = useState('30');
  const [template, setTemplate] = useState(
    'Halo Kak {{customer_name}}, sudah lebih dari 30 hari anabul belum berkunjung. Yuk jadwalkan grooming atau cek kesehatan di cabang kami!',
  );

  const [autoEnabled, setAutoEnabled] = useState(false);
  const [autoDays, setAutoDays] = useState('30');
  const [autoHour, setAutoHour] = useState('10');
  const [autoTemplate, setAutoTemplate] = useState(
    'Halo Kak {{customer_name}}, sudah lama anabul belum berkunjung. Yuk booking grooming atau cek kesehatan dengan promo member kami!',
  );

  const autoQuery = useQuery({
    queryKey: ['integrations', orgId, branchId, 'reengagement-auto'],
    queryFn: async () =>
      (
        await apiRequest<AutoSchedulePayload>('/integrations/reengagement/auto-schedule', {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  useEffect(() => {
    if (autoQuery.data) {
      setAutoEnabled(autoQuery.data.enabled);
      setAutoDays(String(autoQuery.data.inactive_days_threshold));
      setAutoHour(String(autoQuery.data.run_hour_wib));
      setAutoTemplate(autoQuery.data.message_template);
    }
  }, [autoQuery.data]);

  const saveAutoMut = useMutation({
    mutationFn: () =>
      apiRequest('/integrations/reengagement/auto-schedule', {
        method: 'PUT',
        organizationId: orgId,
        branchId,
        body: {
          enabled: autoEnabled,
          inactive_days_threshold: Number(autoDays) || 30,
          run_hour_wib: Number(autoHour) || 10,
          message_template: autoTemplate.trim(),
        },
      }),
    onSuccess: () => {
      toast.success(
        autoEnabled
          ? 'Sapaan WA pelanggan lama otomatis harian telah diaktifkan.'
          : 'Jadwal otomatis sapaan WA pelanggan lama dinonaktifkan.',
      );
      void qc.invalidateQueries({
        queryKey: ['integrations', orgId, branchId, 'reengagement-auto'],
      });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menyimpan jadwal otomatis.')),
  });

  const candidatesQuery = useQuery({
    queryKey: ['integrations', orgId, branchId, 'reengagement-candidates', days],
    enabled: Boolean(branchId),
    queryFn: async () =>
      (
        await apiRequest<{ items?: Array<Record<string, unknown>>; total?: number }>(
          `/integrations/reengagement/candidates?inactive_days=${encodeURIComponent(days || '30')}`,
          { organizationId: orgId, branchId },
        )
      ).data,
  });

  const campaignsQuery = useQuery({
    queryKey: [
      'integrations',
      orgId,
      branchId,
      'reengagement-campaigns',
      campPag.page,
      campPag.pageSize,
    ],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await apiRequest<unknown>(
        `/integrations/reengagement/campaigns?page=${campPag.page}&page_size=${campPag.pageSize}`,
        { organizationId: orgId, branchId },
      );
      return {
        items: extractList<ReengagementCampaignItem>(res.data),
        meta: res.meta,
      };
    },
  });

  const sendMutation = useMutation({
    mutationFn: () =>
      apiRequest('/integrations/reengagement/send', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          segment_type: segmentType,
          inactive_days_threshold: Number(days) || 30,
          message_template: template.trim(),
        },
      }),
    onSuccess: () => {
      toast.success('Kampanye pengingat WA Re-Engagement berhasil dijadwalkan.');
      void qc.invalidateQueries({
        queryKey: ['integrations', orgId, branchId, 'reengagement-campaigns'],
      });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal mengirim kampanye WA.')),
  });

  const campaignItems = campaignsQuery.data?.items ?? [];
  const campaignMeta = campPag.resolveMeta(campaignsQuery.data?.meta, campaignItems.length);

  return (
    <div className="space-y-6">
      <Panel
        title="Sapaan & Promo WA Pelanggan Lama Otomatis (Auto-Cron Harian)"
        description="Sistem otomatis menyapa pelanggan yang belum berkunjung kembali setiap hari sesuai jam yang diatur tanpa perlu klik manual."
        actions={
          <Badge tone={autoEnabled ? 'ok' : 'neutral'}>
            <Clock className="mr-1 h-3 w-3" aria-hidden="true" />
            {autoEnabled ? `Aktif · Pukul ${autoHour}:00 WIB` : 'Nonaktif'}
          </Badge>
        }
      >
        <div className="space-y-4">
          <CheckboxField
            name="reeng-auto-enabled"
            label="Aktifkan sapaan & promo WhatsApp otomatis harian untuk pelanggan lama"
            checked={autoEnabled}
            onChange={(e) => setAutoEnabled(e.target.checked)}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Ambang Hari Tidak Aktif" htmlFor="auto-days">
              <Input
                id="auto-days"
                type="number"
                min="7"
                value={autoDays}
                placeholder="30"
                onChange={(e) => setAutoDays(e.target.value)}
              />
            </Field>
            <Field label="Jam Eksekusi Harian (WIB, 08–20)" htmlFor="auto-hour">
              <Input
                id="auto-hour"
                type="number"
                min="8"
                max="20"
                value={autoHour}
                placeholder="10"
                onChange={(e) => setAutoHour(e.target.value)}
              />
            </Field>
          </div>
          <Field label="Templat Sapaan Otomatis" htmlFor="auto-tpl">
            <Textarea
              id="auto-tpl"
              rows={2}
              value={autoTemplate}
              placeholder="Halo Kak {{customer_name}}, sudah lama anabul belum berkunjung…"
              onChange={(e) => setAutoTemplate(e.target.value)}
            />
          </Field>
          <Button
            type="button"
            size="sm"
            loading={saveAutoMut.isPending}
            onClick={() => saveAutoMut.mutate()}
          >
            Simpan Jadwal Otomatis
          </Button>
        </div>
      </Panel>

      <Panel
        title="Kirim Sapaan WA Re-Engagement Seketika (Manual)"
        description="Sapa pelanggan lama atau anabul yang mendekati jadwal booster vaksin via WhatsApp cabang."
        actions={
          <Badge tone="forest">
            Kandidat Terdeteksi:{' '}
            {candidatesQuery.data?.total ?? candidatesQuery.data?.items?.length ?? 0}
          </Badge>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Segmen Sasaran" htmlFor="reeng-seg">
            <Select
              id="reeng-seg"
              value={segmentType}
              placeholder="Pilih segmen pelanggan…"
              options={REENGAGEMENT_SEGMENT_OPTIONS}
              onChange={(e) => setSegmentType(e.target.value)}
            />
          </Field>
          <Field label="Ambang Hari Tidak Aktif" htmlFor="reeng-days">
            <Input
              id="reeng-days"
              type="number"
              value={days}
              onChange={(e) => setDays(e.target.value)}
              placeholder="30"
            />
          </Field>
        </div>
        <div className="mt-3">
          <Field label="Templat Pesan WhatsApp" htmlFor="reeng-tpl">
            <Textarea
              id="reeng-tpl"
              rows={3}
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              placeholder="Tuliskan pesan sapaan otomatis…"
            />
          </Field>
        </div>
        <div className="mt-3">
          <Button
            type="button"
            size="sm"
            loading={sendMutation.isPending}
            disabled={!branchId || !template.trim()}
            iconLeft={<Send className="h-3.5 w-3.5" />}
            onClick={() => sendMutation.mutate()}
          >
            Kirim Sapaan WA
          </Button>
        </div>

        {campaignItems.length > 0 && (
          <div className="mt-4 space-y-2 border-t border-line pt-4">
            <p className="text-xs font-semibold uppercase text-ink-mute">Riwayat Kampanye</p>
            {campaignItems.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-paper/35 px-3 py-2 text-xs"
              >
                <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                  <MessageSquare className="h-3.5 w-3.5 text-forest-700" />
                  {formatEnumLabel(c.segment_type)} · {c.sent_count}/{c.target_count} terkirim
                </span>
                <span className="text-ink-mute">{formatDateTime(c.executed_at)}</span>
              </div>
            ))}
            <TablePagination
              currentPage={campaignMeta.currentPage}
              pageSize={campaignMeta.pageSize}
              totalItems={campaignMeta.totalItems}
              totalPages={campaignMeta.totalPages}
              onPageChange={campPag.setPage}
              onPageSizeChange={campPag.setPageSize}
            />
          </div>
        )}
      </Panel>
    </div>
  );
}
