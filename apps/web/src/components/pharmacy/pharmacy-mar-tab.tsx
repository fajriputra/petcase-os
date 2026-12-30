'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Syringe, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState } from '@/components/ui/feedback';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { PharmacyMarCreateDrawer, PharmacyMarEditDrawer } from './pharmacy-mar-drawers';
import { MAR_ROUTE_LABELS } from './pharmacy.constants';
import type { MedAdminItem, PharmacyMarTabProps } from './pharmacy.types';

export function PharmacyMarTab({ orgId, orgSlug, branchId }: PharmacyMarTabProps) {
  const qc = useQueryClient();
  const [createDrawerOpen, setCreateDrawerOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<MedAdminItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MedAdminItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const marPagination = useServerPagination(10);

  const marQuery = useQuery({
    queryKey: ['pharmacy', orgId, branchId, 'mar', marPagination.page, marPagination.pageSize],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(marPagination.page),
        page_size: String(marPagination.pageSize),
      });
      return apiRequest<{ items: MedAdminItem[] }>(`/medication-administrations?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ deleted: true; id: string; stock_reversed: boolean }>(
        `/medication-administrations/${id}`,
        {
          method: 'DELETE',
          organizationId: orgId,
          branchId,
        },
      ),
    onSuccess: (res) => {
      const reversed = res.data?.stock_reversed;
      toast.success(
        reversed
          ? 'Catatan MAR dihapus dan stok gudang berhasil dikembalikan otomatis.'
          : 'Catatan MAR berhasil dihapus.',
      );
      setDeleteTarget(null);
      setDeleteError(null);
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, branchId, 'mar'] });
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, branchId, 'drug-batches'] });
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, branchId, 'fefo'] });
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, branchId, 'controlled'] });
      void qc.invalidateQueries({ queryKey: ['inventory', orgId, 'balances'] });
    },
    onError: (e) => {
      const msg = describeApiError(e, 'Gagal menghapus catatan MAR.');
      setDeleteError(msg);
      toast.error(msg);
    },
  });

  const marItems = extractList<MedAdminItem>(marQuery.data?.data);
  const marMeta = marPagination.resolveMeta(marQuery.data?.meta, marItems.length);

  return (
    <>
      <Panel
        title={`Riwayat Pemberian Obat MAR (${marMeta.totalItems})`}
        description="Log pemberian obat kepada pasien (Medication Administration Record) pada cabang aktif."
        actions={
          <Button
            type="button"
            size="sm"
            disabled={!branchId}
            iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => setCreateDrawerOpen(true)}
          >
            Catat Pemberian Obat
          </Button>
        }
      >
        {marQuery.isError ? (
          <ErrorState error={marQuery.error} onRetry={() => void marQuery.refetch()} />
        ) : marQuery.isLoading && marItems.length === 0 ? (
          <p className="text-sm text-ink-soft">Memuat riwayat pemberian obat (MAR)…</p>
        ) : marItems.length === 0 ? (
          <EmptyState
            compact
            icon={<Syringe className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada catatan MAR"
            description="Rekaman pemberian obat kepada pasien di cabang ini akan muncul di sini."
            action={
              <Button
                type="button"
                size="sm"
                disabled={!branchId}
                iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => setCreateDrawerOpen(true)}
              >
                Catat Pemberian Obat
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5">
              {marItems.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white p-3.5 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-ink">
                        {m.pet_name} — {m.variant_name}
                      </p>
                      <Badge tone="forest">{MAR_ROUTE_LABELS[m.route] ?? m.route}</Badge>
                      {m.source_warehouse_id ? (
                        <Badge tone="ochre">
                          Potong Stok{m.warehouse_name ? ` · ${m.warehouse_name}` : ''}
                        </Badge>
                      ) : (
                        <Badge tone="neutral">Obat Pasien</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-ink-soft">
                      Dosis:{' '}
                      <strong>
                        {Number(m.dose_quantity)} {m.dose_unit}
                      </strong>{' '}
                      · Petugas: {m.administered_by_name}
                      {m.notes ? ` · ${m.notes}` : ''}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-mute">
                      {formatDateTime(m.administered_at)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={!branchId}
                      iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() => setEditingRecord(m)}
                    >
                      Ubah
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={!branchId}
                      className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                      iconLeft={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteTarget(m);
                      }}
                    >
                      Hapus
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                {...marMeta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={marPagination.setPage}
                onPageSizeChange={marPagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      <PharmacyMarCreateDrawer
        open={createDrawerOpen}
        orgId={orgId}
        orgSlug={orgSlug}
        branchId={branchId}
        onClose={() => setCreateDrawerOpen(false)}
        onCreated={() => {
          setCreateDrawerOpen(false);
          marPagination.setPage(1);
        }}
      />

      <PharmacyMarEditDrawer
        record={editingRecord}
        orgId={orgId}
        branchId={branchId}
        onClose={() => setEditingRecord(null)}
        onUpdated={() => setEditingRecord(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        tone="danger"
        title="Hapus catatan pemberian obat (MAR)?"
        description={
          <div className="space-y-3">
            <p>
              Catatan pemberian{' '}
              <strong className="text-ink">
                {deleteTarget?.variant_name} ({deleteTarget ? Number(deleteTarget.dose_quantity) : ''}{' '}
                {deleteTarget?.dose_unit})
              </strong>{' '}
              untuk pasien <strong className="text-ink">{deleteTarget?.pet_name}</strong> akan
              dihapus.
            </p>
            {deleteTarget?.source_warehouse_id ? (
              <Alert tone="info">
                <strong>Pembalikan stok otomatis:</strong> Karena catatan MAR ini sebelumnya
                memotong stok gudang
                {deleteTarget.warehouse_name ? ` (${deleteTarget.warehouse_name})` : ''}, stok
                sebesar{' '}
                <strong>
                  {Number(deleteTarget.dose_quantity)} {deleteTarget.dose_unit}
                </strong>{' '}
                akan <strong>otomatis dikembalikan (stock reversal)</strong> ke gudang asal dan
                tercatat di buku besar mutasi.
              </Alert>
            ) : (
              <p className="text-xs text-ink-mute">
                Catatan MAR ini tidak memotong stok gudang (obat milik pasien sendiri).
              </p>
            )}
            {deleteError && <Alert tone="danger">{deleteError}</Alert>}
          </div>
        }
        confirmLabel={
          deleteTarget?.source_warehouse_id ? 'Ya, hapus & kembalikan stok' : 'Ya, hapus catatan'
        }
        loading={deleteMut.isPending}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={() => {
          if (deleteTarget) {
            setDeleteError(null);
            deleteMut.mutate(deleteTarget.id);
          }
        }}
      />
    </>
  );
}
