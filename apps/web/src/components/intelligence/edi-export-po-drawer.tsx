'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileOutput, ShoppingCart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Field, Select } from '@/components/ui/field';
import { Badge } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatCurrencyString, formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type { EligibleEdiPoItem } from './intelligence.types';

export function EdiExportPoDrawer({
  open,
  orgId,
  branchId,
  onClose,
}: {
  open: boolean;
  orgId: string;
  branchId: string | undefined;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [selectedPoId, setSelectedPoId] = useState('');

  useEffect(() => {
    setSelectedPoId('');
  }, [branchId]);

  useEffect(() => {
    if (!open) {
      setSelectedPoId('');
    }
  }, [open]);

  function handleClose() {
    if (exportMutation.isPending) return;
    setSelectedPoId('');
    onClose();
  }

  const poQuery = useQuery({
    queryKey: ['intelligence', orgId, branchId, 'edi-eligible-pos'],
    enabled: open && Boolean(branchId),
    queryFn: async () =>
      extractList<EligibleEdiPoItem>(
        (
          await apiRequest<EligibleEdiPoItem[]>('/intelligence/edi/eligible-purchase-orders', {
            organizationId: orgId,
            branchId,
          })
        ).data,
      ),
  });

  const exportMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/intelligence/edi/export-po/${selectedPoId}`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {},
      }),
    onSuccess: () => {
      toast.success('Purchase Order berhasil diekspor ke dokumen EDI keluar (PO_OUTBOUND).');
      setSelectedPoId('');
      onClose();
      void qc.invalidateQueries({ queryKey: ['intelligence', orgId, branchId, 'edi'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal mengekspor PO ke EDI.')),
  });

  const eligiblePos = poQuery.data ?? [];
  const selectedPo = eligiblePos.find((po) => po.id === selectedPoId) ?? null;

  const poOptions = eligiblePos.map((po) => ({
    value: po.id,
    label: `${po.po_number} · ${po.supplier_name} (${formatEnumLabel(po.status)})`,
  }));

  return (
    <Drawer
      open={open}
      onClose={handleClose}
      size="md"
      title="Ekspor Purchase Order ke EDI"
      description="Hasilkan dokumen elektronik PETCARE-JSON-EDI-1.0 (PO Keluar) dari PO yang sudah disetujui pada cabang ini."
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={exportMutation.isPending}
            onClick={handleClose}
          >
            Batal
          </Button>
          <Button
            type="button"
            loading={exportMutation.isPending}
            disabled={!selectedPoId}
            iconLeft={<FileOutput className="h-4 w-4" />}
            onClick={() => exportMutation.mutate()}
          >
            Ekspor ke EDI
          </Button>
        </>
      }
    >
      {poQuery.isError ? (
        <ErrorState error={poQuery.error} onRetry={() => void poQuery.refetch()} />
      ) : poQuery.isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : eligiblePos.length === 0 ? (
        <EmptyState
          compact
          icon={<ShoppingCart className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada PO yang siap diekspor"
          description="Hanya Purchase Order pada cabang aktif berstatus Disetujui, Dikirim ke Pemasok, Diterima Sebagian, atau Diterima yang dapat diekspor ke EDI."
        />
      ) : (
        <div className="space-y-4">
          <Field
            label="Pilih Purchase Order"
            htmlFor="edi-export-po"
            required
            hint="Menampilkan PO cabang aktif dengan status siap ekspor (bukan Draf / Dibatalkan)."
          >
            <Select
              id="edi-export-po"
              value={selectedPoId}
              options={poOptions}
              placeholder="Pilih PO untuk diekspor…"
              onChange={(e) => setSelectedPoId(e.target.value)}
            />
          </Field>

          {selectedPo && (
            <div className="space-y-2 rounded-xl border border-line bg-paper/45 p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold text-ink">{selectedPo.po_number}</span>
                <Badge tone="forest">{formatEnumLabel(selectedPo.status)}</Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1 text-ink-soft">
                <div>
                  <p className="text-[11px] text-ink-mute">Pemasok</p>
                  <p className="font-medium text-ink">{selectedPo.supplier_name}</p>
                </div>
                <div>
                  <p className="text-[11px] text-ink-mute">Total PO</p>
                  <p className="font-mono font-semibold text-ink">
                    {formatCurrencyString(selectedPo.total, selectedPo.currency_code)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-ink-mute">Dibuat</p>
                  <p>{formatDateTime(selectedPo.created_at)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-ink-mute">Estimasi Tiba</p>
                  <p>{selectedPo.expected_at ?? '—'}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}
