'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pill, Printer } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { printDrugLabel } from '@/lib/print-document';
import { toast } from '@/stores/toast.store';
import { RX_STATUS_FILTER_OPTIONS, RX_STATUS_LABELS } from './pharmacy.constants';
import type { PharmacyPrescriptionsPanelProps, PrescriptionListItem } from './pharmacy.types';

export function PharmacyPrescriptionsPanel({
  orgId,
  branchId,
  canAuthorize,
}: PharmacyPrescriptionsPanelProps) {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const pagination = useServerPagination(10, statusFilter);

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

  const items = query.data?.data.items ?? [];
  const meta = pagination.resolveMeta(query.data?.meta, items.length);

  return (
    <Panel
      title={`Antrean resep farmasi (${meta.totalItems})`}
      description="Resep terpisah dari dispensing: otorisasi resep tidak pernah mengurangi stok gudang."
      actions={
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto print:hidden">
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={RX_STATUS_FILTER_OPTIONS}
            className="w-full sm:w-52"
            aria-label="Filter status resep"
          />
          <Button size="sm" variant="secondary" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            Cetak etiket / daftar
          </Button>
        </div>
      }
    >
      {query.isLoading && items.length === 0 ? (
        <p className="text-sm text-ink-soft">Memuat daftar resep...</p>
      ) : items.length === 0 ? (
        <EmptyState
          compact
          icon={<Pill className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada resep tercatat"
          description="Resep obat dari pemeriksaan dokter akan tampil di daftar ini."
        />
      ) : (
        <div className="space-y-3">
          {items.map((rx) => (
            <div key={rx.id} className="rounded-lg border border-line bg-white p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink">{rx.pet_name}</span>
                    <Badge tone={rx.status === 'DISPENSED' ? 'forest' : 'ochre'}>
                      {RX_STATUS_LABELS[rx.status] ?? rx.status}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-mute">{formatDateTime(rx.created_at)}</p>
                </div>
                {canAuthorize && (rx.status === 'DRAFT' || rx.status === 'PENDING_REVIEW') && (
                  <Button
                    size="sm"
                    onClick={() => authorizeMutation.mutate({ id: rx.id, version: rx.version })}
                    loading={authorizeMutation.isPending}
                  >
                    Otorisasi resep
                  </Button>
                )}
              </div>
              <ul className="mt-3 space-y-1.5 border-t border-line pt-2.5 text-xs">
                {rx.items.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong>{item.product_name}</strong> — {item.instructions}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-ink-soft">
                        Diserahkan {Number(item.quantity_dispensed)} /{' '}
                        {Number(item.quantity_prescribed)}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="print:hidden"
                        iconLeft={<Printer className="h-3 w-3" />}
                        onClick={() =>
                          printDrugLabel({
                            pet_name: rx.pet_name,
                            product_name: item.product_name,
                            instructions: item.instructions,
                            quantity: item.quantity_prescribed,
                          })
                        }
                      >
                        Etiket
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div className="overflow-hidden rounded-xl border border-line bg-white print:hidden">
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
  );
}
