'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCheck, Download, Lock, Pencil, Percent, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatIdr } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type { EfakturItem } from './accounting.types';
import {
  downloadAuthenticatedCsv,
  formatEfakturStatusLabel,
  formatNpwpDisplay,
} from './accounting.utils';
import { EfakturFormDrawer } from './efaktur-form-drawer';

interface EfakturPanelProps {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}

export function EfakturPanel({ orgId, branchId, canManage }: EfakturPanelProps) {
  const qc = useQueryClient();

  const [taxPeriodFilter, setTaxPeriodFilter] = useState('');
  const pagination = useServerPagination(10, taxPeriodFilter);

  const [formOpen, setFormOpen] = useState(false);
  const [editingEfaktur, setEditingEfaktur] = useState<EfakturItem | null>(null);
  const [deletingEfaktur, setDeletingEfaktur] = useState<EfakturItem | null>(null);
  const [markExportOpen, setMarkExportOpen] = useState(false);
  const [downloadingCsv, setDownloadingCsv] = useState(false);

  const efakturQuery = useQuery({
    queryKey: [
      'accounting',
      orgId,
      'efaktur',
      taxPeriodFilter,
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (taxPeriodFilter) qs.set('tax_period', taxPeriodFilter);
      const res = await apiRequest<unknown>(`/accounting/efaktur?${qs.toString()}`, {
        organizationId: orgId,
      });
      return { items: extractList<EfakturItem>(res.data), meta: res.meta };
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ deleted: boolean; id: string }>(`/accounting/efaktur/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      toast.success('Data e-Faktur Pajak berhasil dihapus.');
      setDeletingEfaktur(null);
      void qc.invalidateQueries({ queryKey: ['accounting', orgId, 'efaktur'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menghapus e-Faktur Pajak.')),
  });

  const markExportedMutation = useMutation({
    mutationFn: () => {
      const qs = new URLSearchParams();
      if (taxPeriodFilter) qs.set('tax_period', taxPeriodFilter);
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return apiRequest<{ updated_count: number; tax_period: string | null }>(
        `/accounting/efaktur/mark-exported${suffix}`,
        {
          method: 'POST',
          organizationId: orgId,
          body: {},
        },
      );
    },
    onSuccess: (res) => {
      const count = res.data.updated_count;
      if (count > 0) {
        toast.success(`${count} e-Faktur berhasil ditandai Sudah Diekspor ke DJP dan dikunci.`);
      } else {
        toast.info('Tidak ada e-Faktur berstatus Siap Ekspor pada filter masa pajak ini.');
      }
      setMarkExportOpen(false);
      void qc.invalidateQueries({ queryKey: ['accounting', orgId, 'efaktur'] });
    },
    onError: (err) =>
      toast.error(describeApiError(err, 'Gagal menandai e-Faktur sebagai sudah diekspor.')),
  });

  async function handleDownloadCsv() {
    setDownloadingCsv(true);
    try {
      const qs = new URLSearchParams();
      if (taxPeriodFilter) qs.set('tax_period', taxPeriodFilter);
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      await downloadAuthenticatedCsv({
        path: `/accounting/efaktur/export.csv${suffix}`,
        organizationId: orgId,
        branchId,
        fallbackFilename: `djp-efaktur-${taxPeriodFilter || new Date().toISOString().slice(0, 7)}.csv`,
      });
      toast.success('File CSV e-Faktur DJP berhasil diunduh.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengunduh CSV e-Faktur DJP.');
    } finally {
      setDownloadingCsv(false);
    }
  }

  const items = efakturQuery.data?.items ?? [];
  const meta = pagination.resolveMeta(efakturQuery.data?.meta, items.length);

  function openCreateDrawer() {
    setEditingEfaktur(null);
    setFormOpen(true);
  }

  function openEditDrawer(item: EfakturItem) {
    setEditingEfaktur(item);
    setFormOpen(true);
  }

  return (
    <>
      <Panel
        title={`e-Faktur Pajak Pertambahan Nilai (PPN DJP) (${meta.totalItems})`}
        description="Kelola Nomor Seri Faktur Pajak (NSFP), ekspor CSV format DJP/Coretax, dan kunci faktur yang sudah dilaporkan."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="flex items-center gap-1.5">
              <Input
                type="month"
                value={taxPeriodFilter}
                onChange={(e) => setTaxPeriodFilter(e.target.value)}
                aria-label="Filter masa pajak"
                title="Filter Masa Pajak (YYYY-MM)"
                className="h-9 w-40"
              />
              {taxPeriodFilter && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setTaxPeriodFilter('')}
                  title="Tampilkan semua masa pajak"
                  iconLeft={<X className="h-3.5 w-3.5" />}
                >
                  Semua
                </Button>
              )}
            </div>

            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={downloadingCsv}
              iconLeft={<Download className="h-3.5 w-3.5" />}
              onClick={() => void handleDownloadCsv()}
            >
              Ekspor CSV DJP
            </Button>

            {canManage && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  iconLeft={<CheckCheck className="h-3.5 w-3.5" />}
                  onClick={() => setMarkExportOpen(true)}
                >
                  Tandai Sudah Diekspor
                </Button>
                <Button
                  type="button"
                  size="sm"
                  iconLeft={<Plus className="h-3.5 w-3.5" />}
                  onClick={openCreateDrawer}
                >
                  Buat e-Faktur
                </Button>
              </>
            )}
          </div>
        }
      >
        {efakturQuery.isLoading && items.length === 0 ? (
          <Skeleton className="h-44 w-full" />
        ) : items.length === 0 ? (
          <EmptyState
            compact
            icon={<Percent className="h-5 w-5" aria-hidden="true" />}
            title={
              taxPeriodFilter
                ? `Belum ada e-Faktur pada masa pajak ${taxPeriodFilter}`
                : 'Belum ada e-Faktur diterbitkan'
            }
            description="Klik 'Buat e-Faktur' untuk mencatat faktur pajak PPN dari faktur penjualan atau input manual."
          />
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-xl border border-line bg-white">
              <table className="min-w-full divide-y divide-line text-sm">
                <thead className="bg-paper/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  <tr>
                    <th className="px-4 py-3">No. Seri (NSFP)</th>
                    <th className="px-4 py-3">Masa Pajak</th>
                    <th className="px-4 py-3">Pembeli &amp; NPWP</th>
                    <th className="px-4 py-3 text-right">DPP</th>
                    <th className="px-4 py-3 text-right">PPN</th>
                    <th className="px-4 py-3">Status</th>
                    {canManage && <th className="px-4 py-3 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((ef) => {
                    const isReady = ef.status === 'READY';
                    return (
                      <tr key={ef.id} className="hover:bg-paper/35">
                        <td className="whitespace-nowrap px-4 py-3">
                          <p className="font-mono font-semibold text-ink">
                            {ef.faktur_serial_number}
                          </p>
                          {ef.invoice_number && (
                            <p className="mt-0.5 text-[11px] text-ink-mute">
                              Faktur: <span className="font-mono">{ef.invoice_number}</span>
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-ink-soft">
                          {ef.tax_period}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-ink">{ef.buyer_name}</p>
                          <p className="font-mono text-xs text-ink-mute">
                            {formatNpwpDisplay(ef.buyer_npwp)}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-ink">
                          {formatIdr(ef.dpp_amount)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-forest-800">
                          {formatIdr(ef.ppn_amount)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <Badge tone={isReady ? 'warn' : 'ok'}>
                            {formatEfakturStatusLabel(ef.status)}
                          </Badge>
                        </td>
                        {canManage && (
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            {isReady ? (
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  iconLeft={<Pencil className="h-3.5 w-3.5" />}
                                  onClick={() => openEditDrawer(ef)}
                                >
                                  Edit
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                                  iconLeft={<Trash2 className="h-3.5 w-3.5" />}
                                  onClick={() => setDeletingEfaktur(ef)}
                                >
                                  Hapus
                                </Button>
                              </div>
                            ) : (
                              <span
                                title="e-Faktur yang sudah ditandai ekspor ke DJP terkunci dan tidak dapat diubah atau dihapus."
                                className="inline-flex items-center gap-1 rounded-lg bg-paper-deep px-2.5 py-1 text-xs font-medium text-ink-mute"
                              >
                                <Lock className="h-3 w-3" aria-hidden="true" />
                                Terkunci
                              </span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                {...meta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      <EfakturFormDrawer
        open={formOpen}
        orgId={orgId}
        branchId={branchId}
        efaktur={editingEfaktur}
        onClose={() => setFormOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(deletingEfaktur)}
        tone="danger"
        title="Hapus e-Faktur Pajak?"
        description={
          deletingEfaktur
            ? `Data e-Faktur ${deletingEfaktur.faktur_serial_number} (${deletingEfaktur.buyer_name}) akan dihapus secara permanen.`
            : ''
        }
        confirmLabel="Ya, Hapus e-Faktur"
        loading={deleteMutation.isPending}
        onCancel={() => setDeletingEfaktur(null)}
        onConfirm={() => deletingEfaktur && deleteMutation.mutate(deletingEfaktur.id)}
      />

      <ConfirmDialog
        open={markExportOpen}
        tone="primary"
        title="Tandai e-Faktur Sudah Diekspor ke DJP?"
        description={
          taxPeriodFilter
            ? `Seluruh e-Faktur berstatus Siap Ekspor pada masa pajak ${taxPeriodFilter} akan ditandai Sudah Diekspor dan dikunci permanen sehingga tidak dapat diubah atau dihapus lagi.`
            : 'Seluruh e-Faktur berstatus Siap Ekspor di semua masa pajak akan ditandai Sudah Diekspor dan dikunci permanen sehingga tidak dapat diubah atau dihapus lagi.'
        }
        confirmLabel="Ya, Tandai Sudah Diekspor"
        loading={markExportedMutation.isPending}
        onCancel={() => setMarkExportOpen(false)}
        onConfirm={() => markExportedMutation.mutate()}
      />
    </>
  );
}
