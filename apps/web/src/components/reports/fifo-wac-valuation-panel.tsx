'use client';

import { useQuery } from '@tanstack/react-query';
import { Layers } from 'lucide-react';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { formatIdr } from '@/lib/format';
import type { FifoWacValuationPanelProps, FifoWacValuationSummary } from './reports.types';

export function FifoWacValuationPanel({ orgId }: FifoWacValuationPanelProps) {
  const query = useQuery({
    queryKey: ['inventory', orgId, 'valuation-fifo-wac'],
    queryFn: async () =>
      (
        await apiRequest<FifoWacValuationSummary>('/inventory/valuation-fifo-wac', {
          organizationId: orgId,
        })
      ).data,
  });

  if (query.isLoading) return <Skeleton className="h-44 w-full" />;
  if (query.isError) {
    return (
      <Panel
        title="Valuasi Biaya Persediaan Akuntansi (FIFO & WAC)"
        description="Dihitung langsung dari lapisan biaya penerimaan stok (InventoryCostLayer)."
      >
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </Panel>
    );
  }
  const items = query.data?.items ?? [];

  return (
    <Panel
      title="Valuasi Biaya Persediaan Akuntansi (FIFO & WAC)"
      description="Dihitung langsung dari lapisan biaya penerimaan stok (InventoryCostLayer)."
    >
      {items.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada lapisan biaya FIFO/WAC"
          description="Lapisan biaya terbentuk otomatis setiap kali penerimaan stok atau GRN dicatat dengan harga pokok."
        />
      ) : (
        <>
          <div className="space-y-2.5 md:hidden">
            {items.map((row) => (
              <div
                key={`${row.product_variant_id}-${row.warehouse_name}`}
                className="space-y-2 rounded-xl border border-line bg-paper/35 p-3.5 text-xs"
              >
                <div>
                  <p className="text-sm font-semibold text-ink">{row.product_name}</p>
                  <p className="font-mono text-[11px] text-ink-mute">
                    {row.sku} · {row.warehouse_name}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 border-t border-line/70 pt-2">
                  <div>
                    <p className="text-[11px] text-ink-mute">Qty Sisa</p>
                    <p className="font-mono font-semibold text-ink">{row.remaining_qty}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-ink-mute">Layer Aktif</p>
                    <p className="font-mono font-semibold text-ink">{row.active_layers_count}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-ink-mute">Harga WAC</p>
                    <p className="font-mono font-semibold text-ink">
                      {formatIdr(row.weighted_average_unit_cost)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-ink-mute">Nilai FIFO</p>
                    <p className="font-mono font-bold text-forest-800">
                      {formatIdr(row.fifo_total_value)}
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
                  <th className="px-4 py-2">SKU / Produk</th>
                  <th className="px-4 py-2">Gudang</th>
                  <th className="px-4 py-2 text-right">Qty Sisa</th>
                  <th className="px-4 py-2 text-right">Harga Rata-Rata (WAC)</th>
                  <th className="px-4 py-2 text-right">Nilai FIFO</th>
                  <th className="px-4 py-2 text-right">Layer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {items.map((row) => (
                  <tr key={`${row.product_variant_id}-${row.warehouse_name}`}>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-ink">{row.product_name}</p>
                      <p className="font-mono text-xs text-ink-mute">{row.sku}</p>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-ink-soft">{row.warehouse_name}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{row.remaining_qty}</td>
                    <td className="px-4 py-2.5 text-right font-mono">
                      {formatIdr(row.weighted_average_unit_cost)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-forest-800">
                      {formatIdr(row.fifo_total_value)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono">{row.active_layers_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Panel>
  );
}
