'use client';

import { useQuery } from '@tanstack/react-query';
import { History, Printer, Search } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel, formatIdr } from '@/lib/format';

interface InvoiceHistoryRow {
  id: string;
  invoice_number: string;
  status: string;
  grand_total: string;
  amount_paid: string;
  created_at: string;
}

export function PosSalesHistoryInner({
  orgId,
  branchId,
}: {
  orgId: string;
  branchId: string | undefined;
}) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<InvoiceHistoryRow | null>(null);

  const query = useQuery({
    queryKey: ['pos', orgId, branchId, 'history'],
    queryFn: async () =>
      extractList<InvoiceHistoryRow>(
        (await apiRequest<unknown>('/invoices', { organizationId: orgId, branchId })).data,
      ),
  });

  const rows = (query.data ?? []).filter((r) =>
    !search.trim()
      ? true
      : r.invoice_number.toLowerCase().includes(search.trim().toLowerCase()) ||
        r.status.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <Panel
        title="Daftar Transaksi & Struk Penjualan"
        actions={
          <div className="relative w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor faktur atau status…"
              className="pl-9"
            />
          </div>
        }
      >
        {query.isLoading ? (
          <Skeleton className="h-44 w-full" />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<History className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada riwayat transaksi penjualan"
            description="Transaksi kasir POS dan faktur cabang akan tercatat otomatis di sini."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs uppercase text-ink-mute">
                  <th className="px-4 py-2.5">Nomor Faktur</th>
                  <th className="px-4 py-2.5">Tanggal</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                  <th className="px-4 py-2.5 text-right">Dibayar</th>
                  <th className="px-4 py-2.5 text-right">Struk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {rows.map((inv) => (
                  <tr key={inv.id} className="hover:bg-paper/30">
                    <td className="px-4 py-3 font-mono font-semibold text-ink">
                      {inv.invoice_number}
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-soft">
                      {formatDateTime(inv.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        tone={
                          inv.status === 'PAID' ? 'ok' : inv.status === 'VOID' ? 'danger' : 'warn'
                        }
                      >
                        {formatEnumLabel(inv.status)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right font-mono">{formatIdr(inv.grand_total)}</td>
                    <td className="px-4 py-3 text-right font-mono">{formatIdr(inv.amount_paid)}</td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        iconLeft={<Printer className="h-3.5 w-3.5" />}
                        onClick={() => setSelected(inv)}
                      >
                        Cetak Ulang
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {selected && (
        <Panel
          title={`Pratinjau Struk — ${selected.invoice_number}`}
          actions={
            <Button
              type="button"
              size="sm"
              iconLeft={<Printer className="h-3.5 w-3.5" />}
              onClick={() => window.print()}
            >
              Cetak Sekarang
            </Button>
          }
        >
          <div className="max-w-sm space-y-1.5 rounded-xl border border-dashed border-line-strong bg-paper/45 p-5 font-mono text-xs text-ink">
            <p className="text-center text-sm font-bold">PAWSNORA · STRUK RESMI</p>
            <p>Nomor: {selected.invoice_number}</p>
            <p>Waktu: {formatDateTime(selected.created_at)}</p>
            <p>Status: {formatEnumLabel(selected.status)}</p>
            <div className="border-t border-dashed border-line-strong pt-2">
              <p className="font-bold">Total Tagihan: {formatIdr(selected.grand_total)}</p>
              <p>Total Dibayar: {formatIdr(selected.amount_paid)}</p>
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}
