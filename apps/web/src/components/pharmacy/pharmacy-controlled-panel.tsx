'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowRight, Info, Pill, Printer } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState } from '@/components/ui/feedback';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { printControlledLogReportA4 } from '@/lib/print-document';
import type { ControlledLogItem, PharmacyControlledPanelProps } from './pharmacy.types';

export function PharmacyControlledPanel({
  orgId,
  orgSlug,
  branchId,
  branchName,
}: PharmacyControlledPanelProps) {
  const ctrlPagination = useServerPagination(10);

  const ctrlQuery = useQuery({
    queryKey: [
      'pharmacy',
      orgId,
      branchId,
      'controlled',
      ctrlPagination.page,
      ctrlPagination.pageSize,
    ],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(ctrlPagination.page),
        page_size: String(ctrlPagination.pageSize),
      });
      return apiRequest<{ items: ControlledLogItem[] }>(
        `/pharmacy/controlled-logs?${qs.toString()}`,
        {
          organizationId: orgId,
          branchId,
        },
      );
    },
  });

  const ctrlItems = extractList<ControlledLogItem>(ctrlQuery.data?.data);
  const ctrlMeta = ctrlPagination.resolveMeta(ctrlQuery.data?.meta, ctrlItems.length);

  function handlePrintReportA4() {
    printControlledLogReportA4({
      branch_name: branchName ?? null,
      items: ctrlItems.map((c) => ({
        variant_name: c.variant_name,
        action_type: c.action_type,
        batch_number: c.batch_number,
        quantity_delta: c.quantity_delta,
        balance_after: c.balance_after,
        occurred_at: c.occurred_at,
      })),
    });
  }

  return (
    <div className="space-y-6">
      {/* Info Box Sumber Data Mutasi Obat Terkontrol */}
      <section className="rounded-xl border border-forest-600/25 bg-forest-50/60 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-forest-700" aria-hidden="true" />
          <div className="min-w-0 space-y-2 text-sm text-ink">
            <h3 className="font-semibold text-forest-900">
              Sumber Data Buku Besar Mutasi Obat Terkontrol
            </h3>
            <p className="text-xs leading-relaxed text-ink-soft">
              Mutasi tercatat otomatis setiap kali produk berpenanda{' '}
              <em>Obat Terkontrol / Psikotropika</em> di{' '}
              <strong className="text-ink">Profil Obat &amp; Narkotika</strong> dikeluarkan melalui{' '}
              <strong className="text-ink">Resep/Dispensing</strong>,{' '}
              <strong className="text-ink">MAR Pemberian Obat</strong>, atau{' '}
              <strong className="text-ink">Pemakaian Bahan Bedah</strong>.
            </p>
            <div className="flex flex-wrap gap-2 pt-0.5">
              <Link
                href={`/org/${orgSlug}/pharmacy/profiles`}
                className="inline-flex items-center gap-1 rounded-lg border border-forest-700/20 bg-white px-3 py-1.5 text-xs font-medium text-forest-800 transition-colors hover:bg-forest-50"
              >
                Profil Obat &amp; Narkotika
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                href={`/org/${orgSlug}/pharmacy/prescriptions`}
                className="inline-flex items-center gap-1 rounded-lg border border-forest-700/20 bg-white px-3 py-1.5 text-xs font-medium text-forest-800 transition-colors hover:bg-forest-50"
              >
                Resep &amp; Label Obat
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                href={`/org/${orgSlug}/pharmacy/mar`}
                className="inline-flex items-center gap-1 rounded-lg border border-forest-700/20 bg-white px-3 py-1.5 text-xs font-medium text-forest-800 transition-colors hover:bg-forest-50"
              >
                MAR Pemberian Obat
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Panel
        title={`Catatan Mutasi Obat Terkontrol (${ctrlMeta.totalItems})`}
        description="Setiap pengeluaran obat narkotika/psikotropika/OOT tercatat otomatis beserta saldo akhir."
        actions={
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={ctrlItems.length === 0}
            iconLeft={<Printer className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={handlePrintReportA4}
          >
            Cetak Laporan A4
          </Button>
        }
      >
        {ctrlQuery.isError ? (
          <ErrorState error={ctrlQuery.error} onRetry={() => void ctrlQuery.refetch()} />
        ) : ctrlQuery.isLoading && ctrlItems.length === 0 ? (
          <p className="text-sm text-ink-soft">Memuat log mutasi obat terkontrol…</p>
        ) : ctrlItems.length === 0 ? (
          <EmptyState
            compact
            icon={<Pill className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada mutasi obat terkontrol"
            description="Mutasi akan muncul otomatis setelah obat berpenanda Terkontrol dikeluarkan lewat Dispensing, MAR, atau Bedah."
          />
        ) : (
          <div className="space-y-3">
            <ul className="divide-y divide-line rounded-xl border border-line bg-white text-sm">
              {ctrlItems.map((c) => (
                <li
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">{c.variant_name}</span>
                      <Badge tone="neutral">{formatEnumLabel(c.action_type)}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-mute">
                      Batch <span className="font-mono text-ink">{c.batch_number ?? '—'}</span> ·{' '}
                      {formatDateTime(c.occurred_at)}
                    </p>
                  </div>
                  <div className="text-right font-mono text-xs">
                    <div className="font-semibold text-danger-600">{c.quantity_delta}</div>
                    <div className="text-ink-mute">Saldo: {Number(c.balance_after)}</div>
                  </div>
                </li>
              ))}
            </ul>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                {...ctrlMeta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={ctrlPagination.setPage}
                onPageSizeChange={ctrlPagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
