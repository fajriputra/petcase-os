'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  MessageSquare,
  Send,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Alert, ErrorState } from '@/components/ui/feedback';
import { CheckboxField, Field, Input, Select, Textarea } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { REENGAGEMENT_SEGMENT_OPTIONS, WIB_RUN_HOUR_OPTIONS } from './integrations.constants';
import type {
  AutoSchedulePayload,
  ReengagementCampaignItem,
  ReengagementCandidateItem,
  ReengagementPanelProps,
  WhatsappChannelItem,
} from './integrations.types';
import { ReengagementAudiencePreview } from './reengagement-audience-preview';

const REENGAGEMENT_VARS = [
  { token: '{{customer_name}}', label: 'Nama Pelanggan' },
  { token: '{{pet_name}}', label: 'Nama Anabul' },
  { token: '{{vaccine_name}}', label: 'Nama Vaksin' },
] as const;

function parseDaysSafe(raw: string, fallback = 30): number {
  if (raw.trim() === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(7, Math.min(3650, Math.trunc(n)));
}

function parseRunHourSafe(raw: string, fallback = 10): number {
  if (raw.trim() === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(8, Math.min(20, Math.trunc(n)));
}

export function ReengagementPanel({ orgId, orgSlug, branchId }: ReengagementPanelProps) {
  const qc = useQueryClient();
  const campPag = useServerPagination(5);
  const [segmentType, setSegmentType] = useState<'INACTIVE' | 'VACCINE_DUE' | 'ALL'>('INACTIVE');
  const [days, setDays] = useState('30');
  const [template, setTemplate] = useState(
    'Halo Kak {{customer_name}}, sudah lebih dari 30 hari {{pet_name}} belum berkunjung. Yuk jadwalkan grooming atau cek kesehatan di cabang kami!',
  );
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [autoEnabled, setAutoEnabled] = useState(false);
  const [autoDays, setAutoDays] = useState('30');
  const [autoHour, setAutoHour] = useState('10');
  const [autoTemplate, setAutoTemplate] = useState(
    'Halo Kak {{customer_name}}, sudah lama anabul belum berkunjung. Yuk booking grooming atau cek kesehatan dengan promo member kami!',
  );

  const waReadinessQuery = useQuery({
    queryKey: ['whatsapp-channels', orgId, 'reengagement-readiness'],
    queryFn: async () => {
      const res = await apiRequest<WhatsappChannelItem[]>(
        '/integrations/whatsapp?page=1&page_size=50',
        { organizationId: orgId },
      );
      return extractList<WhatsappChannelItem>(res.data);
    },
    retry: false,
  });

  const waStatus = useMemo(() => {
    const channels = waReadinessQuery.data ?? [];
    const activeScoped = channels.filter(
      (c) => c.is_active && (!branchId || !c.branch_id || c.branch_id === branchId),
    );
    const connected = activeScoped.find((c) => c.connection_status === 'CONNECTED');
    if (connected) {
      return { state: 'READY' as const, channel: connected };
    }
    if (activeScoped.length > 0) {
      return { state: 'DISCONNECTED' as const, channel: activeScoped[0]! };
    }
    return { state: 'MISSING' as const, channel: null };
  }, [waReadinessQuery.data, branchId]);

  const autoQuery = useQuery({
    queryKey: ['integrations', orgId, branchId, 'reengagement-auto'],
    queryFn: async () =>
      (
        await apiRequest<AutoSchedulePayload>('/integrations/reengagement/auto-schedule', {
          organizationId: orgId,
          branchId,
        })
      ).data,
    retry: false,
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
          inactive_days_threshold: parseDaysSafe(autoDays, 30),
          run_hour_wib: parseRunHourSafe(autoHour, 10),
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

  const effectiveDays = parseDaysSafe(days, 30);

  const candidatesQuery = useQuery({
    queryKey: [
      'integrations',
      orgId,
      branchId,
      'reengagement-candidates',
      effectiveDays,
      segmentType,
    ],
    enabled: Boolean(branchId),
    queryFn: async () => {
      const qs = new URLSearchParams({
        inactive_days: String(effectiveDays),
        segment_type: segmentType,
      });
      const res = await apiRequest<{
        inactive_days?: number;
        segment_type?: string;
        items?: ReengagementCandidateItem[];
      }>(`/integrations/reengagement/candidates?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
      return res.data;
    },
    retry: false,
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
    retry: false,
  });

  const sendMutation = useMutation({
    mutationFn: () =>
      apiRequest('/integrations/reengagement/send', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          segment_type: segmentType,
          inactive_days_threshold: effectiveDays,
          message_template: template.trim(),
          ...(branchId ? { branch_id: branchId } : {}),
        },
      }),
    onSuccess: () => {
      setConfirmOpen(false);
      toast.success('Kampanye pengingat WA Re-Engagement berhasil dijadwalkan ke antrean kirim.');
      void qc.invalidateQueries({
        queryKey: ['integrations', orgId, branchId, 'reengagement-campaigns'],
      });
    },
    onError: (e) => {
      setConfirmOpen(false);
      toast.error(describeApiError(e, 'Gagal mengirim kampanye WA.'));
    },
  });

  const candidates = useMemo(() => candidatesQuery.data?.items ?? [], [candidatesQuery.data?.items]);
  const reachableCandidates = useMemo(
    () => candidates.filter((c) => c.has_valid_phone),
    [candidates],
  );
  const sampleCandidate = reachableCandidates[0] ?? candidates[0] ?? null;

  const renderedPreview = useMemo(() => {
    const raw = template.trim() || 'Tuliskan isi pesan WhatsApp…';
    return raw
      .replace(/\{\{\s*customer_name\s*\}\}/gi, sampleCandidate?.full_name ?? 'Budi Santoso')
      .replace(
        /\{\{\s*pet_name\s*\}\}/gi,
        sampleCandidate?.upcoming_vaccine_pet_name ?? 'Mochi',
      )
      .replace(
        /\{\{\s*vaccine_name\s*\}\}/gi,
        sampleCandidate?.upcoming_vaccine_name ?? 'Vaksin Rabies',
      );
  }, [template, sampleCandidate]);

  const campaignItems = campaignsQuery.data?.items ?? [];
  const campaignMeta = campPag.resolveMeta(campaignsQuery.data?.meta, campaignItems.length);
  const whatsappSettingsHref = orgSlug
    ? `/org/${orgSlug}/settings/integrations/whatsapp`
    : undefined;

  const segmentLabel =
    REENGAGEMENT_SEGMENT_OPTIONS.find((o) => o.value === segmentType)?.label ?? segmentType;

  return (
    <div className="space-y-6">
      {!waReadinessQuery.isLoading && (
        <div
          className={
            waStatus.state === 'READY'
              ? 'flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ok-600/25 bg-ok-50/75 px-4 py-3 text-xs text-forest-900'
              : waStatus.state === 'DISCONNECTED'
                ? 'flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warn-600/25 bg-warn-50 px-4 py-3 text-xs text-ink'
                : 'flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger-600/25 bg-danger-50 px-4 py-3 text-xs text-danger-600'
          }
        >
          <div className="flex items-start gap-2.5">
            {waStatus.state === 'READY' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok-600" aria-hidden="true" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <div>
              {waStatus.state === 'READY' ? (
                <>
                  <p className="font-semibold text-forest-900">
                    Kanal WhatsApp Siap Kirim ({waStatus.channel.phone_number_display})
                  </p>
                  <p className="mt-0.5 text-ink-soft">
                    Pesan kampanye akan dikirim bertahap sesuai batas anti-blokir dan jam tenang WIB.
                  </p>
                </>
              ) : waStatus.state === 'DISCONNECTED' ? (
                <>
                  <p className="font-semibold text-ink">
                    Kanal WhatsApp Terdaftar ({waStatus.channel.phone_number_display}) Belum
                    Terhubung
                  </p>
                  <p className="mt-0.5 text-ink-soft">
                    Pesan akan tertahan di antrean hingga Anda memindai QR atau menghubungkan kanal
                    WhatsApp Bisnis.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold">
                    Belum Ada Kanal WhatsApp Aktif untuk Cabang / Organisasi Ini
                  </p>
                  <p className="mt-0.5 opacity-90">
                    Hubungkan nomor WhatsApp Bisnis terlebih dahulu sebelum mengirim kampanye
                    re-engagement.
                  </p>
                </>
              )}
            </div>
          </div>
          {whatsappSettingsHref && waStatus.state !== 'READY' && (
            <Link
              href={whatsappSettingsHref}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-white px-3 text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
            >
              <span>Kelola WhatsApp Bisnis</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}

      {!branchId && (
        <Alert tone="warn">
          Pilih cabang aktif pada bilah atas untuk melihat kandidat dan mengirim kampanye
          re-engagement.
        </Alert>
      )}

      <Panel
        title="Sapaan & Promo WA Pelanggan Lama Otomatis (Auto-Cron Harian)"
        description="Sistem otomatis menyapa pelanggan tidak aktif setiap hari sesuai jam WIB tanpa perlu kirim manual."
        actions={
          <Badge tone={autoEnabled ? 'ok' : 'neutral'}>
            <Clock className="mr-1 h-3 w-3" aria-hidden="true" />
            {autoEnabled
              ? `Aktif · Pukul ${String(parseRunHourSafe(autoHour, 10)).padStart(2, '0')}:00 WIB`
              : 'Nonaktif'}
          </Badge>
        }
      >
        {autoQuery.isError ? (
          <ErrorState error={autoQuery.error} onRetry={() => void autoQuery.refetch()} />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper/45 px-3.5 py-2.5 text-xs">
              <span className="text-ink-soft">
                Terakhir dijalankan otomatis:{' '}
                <strong className="text-ink">
                  {autoQuery.data?.last_run_at
                    ? formatDateTime(autoQuery.data.last_run_at)
                    : 'Belum pernah berjalan otomatis'}
                </strong>
              </span>
              <Badge tone="forest">
                <ShieldCheck className="mr-1 h-3 w-3" aria-hidden="true" />
                Anti-Blokir &amp; Jam Tenang Aktif
              </Badge>
            </div>

            <CheckboxField
              name="reeng-auto-enabled"
              label="Aktifkan sapaan & promo WhatsApp otomatis harian untuk pelanggan lama"
              checked={autoEnabled}
              onChange={(e) => setAutoEnabled(e.target.checked)}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Ambang Hari Tidak Aktif (min. 7 hari)" htmlFor="auto-days">
                <Input
                  id="auto-days"
                  type="number"
                  min={7}
                  max={365}
                  value={autoDays}
                  placeholder="30"
                  onChange={(e) => setAutoDays(e.target.value)}
                />
              </Field>
              <Field label="Jam Eksekusi Harian (WIB)" htmlFor="auto-hour">
                <Select
                  id="auto-hour"
                  value={String(parseRunHourSafe(autoHour, 10))}
                  options={WIB_RUN_HOUR_OPTIONS}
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
              disabled={!autoTemplate.trim()}
              onClick={() => saveAutoMut.mutate()}
            >
              Simpan Jadwal Otomatis
            </Button>
          </div>
        )}
      </Panel>

      <Panel
        title="Kirim Sapaan WA Re-Engagement Seketika (Manual)"
        description="Pilih segmen pelanggan, pratinjau daftar penerima dan gelembung chat WhatsApp, lalu jadwalkan siaran."
        actions={
          <Badge tone="forest">
            Siap Kirim: {reachableCandidates.length} / {candidates.length} Kandidat
          </Badge>
        }
      >
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Segmen Sasaran" htmlFor="reeng-seg">
              <Select
                id="reeng-seg"
                value={segmentType}
                placeholder="Pilih segmen pelanggan…"
                options={REENGAGEMENT_SEGMENT_OPTIONS}
                onChange={(e) =>
                  setSegmentType(e.target.value as 'INACTIVE' | 'VACCINE_DUE' | 'ALL')
                }
              />
            </Field>
            <Field
              label="Ambang Hari Tidak Aktif"
              htmlFor="reeng-days"
              hint="Minimal 7 hari sejak janji temu atau transaksi POS terakhir."
            >
              <Input
                id="reeng-days"
                type="number"
                min={7}
                max={3650}
                value={days}
                onChange={(e) => setDays(e.target.value)}
                placeholder="30"
              />
            </Field>
          </div>

          <ReengagementAudiencePreview
            items={candidates}
            isLoading={candidatesQuery.isLoading}
            isError={candidatesQuery.isError}
            error={candidatesQuery.error}
            onRetry={() => void candidatesQuery.refetch()}
          />

          <div className="grid gap-4 lg:grid-cols-5">
            <div className="space-y-2.5 lg:col-span-3">
              <Field label="Templat Pesan WhatsApp" htmlFor="reeng-tpl" required>
                <Textarea
                  id="reeng-tpl"
                  rows={4}
                  value={template}
                  onChange={(e) => setTemplate(e.target.value)}
                  placeholder="Tuliskan pesan sapaan otomatis…"
                />
              </Field>
              <div>
                <p className="mb-1.5 text-[11px] font-medium text-ink-mute">
                  Klik variabel untuk menyisipkan ke templat:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {REENGAGEMENT_VARS.map((v) => (
                    <button
                      key={v.token}
                      type="button"
                      onClick={() => setTemplate((prev) => `${prev}${prev ? ' ' : ''}${v.token}`)}
                      className="rounded-full border border-line bg-paper/60 px-2.5 py-1 font-mono text-[11px] text-forest-800 transition-colors hover:border-forest-700 hover:bg-forest-50"
                    >
                      + {v.token}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-2">
              <p className="mb-1.5 text-[13px] font-medium text-ink">Pratinjau Gelembung WhatsApp</p>
              <div className="rounded-2xl border border-line bg-[#efeae2] p-3.5 shadow-inner">
                <div className="ml-auto max-w-[92%] rounded-2xl rounded-tr-sm bg-[#d9fdd3] px-3.5 py-2.5 text-xs leading-relaxed text-[#111b21] shadow-xs">
                  <p className="whitespace-pre-wrap break-words">{renderedPreview}</p>
                  <p className="mt-1.5 text-right font-mono text-[10px] text-[#667781]">
                    {new Date().toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    ✓✓
                  </p>
                </div>
                <p className="mt-2 text-[10px] text-ink-mute">
                  Contoh penerima: {sampleCandidate?.full_name ?? 'Budi Santoso'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            <p className="text-xs text-ink-soft">
              Pesan hanya akan dikirim ke{' '}
              <strong className="text-ink">{reachableCandidates.length} pelanggan</strong> yang
              memiliki nomor WhatsApp valid.
            </p>
            <Button
              type="button"
              size="sm"
              loading={sendMutation.isPending}
              disabled={
                !branchId ||
                !template.trim() ||
                reachableCandidates.length === 0 ||
                waStatus.state === 'MISSING'
              }
              iconLeft={<Send className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => setConfirmOpen(true)}
            >
              Kirim Sapaan WA ({reachableCandidates.length})
            </Button>
          </div>

          {campaignsQuery.isError ? (
            <ErrorState error={campaignsQuery.error} onRetry={() => void campaignsQuery.refetch()} />
          ) : (
            campaignItems.length > 0 && (
              <div className="space-y-2 border-t border-line pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  Riwayat Kampanye ({campaignMeta.totalItems})
                </p>
                {campaignItems.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-paper/35 px-3 py-2 text-xs"
                  >
                    <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                      <MessageSquare className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                      {formatEnumLabel(c.segment_type)} · {c.sent_count}/{c.target_count} dijadwalkan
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
            )
          )}
        </div>
      </Panel>

      <ConfirmDialog
        open={confirmOpen}
        tone="primary"
        title={`Kirim siaran WA ke ${reachableCandidates.length} pelanggan?`}
        description={
          <div className="space-y-2.5 text-xs">
            <p>
              Segmen: <strong>{segmentLabel}</strong> (ambang {effectiveDays} hari tidak aktif).
            </p>
            <p>
              Total penerima WA valid: <strong>{reachableCandidates.length}</strong> dari{' '}
              {candidates.length} kandidat terdeteksi.
            </p>
            <div className="rounded-lg border border-line bg-paper/60 p-2.5 text-ink">
              <p className="mb-1 text-[11px] font-semibold text-ink-mute">Cuplikan pesan:</p>
              <p className="whitespace-pre-wrap">{renderedPreview}</p>
            </div>
          </div>
        }
        confirmLabel={`Ya, kirim ke ${reachableCandidates.length} pelanggan`}
        loading={sendMutation.isPending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => sendMutation.mutate()}
      />
    </div>
  );
}
