'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FlaskConical, Pencil, Printer, Trash2 } from 'lucide-react';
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
import { printCompoundingLabel } from '@/lib/print-document';
import { toast } from '@/stores/toast.store';
import {
  PharmacyCompoundingCreateDrawer,
  PharmacyCompoundingEditDrawer,
} from './pharmacy-compounding-drawers';
import type { CompoundingRecordItem, PharmacyCompoundingPanelProps } from './pharmacy.types';

export function PharmacyCompoundingPanel({
  orgId,
  orgSlug,
  branchId,
  canCreateRecord,
}: PharmacyCompoundingPanelProps) {
  const qc = useQueryClient();

  const [createDrawerOpen, setCreateDrawerOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<CompoundingRecordItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CompoundingRecordItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const pagination = useServerPagination(10);

  const recordsQuery = useQuery({
    queryKey: [
      'pharmacy',
      orgId,
      branchId,
      'compounding-records',
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      return apiRequest<{ items: CompoundingRecordItem[] }>(
        `/pharmacy/compounding/records?${qs.toString()}`,
        {
          organizationId: orgId,
          branchId,
        },
      );
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/pharmacy/compounding/records/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: () => {
      toast.success('Catatan batch peracikan berhasil dihapus.');
      setDeleteTarget(null);
      setDeleteError(null);
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, branchId, 'compounding-records'] });
    },
    onError: (e) => {
      const msg = describeApiError(e, 'Gagal menghapus catatan batch peracikan.');
      setDeleteError(msg);
      toast.error(msg);
    },
  });

  const recordItems = extractList<CompoundingRecordItem>(recordsQuery.data?.data);
  const recordMeta = pagination.resolveMeta(recordsQuery.data?.meta, recordItems.length);

  return (
    <>
      <Panel
        title={`Riwayat Batch Peracikan & BUD (${recordMeta.totalItems})`}
        description="Log batch racikan yang telah disiapkan pada cabang aktif beserta tanggal batas pakai (Beyond-Use Date)."
        actions={
          canCreateRecord ? (
            <Button
              type="button"
              size="sm"
              disabled={!branchId}
              iconLeft={<FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => setCreateDrawerOpen(true)}
            >
              Catat Batch Peracikan
            </Button>
          ) : undefined
        }
      >
        {recordsQuery.isError ? (
          <ErrorState error={recordsQuery.error} onRetry={() => void recordsQuery.refetch()} />
        ) : recordsQuery.isLoading && recordItems.length === 0 ? (
          <p className="text-sm text-ink-soft">Memuat riwayat batch peracikan…</p>
        ) : recordItems.length === 0 ? (
          <EmptyState
            compact
            icon={<FlaskConical className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada batch racikan tercatat"
            description="Catat hasil peracikan obat untuk menerbitkan kode batch dan memantau Beyond-Use Date."
            action={
              canCreateRecord ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={!branchId}
                  iconLeft={<FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => setCreateDrawerOpen(true)}
                >
                  Catat Batch Peracikan
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5">
              {recordItems.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3.5 text-sm"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-mono text-xs font-semibold text-ink">{r.batch_code}</p>
                      {r.formula_code && <Badge tone="neutral">{r.formula_code}</Badge>}
                      <Badge tone="warn">BUD: {r.beyond_use_date}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-ink-soft">
                      {r.formula_name ?? 'Obat Racikan'} ·{' '}
                      <strong>
                        {Number(r.prepared_quantity)} {r.unit_label}
                      </strong>
                      {r.pet_name ? ` · Pasien: ${r.pet_name}` : ''}
                    </p>
                    {(r.notes || r.created_at) && (
                      <p className="mt-0.5 text-[11px] text-ink-mute">
                        {r.created_at ? formatDateTime(r.created_at) : ''}
                        {r.notes ? ` · ${r.notes}` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      iconLeft={<Printer className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() =>
                        printCompoundingLabel({
                          batch_code: r.batch_code,
                          formula_name: r.formula_name ?? r.formula_code ?? 'Obat Racikan',
                          prepared_quantity: String(Number(r.prepared_quantity)),
                          unit_label: r.unit_label,
                          beyond_use_date: r.beyond_use_date,
                          notes: r.notes ?? null,
                        })
                      }
                    >
                      Cetak Etiket BUD
                    </Button>
                    {canCreateRecord && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={!branchId}
                          iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => setEditingRecord(r)}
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
                            setDeleteTarget(r);
                          }}
                        >
                          Hapus
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                {...recordMeta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      <PharmacyCompoundingCreateDrawer
        open={createDrawerOpen}
        orgId={orgId}
        orgSlug={orgSlug}
        branchId={branchId}
        canCreateRecord={canCreateRecord}
        onClose={() => setCreateDrawerOpen(false)}
        onCreated={() => {
          setCreateDrawerOpen(false);
          pagination.setPage(1);
        }}
      />

      <PharmacyCompoundingEditDrawer
        record={editingRecord}
        orgId={orgId}
        branchId={branchId}
        onClose={() => setEditingRecord(null)}
        onUpdated={() => setEditingRecord(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        tone="danger"
        title="Hapus catatan batch peracikan?"
        description={
          <div className="space-y-3">
            <p>
              Batch racikan{' '}
              <strong className="font-mono text-ink">{deleteTarget?.batch_code}</strong> (
              {deleteTarget?.formula_name ?? 'Obat Racikan'} ·{' '}
              {deleteTarget ? `${Number(deleteTarget.prepared_quantity)} ${deleteTarget.unit_label}` : ''}
              ) akan dihapus permanen dari riwayat cabang ini.
            </p>
            {deleteError && <Alert tone="danger">{deleteError}</Alert>}
          </div>
        }
        confirmLabel="Ya, hapus batch"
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
