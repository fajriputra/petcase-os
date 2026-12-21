'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pill, Printer } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { printDrugLabel } from '@/lib/print-document';
import { toast } from '@/stores/toast.store';
import { RX_STATUS_LABELS } from './pharmacy.constants';
import type { PrescriptionListItem } from './pharmacy.types';

interface PharmacyPrescriptionsPanelProps {
  orgId: string;
  branchId: string | undefined;
  canAuthorize: boolean;
}

export function PharmacyPrescriptionsPanel({
  orgId,
  branchId,
  canAuthorize,
}: PharmacyPrescriptionsPanelProps) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['pharmacy', orgId, 'prescriptions'],
    queryFn: async () =>
      (
        await apiRequest<{ items: PrescriptionListItem[] }>('/prescriptions', {
          organizationId: orgId,
          branchId,
        })
      ).data.items,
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

  return (
    <Panel
      title="Antrean resep farmasi"
      description="Resep terpisah dari dispensing: otorisasi resep tidak pernah mengurangi stok gudang."
      actions={
        <Button
          size="sm"
          variant="secondary"
          onClick={() => window.print()}
          className="print:hidden"
        >
          <Printer className="h-3.5 w-3.5" />
          Cetak etiket / daftar
        </Button>
      }
    >
      {query.isLoading ? (
        <p className="text-sm text-ink-soft">Memuat daftar resep...</p>
      ) : !query.data || query.data.length === 0 ? (
        <EmptyState
          compact
          icon={<Pill className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada resep tercatat"
          description="Resep obat dari pemeriksaan dokter akan tampil di daftar ini."
        />
      ) : (
        <div className="space-y-3">
          {query.data.map((rx) => (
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
        </div>
      )}
    </Panel>
  );
}
