'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, RefreshCw, Sparkles, TrendingUp, Truck, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import {
  AI_ASSIST_KIND_OPTIONS,
  INTELLIGENCE_TABS,
  type IntelligenceTabId,
} from './intelligence.constants';
import type { AiAssistItem, DemandForecastItem, SupplierEdiItem } from './intelligence.types';

export function IntelligenceWorkspaceInner({
  orgId,
  branchId,
  canManage,
}: {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<IntelligenceTabId>('ai');
  const [assistKind, setAssistKind] = useState('SOAP_DRAFT');
  const [inputSummary, setInputSummary] = useState('');
  const [lookbackDays, setLookbackDays] = useState('30');
  const [leadTimeDays, setLeadTimeDays] = useState('7');
  const [ediSupplierId, setEdiSupplierId] = useState('');
  const [ediDocNum, setEdiDocNum] = useState('');

  const aiStatusQuery = useQuery({
    queryKey: ['intelligence', orgId, branchId, 'ai-status'],
    enabled: Boolean(branchId) && tab === 'ai',
    staleTime: 60_000,
    queryFn: async () =>
      (
        await apiRequest<{ configured: boolean; mode: 'AI_GENERATIVE' | 'CONTROLLED_TEMPLATE' }>(
          '/intelligence/ai/status',
          {
            organizationId: orgId,
            branchId,
          },
        )
      ).data,
  });

  const aiQuery = useQuery({
    queryKey: ['intelligence', orgId, branchId, 'ai'],
    enabled: Boolean(branchId) && tab === 'ai',
    queryFn: async () =>
      (
        await apiRequest<AiAssistItem[]>('/intelligence/ai/logs', {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  const forecastQuery = useQuery({
    queryKey: ['intelligence', orgId, branchId, 'forecasts'],
    enabled: Boolean(branchId) && tab === 'forecast',
    queryFn: async () =>
      (
        await apiRequest<DemandForecastItem[]>('/intelligence/forecasts', {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  const ediQuery = useQuery({
    queryKey: ['intelligence', orgId, branchId, 'edi'],
    enabled: Boolean(branchId) && tab === 'edi',
    queryFn: async () =>
      (
        await apiRequest<SupplierEdiItem[]>('/intelligence/edi/messages', {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  const suppliersQuery = useQuery({
    queryKey: ['suppliers', orgId, 'options'],
    enabled: tab === 'edi',
    queryFn: async () =>
      extractList<{ id: string; name: string }>(
        (
          await apiRequest<unknown>('/suppliers', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const draftMutation = useMutation({
    mutationFn: () =>
      apiRequest('/intelligence/ai/draft', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { assist_kind: assistKind, input_summary: inputSummary.trim() },
      }),
    onSuccess: () => {
      toast.success('Draf AI terkendali berhasil disusun (wajib verifikasi manusia).');
      setInputSummary('');
      void qc.invalidateQueries({ queryKey: ['intelligence', orgId, branchId, 'ai'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menyusun draf AI.')),
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'APPROVED' | 'REJECTED' }) =>
      apiRequest(`/intelligence/ai/logs/${id}/review`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { decision },
      }),
    onSuccess: () => {
      toast.success('Status verifikasi draf AI tersimpan di jejak audit.');
      void qc.invalidateQueries({ queryKey: ['intelligence', orgId, branchId, 'ai'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal memverifikasi draf AI.')),
  });

  const computeForecastMutation = useMutation({
    mutationFn: () =>
      apiRequest('/intelligence/forecasts/compute', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          lookback_days: Number(lookbackDays) || 30,
          lead_time_days: Number(leadTimeDays) || 7,
        },
      }),
    onSuccess: () => {
      toast.success('Peramalan stok otomatis selesai dihitung dari pergerakan stok aktual.');
      void qc.invalidateQueries({ queryKey: ['intelligence', orgId, branchId, 'forecasts'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menghitung peramalan stok.')),
  });

  const ingestAsnMutation = useMutation({
    mutationFn: () =>
      apiRequest('/intelligence/edi/ingest-asn', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          supplier_id: ediSupplierId,
          message_type: 'ASN_INBOUND',
          document_number: ediDocNum.trim(),
          payload: { received_via: 'PETCARE-EDI-WEB', eta_days: 2 },
        },
      }),
    onSuccess: () => {
      toast.success('Dokumen EDI ASN Pemasok berhasil dicatat.');
      setEdiDocNum('');
      void qc.invalidateQueries({ queryKey: ['intelligence', orgId, branchId, 'edi'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal mencatat dokumen EDI.')),
  });

  const supplierOptions = (suppliersQuery.data ?? []).map((s) => ({ value: s.id, label: s.name }));

  return (
    <div className="space-y-5">
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
        {INTELLIGENCE_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'shrink-0 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors',
              tab === t.id
                ? 'border-forest-700 bg-forest-700 text-white'
                : 'border-line bg-white text-ink-soft hover:text-ink',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'ai' && (
        <Panel
          title="Asisten AI Klinis & Admin Terkendali"
          description="Seluruh draf diberi tanda air wajib verifikasi dokter hewan/staf dan terekam di jejak audit permanen."
          actions={
            aiStatusQuery.data ? (
              <Badge tone={aiStatusQuery.data.configured ? 'ok' : 'neutral'}>
                {aiStatusQuery.data.configured ? 'AI Generatif Aktif' : 'Mode Template Terkendali'}
              </Badge>
            ) : undefined
          }
        >
          {canManage && (
            <div className="mb-5 space-y-3 rounded-xl border border-line bg-paper/35 p-4">
              <Field label="Jenis Draf Bantuan" htmlFor="ai-kind">
                <Select
                  id="ai-kind"
                  value={assistKind}
                  options={AI_ASSIST_KIND_OPTIONS}
                  placeholder="Pilih jenis draf…"
                  onChange={(e) => setAssistKind(e.target.value)}
                />
              </Field>
              <Field label="Ringkasan Masukan / Keluhan" htmlFor="ai-input">
                <Textarea
                  id="ai-input"
                  rows={3}
                  value={inputSummary}
                  onChange={(e) => setInputSummary(e.target.value)}
                  placeholder="Tuliskan ringkasan keluhan pasien atau pertanyaan pelanggan…"
                />
              </Field>
              <Button
                type="button"
                size="sm"
                loading={draftMutation.isPending}
                disabled={!inputSummary.trim()}
                iconLeft={<Sparkles className="h-3.5 w-3.5" />}
                onClick={() => draftMutation.mutate()}
              >
                Susun Draf Terkendali
              </Button>
            </div>
          )}

          {(aiQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={<Sparkles className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada log draf AI"
              description="Gunakan formulir di atas untuk menyusun draf SOAP, ringkasan pulang, atau balasan admin."
            />
          ) : (
            <div className="space-y-3">
              {(aiQuery.data ?? []).map((log) => (
                <div key={log.id} className="rounded-xl border border-line bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge tone="forest">{formatEnumLabel(log.assist_kind)}</Badge>
                      <Badge
                        tone={
                          log.review_status === 'APPROVED'
                            ? 'ok'
                            : log.review_status === 'REJECTED'
                              ? 'danger'
                              : 'warn'
                        }
                      >
                        {formatEnumLabel(log.review_status)}
                      </Badge>
                      {log.model_label && (
                        <Badge tone={log.model_label.startsWith('gemini-') ? 'ok' : 'neutral'}>
                          {log.model_label.startsWith('gemini-')
                            ? 'AI Generatif'
                            : 'Template Terkendali'}
                        </Badge>
                      )}
                    </div>
                    <span className="text-xs text-ink-mute">{formatDateTime(log.created_at)}</span>
                  </div>
                  <pre className="mt-3 whitespace-pre-wrap rounded-lg border border-line bg-paper/45 p-3 font-sans text-xs leading-relaxed text-ink">
                    {log.draft_output}
                  </pre>
                  {canManage && log.review_status === 'DRAFT' && (
                    <div className="mt-3 flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        iconLeft={<Check className="h-3.5 w-3.5" />}
                        onClick={() => reviewMutation.mutate({ id: log.id, decision: 'APPROVED' })}
                      >
                        Setujui Draf
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        iconLeft={<X className="h-3.5 w-3.5" />}
                        onClick={() => reviewMutation.mutate({ id: log.id, decision: 'REJECTED' })}
                      >
                        Tolak
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Panel>
      )}

      {tab === 'forecast' && (
        <Panel
          title="Peramalan Permintaan & Rekomendasi Restok Otomatis"
          description="Menghitung rata-rata pemakaian harian dari buku besar stok serta rekomendasi jumlah PO."
        >
          {canManage && (
            <div className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-line bg-paper/35 p-4">
              <Field label="Periode Histori (Hari)" htmlFor="fc-lookback">
                <Input
                  id="fc-lookback"
                  type="number"
                  value={lookbackDays}
                  onChange={(e) => setLookbackDays(e.target.value)}
                  placeholder="30"
                />
              </Field>
              <Field label="Lead Time Pemasok (Hari)" htmlFor="fc-lead">
                <Input
                  id="fc-lead"
                  type="number"
                  value={leadTimeDays}
                  onChange={(e) => setLeadTimeDays(e.target.value)}
                  placeholder="7"
                />
              </Field>
              <Button
                type="button"
                size="sm"
                loading={computeForecastMutation.isPending}
                iconLeft={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => computeForecastMutation.mutate()}
              >
                Hitung Peramalan Sekarang
              </Button>
            </div>
          )}

          {(forecastQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={<TrendingUp className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada hasil peramalan stok"
              description="Klik 'Hitung Peramalan Sekarang' untuk menganalisis kecukupan stok seluruh SKU gudang."
            />
          ) : (
            <>
              <div className="space-y-2.5 md:hidden">
                {(forecastQuery.data ?? []).map((f) => (
                  <div
                    key={f.id}
                    className="space-y-2 rounded-xl border border-line bg-paper/35 p-3.5 text-xs"
                  >
                    <div>
                      <p className="text-sm font-semibold text-ink">{f.product_name ?? '—'}</p>
                      <p className="font-mono text-[11px] text-ink-mute">
                        {f.sku} · {f.warehouse_name}
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2 border-t border-line/70 pt-2">
                      <div>
                        <p className="text-[11px] text-ink-mute">Stok Kini</p>
                        <p className="font-mono font-semibold text-ink">{f.current_stock}</p>
                      </div>
                      <div>
                        <p className="text-[11px] text-ink-mute">Pemakaian/Hari</p>
                        <p className="font-mono font-semibold text-ink">{f.avg_daily_usage}</p>
                      </div>
                      <div>
                        <p className="text-[11px] text-ink-mute">Ketahanan (Hari)</p>
                        <p className="font-mono font-semibold text-ink">{f.days_of_cover}</p>
                      </div>
                      <div>
                        <p className="text-[11px] text-ink-mute">Rekomendasi PO</p>
                        <p className="font-mono font-bold text-forest-800">
                          {f.recommended_reorder_qty}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line text-xs uppercase text-ink-mute">
                      <th className="px-4 py-2">Produk / SKU</th>
                      <th className="px-4 py-2 text-right">Stok Kini</th>
                      <th className="px-4 py-2 text-right">Pemakaian/Hari</th>
                      <th className="px-4 py-2 text-right">Ketahanan (Hari)</th>
                      <th className="px-4 py-2 text-right">Rekomendasi PO</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/70">
                    {(forecastQuery.data ?? []).map((f) => (
                      <tr key={f.id}>
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-ink">{f.product_name ?? '—'}</p>
                          <p className="font-mono text-xs text-ink-mute">
                            {f.sku} · {f.warehouse_name}
                          </p>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono">{f.current_stock}</td>
                        <td className="px-4 py-2.5 text-right font-mono">{f.avg_daily_usage}</td>
                        <td className="px-4 py-2.5 text-right font-mono">{f.days_of_cover}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-forest-800">
                          {f.recommended_reorder_qty}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Panel>
      )}

      {tab === 'edi' && (
        <Panel title="Pertukaran Dokumen Elektronik Pemasok (Supplier EDI)">
          {canManage && (
            <div className="mb-5 grid gap-3 rounded-xl border border-line bg-paper/35 p-4 sm:grid-cols-3">
              <Field label="Pemasok" htmlFor="edi-sup">
                <Select
                  id="edi-sup"
                  value={ediSupplierId}
                  options={supplierOptions}
                  placeholder="Pilih pemasok…"
                  onChange={(e) => setEdiSupplierId(e.target.value)}
                />
              </Field>
              <Field label="Nomor Dokumen ASN Inbound" htmlFor="edi-doc">
                <Input
                  id="edi-doc"
                  value={ediDocNum}
                  onChange={(e) => setEdiDocNum(e.target.value)}
                  placeholder="Mis. ASN-2026-0041"
                />
              </Field>
              <div className="flex items-end">
                <Button
                  type="button"
                  size="sm"
                  loading={ingestAsnMutation.isPending}
                  disabled={!ediSupplierId || !ediDocNum.trim()}
                  iconLeft={<Truck className="h-3.5 w-3.5" />}
                  onClick={() => ingestAsnMutation.mutate()}
                >
                  Catat ASN Masuk
                </Button>
              </div>
            </div>
          )}

          {(ediQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={<Truck className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada pesan EDI pemasok"
              description="Ekspor PO ke format EDI atau catat Advance Ship Notice (ASN) pemasok di sini."
            />
          ) : (
            <div className="space-y-2">
              {(ediQuery.data ?? []).map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-mono text-xs font-semibold text-ink">
                      {m.document_number} · {formatEnumLabel(m.message_type)}
                    </p>
                    <p className="text-xs text-ink-soft">
                      {m.supplier_name ?? 'Pemasok'} · {formatDateTime(m.created_at)}
                    </p>
                  </div>
                  <Badge tone="forest">
                    {formatEnumLabel(m.direction)} · {formatEnumLabel(m.status)}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
