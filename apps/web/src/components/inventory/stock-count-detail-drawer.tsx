'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, EyeOff, Save } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { DecimalUnitInput, Input } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type { StockCountItem } from './inventory.types';

interface LineDraft {
  counted_quantity: string;
  reason: string;
}

const DEC_POS = /^\d+(\.\d{1,6})?$/;

export function StockCountDetailDrawer({
  open,
  orgId,
  countId,
  canExecute,
  canApprove,
  onClose,
}: {
  open: boolean;
  orgId: string;
  countId: string | null;
  canExecute: boolean;
  canApprove: boolean;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, LineDraft>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmApproveOpen, setConfirmApproveOpen] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['inventory', orgId, 'stock-count-detail', countId],
    enabled: open && Boolean(countId),
    queryFn: async () =>
      (await apiRequest<StockCountItem>(`/stock-counts/${countId}`, { organizationId: orgId }))
        .data,
  });

  const sc = detailQuery.data ?? null;

  useEffect(() => {
    if (!sc) return;
    setSaveError(null);
    const next: Record<string, LineDraft> = {};
    for (const ln of sc.lines) {
      next[ln.id] = {
        counted_quantity:
          ln.counted_quantity !== null && ln.counted_quantity !== undefined
            ? String(Number(ln.counted_quantity))
            : '',
        reason: ln.reason ?? '',
      };
    }
    setDrafts(next);
  }, [sc]);

  const isEditablePhase = Boolean(sc && (sc.status === 'DRAFT' || sc.status === 'IN_PROGRESS'));
  const hideBlindSystem = Boolean(
    sc && sc.is_blind_count && (isEditablePhase || (sc.status === 'SUBMITTED' && !canApprove)),
  );

  const saveLinesMut = useMutation({
    mutationFn: (
      lines: Array<{ line_id: string; counted_quantity: string; reason?: string }>,
    ) =>
      apiRequest(`/stock-counts/${countId}/lines`, {
        method: 'PUT',
        organizationId: orgId,
        body: { lines },
      }),
    onSuccess: () => {
      toast.success('Hasil hitungan fisik berhasil disimpan.');
      setSaveError(null);
      void qc.invalidateQueries({ queryKey: ['inventory', orgId, 'stock-counts'] });
      void qc.invalidateQueries({ queryKey: ['inventory', orgId, 'stock-count-detail', countId] });
      onClose();
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal menyimpan hitungan fisik.');
      setSaveError(msg);
      toast.error(msg);
    },
  });

  const approveMut = useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) =>
      apiRequest(`/stock-counts/${id}/approve`, {
        method: 'POST',
        organizationId: orgId,
        idempotencyKey: `approve-sc-${id}-v${version}`,
        body: { version },
      }),
    onSuccess: () => {
      setConfirmApproveOpen(false);
      toast.success('Stock opname disetujui dan selisih stok berhasil diposting ke buku besar.');
      void qc.invalidateQueries({ queryKey: ['inventory', orgId] });
      onClose();
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyetujui opname.')),
  });

  const varianceSummary = useMemo(() => {
    if (!sc || hideBlindSystem) return null;
    let countedCount = 0;
    let surplusCount = 0;
    let deficitCount = 0;
    let matchedCount = 0;
    for (const ln of sc.lines) {
      if (ln.counted_quantity === null) continue;
      countedCount += 1;
      const v = Number(ln.variance_quantity ?? '0');
      if (v > 0) surplusCount += 1;
      else if (v < 0) deficitCount += 1;
      else matchedCount += 1;
    }
    return {
      total: sc.lines.length,
      countedCount,
      surplusCount,
      deficitCount,
      matchedCount,
    };
  }, [sc, hideBlindSystem]);

  function handleSaveCounts(e: React.FormEvent) {
    e.preventDefault();
    setSaveError(null);
    if (!sc) return;

    const payload: Array<{ line_id: string; counted_quantity: string; reason?: string }> = [];
    for (const ln of sc.lines) {
      const entry = drafts[ln.id];
      const rawQty = entry?.counted_quantity.trim() ?? '';
      if (rawQty === '') continue;
      if (!DEC_POS.test(rawQty)) {
        setSaveError(
          `Angka hitungan fisik untuk "${ln.variant_name}" tidak valid (gunakan angka >= 0).`,
        );
        return;
      }
      payload.push({
        line_id: ln.id,
        counted_quantity: rawQty,
        reason: entry?.reason.trim() || undefined,
      });
    }

    if (payload.length === 0) {
      setSaveError('Isi minimal satu baris hitungan fisik sebelum menyimpan.');
      return;
    }

    saveLinesMut.mutate(payload);
  }

  const busy = saveLinesMut.isPending || approveMut.isPending;

  return (
    <>
    <Drawer
      open={open}
      onClose={() => !busy && onClose()}
      size="lg"
      title={
        sc
          ? isEditablePhase
            ? `Input Hitungan Fisik — ${sc.count_number}`
            : `Tinjau Selisih Opname — ${sc.count_number}`
          : 'Detail Stock Opname'
      }
      description={
        sc
          ? `${sc.warehouse_name} · Status: ${formatEnumLabel(sc.status)}${sc.is_blind_count ? ' · Mode Blind' : ''}`
          : 'Memuat daftar baris opname…'
      }
      footer={
        <>
          <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>
            {isEditablePhase ? 'Batal' : 'Tutup'}
          </Button>
          {sc && isEditablePhase && canExecute && (
            <Button
              type="submit"
              form="stock-count-lines-form"
              loading={saveLinesMut.isPending}
              disabled={sc.lines.length === 0}
              iconLeft={<Save className="h-4 w-4" />}
            >
              Simpan Hitungan Fisik
            </Button>
          )}
          {sc && sc.status === 'SUBMITTED' && canApprove && (
            <Button
              type="button"
              loading={approveMut.isPending}
              iconLeft={<CheckCircle2 className="h-4 w-4" />}
              onClick={() => setConfirmApproveOpen(true)}
            >
              Setujui &amp; Posting
            </Button>
          )}
        </>
      }
    >
      {detailQuery.isLoading ? (
        <Skeleton className="h-56 w-full" />
      ) : detailQuery.isError ? (
        <ErrorState error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />
      ) : !sc ? null : (
        <form id="stock-count-lines-form" onSubmit={handleSaveCounts} className="space-y-4">
          {saveError && <Alert tone="danger">{saveError}</Alert>}

          {hideBlindSystem && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper/55 px-4 py-3 text-xs">
              <div className="flex items-center gap-2 text-ink">
                <EyeOff className="h-4 w-4 text-forest-700" aria-hidden="true" />
                <span>
                  {isEditablePhase ? (
                    <>
                      Kolom <strong>Stok Sistem</strong> dan <strong>Selisih</strong> disembunyikan
                      selama penghitungan fisik berlangsung.
                    </>
                  ) : (
                    <>
                      Kolom <strong>Stok Sistem</strong> dan <strong>Selisih</strong> hanya dapat
                      ditinjau oleh penyetuju opname hingga dokumen disetujui.
                    </>
                  )}
                </span>
              </div>
              <Badge tone="neutral">Tersembunyi (Mode Blind)</Badge>
            </div>
          )}

          {varianceSummary && !isEditablePhase && (
            <div className="grid gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-line bg-paper/45 px-3.5 py-2.5">
                <p className="text-[11px] text-ink-mute">Total Baris</p>
                <p className="font-mono text-base font-semibold text-ink">
                  {varianceSummary.countedCount} / {varianceSummary.total}
                </p>
              </div>
              <div className="rounded-xl border border-line bg-paper/45 px-3.5 py-2.5">
                <p className="text-[11px] text-ink-mute">Sesuai (0)</p>
                <p className="font-mono text-base font-semibold text-ink">
                  {varianceSummary.matchedCount}
                </p>
              </div>
              <div className="rounded-xl border border-forest-600/20 bg-forest-50/40 px-3.5 py-2.5">
                <p className="text-[11px] text-forest-800">Selisih Lebih (+)</p>
                <p className="font-mono text-base font-semibold text-forest-800">
                  {varianceSummary.surplusCount}
                </p>
              </div>
              <div className="rounded-xl border border-danger-600/20 bg-danger-50/40 px-3.5 py-2.5">
                <p className="text-[11px] text-danger-700">Selisih Kurang (-)</p>
                <p className="font-mono text-base font-semibold text-danger-700">
                  {varianceSummary.deficitCount}
                </p>
              </div>
            </div>
          )}

          {sc.lines.length === 0 ? (
            <Alert tone="info">
              Tidak ada baris saldo pada gudang ini saat sesi opname dibuat.
            </Alert>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-line bg-white">
              <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-paper/50 text-[11px] uppercase text-ink-mute">
                    <th className="px-3.5 py-2.5">Produk / Varian</th>
                    <th className="px-3.5 py-2.5">Batch</th>
                    {!hideBlindSystem && (
                      <th className="px-3.5 py-2.5 text-right">Stok Sistem</th>
                    )}
                    <th className="px-3.5 py-2.5 text-right">Hitungan Fisik</th>
                    {!hideBlindSystem && <th className="px-3.5 py-2.5 text-right">Selisih</th>}
                    <th className="px-3.5 py-2.5">Catatan / Alasan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {sc.lines.map((ln) => {
                    const draft = drafts[ln.id] ?? { counted_quantity: '', reason: '' };
                    const sysNum =
                      ln.system_quantity !== undefined ? Number(ln.system_quantity) : null;
                    const countedNum =
                      draft.counted_quantity.trim() !== '' ? Number(draft.counted_quantity) : null;
                    const liveVariance =
                      !hideBlindSystem &&
                      sysNum !== null &&
                      countedNum !== null &&
                      Number.isFinite(countedNum)
                        ? countedNum - sysNum
                        : ln.variance_quantity !== undefined && ln.variance_quantity !== null
                          ? Number(ln.variance_quantity)
                          : null;

                    return (
                      <tr key={ln.id}>
                        <td className="px-3.5 py-2.5">
                          <div className="font-medium text-ink">{ln.variant_name}</div>
                          <div className="font-mono text-[11px] text-ink-mute">
                            {ln.variant_sku}
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-ink-soft">
                          {ln.batch_number ?? 'Non-batch'}
                        </td>
                        {!hideBlindSystem && (
                          <td className="px-3.5 py-2.5 text-right font-mono font-medium text-ink">
                            {sysNum !== null ? sysNum : '—'}
                          </td>
                        )}
                        <td className="px-3.5 py-2.5 text-right">
                          {isEditablePhase && canExecute ? (
                            <DecimalUnitInput
                              aria-label={`Hitungan fisik ${ln.variant_name}`}
                              maxDecimals={4}
                              value={draft.counted_quantity}
                              placeholder="0"
                              className="ml-auto w-28 text-right font-mono"
                              onValueChange={(v) =>
                                setDrafts((prev) => ({
                                  ...prev,
                                  [ln.id]: { ...draft, counted_quantity: v },
                                }))
                              }
                            />
                          ) : (
                            <span className="font-mono font-semibold text-ink">
                              {ln.counted_quantity !== null ? Number(ln.counted_quantity) : '—'}
                            </span>
                          )}
                        </td>
                        {!hideBlindSystem && (
                          <td className="px-3.5 py-2.5 text-right font-mono font-semibold">
                            {liveVariance === null ? (
                              <span className="text-ink-mute">—</span>
                            ) : liveVariance > 0 ? (
                              <span className="text-forest-800">+{liveVariance}</span>
                            ) : liveVariance < 0 ? (
                              <span className="text-danger-600">{liveVariance}</span>
                            ) : (
                              <span className="text-ink-soft">0</span>
                            )}
                          </td>
                        )}
                        <td className="px-3.5 py-2.5">
                          {isEditablePhase && canExecute ? (
                            <Input
                              aria-label={`Catatan ${ln.variant_name}`}
                              value={draft.reason}
                              placeholder="Opsional (mis. kemasan penyok)"
                              className="min-w-[160px]"
                              onChange={(e) =>
                                setDrafts((prev) => ({
                                  ...prev,
                                  [ln.id]: { ...draft, reason: e.target.value },
                                }))
                              }
                            />
                          ) : (
                            <span className="text-ink-soft">{ln.reason || '—'}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </form>
      )}
    </Drawer>

    <ConfirmDialog
      open={confirmApproveOpen && Boolean(sc)}
      title="Setujui & posting stock opname?"
      description={
        sc
          ? `Menyetujui opname ${sc.count_number} (${sc.warehouse_name}) akan memposting seluruh penyesuaian selisih stok (${varianceSummary ? `${varianceSummary.countedCount} item terhitung, ${varianceSummary.surplusCount} lebih, ${varianceSummary.deficitCount} kurang` : `${sc.lines.length} baris`}) secara permanen ke buku besar inventaris.`
          : ''
      }
      confirmLabel="Ya, setujui & posting"
      loading={approveMut.isPending}
      onCancel={() => setConfirmApproveOpen(false)}
      onConfirm={() => {
        if (!sc) return;
        approveMut.mutate({ id: sc.id, version: sc.version });
      }}
    />
    </>
  );
}
