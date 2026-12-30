'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FileText, Pencil, Pill, Plus, Printer, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState } from '@/components/ui/feedback';
import { Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { ApiClientError, apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime } from '@/lib/format';
import { printDrugLabel, printPrescriptionSheetA4 } from '@/lib/print-document';
import { toast } from '@/stores/toast.store';
import { PharmacyPrescriptionDrawer } from './pharmacy-prescription-drawer';
import { RX_STATUS_FILTER_OPTIONS, RX_STATUS_LABELS } from './pharmacy.constants';
import type { PharmacyPrescriptionsPanelProps, PrescriptionListItem } from './pharmacy.types';

function rxStatusBadgeTone(status: string): 'forest' | 'ok' | 'ochre' | 'clay' | 'neutral' {
  if (status === 'DISPENSED') return 'ok';
  if (status === 'AUTHORIZED') return 'forest';
  if (status === 'CANCELLED') return 'clay';
  if (status === 'DRAFT' || status === 'PENDING_REVIEW' || status === 'PARTIALLY_DISPENSED') {
    return 'ochre';
  }
  return 'neutral';
}

export function PharmacyPrescriptionsPanel({
  orgId,
  orgSlug,
  branchId,
  branchName,
  currentUserName,
  canCreate,
  canAuthorize,
}: PharmacyPrescriptionsPanelProps) {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const pagination = useServerPagination(10, statusFilter);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingRx, setEditingRx] = useState<PrescriptionListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PrescriptionListItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: [
      'pharmacy',
      orgId,
      'prescriptions',
      statusFilter,
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (statusFilter) qs.set('status', statusFilter);
      return apiRequest<{ items: PrescriptionListItem[] }>(`/prescriptions?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const authorizeMutation = useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) =>
      apiRequest(`/prescriptions/${id}/review`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { version },
      }),
    onSuccess: () => {
      toast.success('Resep disetujui dan siap masuk tahap penyiapan obat.');
      void queryClient.invalidateQueries({ queryKey: ['pharmacy', orgId, 'prescriptions'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengotorisasi resep.')),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/prescriptions/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: () => {
      toast.success('Draf resep berhasil dihapus.');
      setDeleteTarget(null);
      setDeleteError(null);
      void queryClient.invalidateQueries({ queryKey: ['pharmacy', orgId, 'prescriptions'] });
    },
    onError: (err) => {
      const fallback =
        err instanceof ApiClientError && err.status === 409
          ? 'Resep tidak dapat dihapus karena masih terhubung dengan data dispensing, peracikan, atau MAR.'
          : 'Gagal menghapus resep.';
      const msg =
        err instanceof ApiClientError && err.status === 409 && err.message
          ? err.message
          : describeApiError(err, fallback);
      setDeleteError(msg);
      toast.error(msg);
    },
  });

  const items = extractList<PrescriptionListItem>(query.data?.data);
  const meta = pagination.resolveMeta(query.data?.meta, items.length);

  function openCreateDrawer() {
    setEditingRx(null);
    setDrawerOpen(true);
  }

  function openEditDrawer(rx: PrescriptionListItem) {
    setEditingRx(rx);
    setDrawerOpen(true);
  }

  function closeDrawer() {
    setEditingRx(null);
    setDrawerOpen(false);
  }

  function handlePrintPrescriptionA4(rx: PrescriptionListItem) {
    printPrescriptionSheetA4({
      prescription_number: rx.prescription_number ?? `RX-${rx.id.slice(0, 8).toUpperCase()}`,
      branch_name: rx.branch_name ?? branchName ?? null,
      pet_name: rx.pet_name,
      owner_name: rx.owner_name ?? null,
      prescriber_name: rx.prescriber_name ?? currentUserName ?? 'Dokter Hewan',
      status_label: RX_STATUS_LABELS[rx.status] ?? rx.status,
      created_at: rx.created_at,
      notes: rx.notes,
      items: rx.items.map((it) => ({
        product_name: it.product_name,
        variant_name: it.variant_name ?? null,
        quantity: it.quantity_prescribed,
        instructions: it.instructions,
        dosage_notes: it.dosage_notes ?? null,
      })),
    });
  }

  return (
    <>
      <Panel
        title={`Antrean Resep Farmasi (${meta.totalItems})`}
        description="Resep terpisah dari dispensing: otorisasi resep tidak pernah mengurangi stok gudang."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={RX_STATUS_FILTER_OPTIONS}
              className="w-full sm:w-52"
              aria-label="Filter status resep"
            />
            {canCreate && (
              <Button
                type="button"
                size="sm"
                disabled={!branchId}
                iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={openCreateDrawer}
              >
                Buat Resep Baru
              </Button>
            )}
          </div>
        }
      >
        {query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : query.isLoading && items.length === 0 ? (
          <p className="text-sm text-ink-soft">Memuat daftar resep…</p>
        ) : items.length === 0 ? (
          <EmptyState
            compact
            icon={<Pill className="h-5 w-5" aria-hidden="true" />}
            title={statusFilter ? 'Tidak ada resep dengan status ini' : 'Belum ada resep tercatat'}
            description={
              statusFilter
                ? 'Coba pilih status resep lainnya pada filter di atas.'
                : 'Resep obat dari pemeriksaan dokter akan tampil di daftar ini.'
            }
            action={
              canCreate && !statusFilter ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={!branchId}
                  iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={openCreateDrawer}
                >
                  Buat Resep Baru
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            {items.map((rx) => {
              const rxNumber = rx.prescription_number ?? `RX-${rx.id.slice(0, 8).toUpperCase()}`;
              const isDraft = rx.status === 'DRAFT';

              return (
                <div key={rx.id} className="rounded-xl border border-line bg-white p-4 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-forest-800">
                          {rxNumber}
                        </span>
                        <span className="font-semibold text-ink">{rx.pet_name}</span>
                        <Badge tone={rxStatusBadgeTone(rx.status)}>
                          {RX_STATUS_LABELS[rx.status] ?? rx.status}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-ink-mute">
                        {formatDateTime(rx.created_at)}
                        {rx.owner_name ? ` · Pemilik: ${rx.owner_name}` : ''}
                      </p>
                      {rx.notes && (
                        <p className="mt-1 text-xs text-ink-soft">Catatan: {rx.notes}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        iconLeft={<FileText className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => handlePrintPrescriptionA4(rx)}
                      >
                        Cetak Resep A4
                      </Button>
                      {canCreate && isDraft && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={!branchId}
                            iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => openEditDrawer(rx)}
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
                              setDeleteTarget(rx);
                            }}
                          >
                            Hapus
                          </Button>
                        </>
                      )}
                      {canAuthorize && (isDraft || rx.status === 'PENDING_REVIEW') && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={!branchId}
                          iconLeft={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() =>
                            authorizeMutation.mutate({ id: rx.id, version: rx.version })
                          }
                          loading={
                            authorizeMutation.isPending && authorizeMutation.variables?.id === rx.id
                          }
                        >
                          Otorisasi Resep
                        </Button>
                      )}
                    </div>
                  </div>

                  <ul className="mt-3 space-y-2 border-t border-line pt-3 text-xs">
                    {rx.items.map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-paper/45 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="text-ink">
                            <strong>{item.product_name}</strong> — {item.instructions}
                          </p>
                          {item.dosage_notes && (
                            <p className="mt-0.5 text-[11px] text-ink-mute">
                              Catatan dosis: {item.dosage_notes}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-2.5">
                          <span className="font-mono text-ink-soft">
                            Diserahkan {Number(item.quantity_dispensed)} /{' '}
                            {Number(item.quantity_prescribed)}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            iconLeft={<Printer className="h-3 w-3" aria-hidden="true" />}
                            onClick={() =>
                              printDrugLabel({
                                pet_name: rx.pet_name,
                                product_name: item.product_name,
                                instructions: item.instructions,
                                dosage_notes: item.dosage_notes ?? null,
                                quantity: item.quantity_prescribed,
                                date_label: new Date(rx.created_at).toLocaleDateString('id-ID'),
                              })
                            }
                          >
                            Cetak Etiket
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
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

      <PharmacyPrescriptionDrawer
        open={drawerOpen}
        editingRx={editingRx}
        orgId={orgId}
        orgSlug={orgSlug}
        branchId={branchId}
        onClose={closeDrawer}
        onSaved={(isEdit) => {
          closeDrawer();
          if (!isEdit) pagination.setPage(1);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        tone="danger"
        title="Hapus draf resep ini?"
        description={
          <div className="space-y-3">
            <p>
              Draf resep{' '}
              <strong className="text-ink">
                {deleteTarget
                  ? (deleteTarget.prescription_number ??
                    `RX-${deleteTarget.id.slice(0, 8).toUpperCase()}`)
                  : ''}
              </strong>{' '}
              untuk pasien <strong className="text-ink">{deleteTarget?.pet_name}</strong> beserta
              seluruh baris obatnya akan dihapus permanen.
            </p>
            {deleteError && <Alert tone="danger">{deleteError}</Alert>}
          </div>
        }
        confirmLabel="Ya, hapus resep"
        loading={deleteMutation.isPending}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={() => {
          if (deleteTarget) {
            setDeleteError(null);
            deleteMutation.mutate(deleteTarget.id);
          }
        }}
      />
    </>
  );
}
