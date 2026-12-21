'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Printer, Receipt } from 'lucide-react';
import { useMemo } from 'react';
import { DataTable } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime, formatMoney } from '@/lib/format';
import { printInvoiceDocument } from '@/lib/print-document';
import { toast } from '@/stores/toast.store';
import { INVOICE_STATUS_LABELS } from './finance.constants';
import type { InvoiceListItem } from './finance.types';

interface InvoicesPanelProps {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
  canVoid: boolean;
}

export function InvoicesPanel({ orgId, branchId, canManage, canVoid }: InvoicesPanelProps) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['finance', orgId, branchId, 'invoices'],
    enabled: Boolean(branchId),
    queryFn: async () =>
      (
        await apiRequest<{ items: InvoiceListItem[] }>('/invoices', {
          organizationId: orgId,
          branchId,
        })
      ).data.items,
  });

  const issueMutation = useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) =>
      apiRequest(`/invoices/${id}/issue`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        idempotencyKey: `issue-inv-${id}-v${version}`,
        body: { version },
      }),
    onSuccess: () => {
      toast.success('Faktur diterbitkan dengan nomor resmi.');
      void queryClient.invalidateQueries({ queryKey: ['finance', orgId, branchId, 'invoices'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menerbitkan faktur.')),
  });

  const voidMutation = useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) =>
      apiRequest(`/invoices/${id}/void`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        idempotencyKey: `void-inv-${id}-v${version}`,
        body: { version, void_reason: 'Dibatalkan oleh manajer keuangan cabang' },
      }),
    onSuccess: () => {
      toast.success('Faktur dibatalkan (VOID) dan klaim penagihan dilepaskan.');
      void queryClient.invalidateQueries({ queryKey: ['finance', orgId, branchId, 'invoices'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal membatalkan faktur.')),
  });

  const columns = useMemo<ColumnDef<InvoiceListItem>[]>(
    () => [
      {
        accessorKey: 'invoice_number',
        header: 'Nomor faktur',
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.invoice_number}</span>,
      },
      {
        accessorKey: 'customer_name',
        header: 'Pelanggan',
        cell: ({ row }) => (
          <span className="text-xs">{row.original.customer_name ?? 'Walk-in'}</span>
        ),
      },
      {
        accessorKey: 'grand_total',
        header: 'Total tagihan',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold">
            {formatMoney(row.original.grand_total, row.original.currency_code)}
          </span>
        ),
      },
      {
        accessorKey: 'amount_paid',
        header: 'Dibayar',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-forest-700">
            {formatMoney(row.original.amount_paid, row.original.currency_code)}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <Badge
            tone={
              row.original.status === 'PAID'
                ? 'forest'
                : row.original.status === 'VOIDED'
                  ? 'clay'
                  : 'ochre'
            }
          >
            {INVOICE_STATUS_LABELS[row.original.status] ?? row.original.status}
          </Badge>
        ),
      },
      {
        accessorKey: 'created_at',
        header: 'Dibuat',
        cell: ({ row }) => (
          <span className="text-xs text-ink-mute">{formatDateTime(row.original.created_at)}</span>
        ),
      },
      {
        id: 'actions',
        header: 'Aksi',
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1.5">
            <Button
              size="sm"
              variant="secondary"
              iconLeft={<Printer className="h-3.5 w-3.5" />}
              onClick={() => printInvoiceDocument(row.original)}
            >
              Cetak A4
            </Button>
            {canManage && row.original.status === 'DRAFT' && (
              <Button
                size="sm"
                onClick={() =>
                  issueMutation.mutate({ id: row.original.id, version: row.original.version })
                }
                loading={issueMutation.isPending}
              >
                Terbitkan
              </Button>
            )}
            {canVoid &&
              (row.original.status === 'DRAFT' || row.original.status === 'ISSUED') &&
              Number(row.original.amount_paid) === 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    voidMutation.mutate({ id: row.original.id, version: row.original.version })
                  }
                  loading={voidMutation.isPending}
                >
                  Void
                </Button>
              )}
          </div>
        ),
      },
    ],
    [canManage, canVoid, issueMutation, voidMutation],
  );

  return (
    <Panel flush>
      <DataTable
        columns={columns}
        data={query.data ?? []}
        isLoading={query.isLoading}
        emptyIcon={<Receipt className="h-5 w-5" aria-hidden="true" />}
        emptyTitle="Belum ada faktur pada cabang ini"
        emptyDescription="Faktur otomatis tercipta dari transaksi kasir atau penagihan layanan klinis."
      />
    </Panel>
  );
}
