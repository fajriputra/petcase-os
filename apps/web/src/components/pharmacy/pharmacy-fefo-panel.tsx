'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, Info, Pill } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { EmptyState, ErrorState } from '@/components/ui/feedback';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import type { DrugBatchFefoItem, PharmacyFefoPanelProps } from './pharmacy.types';

function getExpiryStatus(expiresAt: string | null): { label: string; tone: 'clay' | 'warn' | 'forest' } | null {
  if (!expiresAt) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(`${expiresAt}T00:00:00`);
  if (Number.isNaN(exp.getTime())) return null;
  const diffDays = Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { label: 'Kedaluwarsa', tone: 'clay' };
  if (diffDays <= 30) return { label: `${diffDays} hari lagi`, tone: 'warn' };
  return null;
}

export function PharmacyFefoPanel({ orgId, orgSlug, branchId }: PharmacyFefoPanelProps) {
  const fefoPagination = useServerPagination(10);

  const fefoQuery = useQuery({
    queryKey: ['pharmacy', orgId, branchId, 'fefo', fefoPagination.page, fefoPagination.pageSize],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(fefoPagination.page),
        page_size: String(fefoPagination.pageSize),
      });
      return apiRequest<{ items: DrugBatchFefoItem[] }>(
        `/pharmacy/expiry-report?${qs.toString()}`,
        {
          organizationId: orgId,
          branchId,
        },
      );
    },
  });

  const fefoItems = extractList<DrugBatchFefoItem>(fefoQuery.data?.data);
  const fefoMeta = fefoPagination.resolveMeta(fefoQuery.data?.meta, fefoItems.length);

  return (
    <div className="space-y-6">
      {/* Info Box Sumber Data FEFO */}
      <section className="rounded-xl border border-forest-600/25 bg-forest-50/60 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-forest-700" aria-hidden="true" />
          <div className="min-w-0 space-y-2 text-sm text-ink">
            <h3 className="font-semibold text-forest-900">
              Sumber Data Antrean Batch Kedaluwarsa (FEFO)
            </h3>
            <p className="text-xs leading-relaxed text-ink-soft">
              Daftar antrean batch ini diisi otomatis dari penerimaan barang{' '}
              <strong className="text-ink">Purchase Order (PO) → Terima Barang (GRN)</strong> yang
              dilengkapi nomor batch &amp; tanggal kedaluwarsa (untuk produk dengan pelacakan
              batch/kedaluwarsa). Batch recall atau kedaluwarsa otomatis diblokir saat dispensing
              dan MAR.
            </p>
            <div className="pt-0.5">
              <Link
                href={`/org/${orgSlug}/inventory/purchase-orders`}
                className="inline-flex items-center gap-1 rounded-lg border border-forest-700/20 bg-white px-3 py-1.5 text-xs font-medium text-forest-800 transition-colors hover:bg-forest-50"
              >
                Buka Purchase Order (PO) &amp; Penerimaan Barang
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Panel
        title={`Antrean Batch Mendekati Kedaluwarsa (${fefoMeta.totalItems})`}
        description="Diurutkan otomatis berdasarkan tanggal kedaluwarsa terdekat (First-Expired, First-Out)."
      >
        {fefoQuery.isError ? (
          <ErrorState error={fefoQuery.error} onRetry={() => void fefoQuery.refetch()} />
        ) : fefoQuery.isLoading && fefoItems.length === 0 ? (
          <p className="text-sm text-ink-soft">Memuat daftar kedaluwarsa obat…</p>
        ) : fefoItems.length === 0 ? (
          <EmptyState
            compact
            icon={<Pill className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada stok batch obat aktif"
            description="Terima barang melalui Purchase Order (PO) dengan nomor batch & tanggal kedaluwarsa agar stok muncul di antrean FEFO."
          />
        ) : (
          <div className="space-y-3">
            <ul className="divide-y divide-line rounded-xl border border-line bg-white text-sm">
              {fefoItems.map((b) => {
                const expStatus = getExpiryStatus(b.expires_at);
                return (
                  <li
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-ink">{b.variant_name}</span>
                        <span className="font-mono text-xs text-ink-mute">{b.variant_sku}</span>
                        {b.is_recalled && (
                          <Badge tone="clay">
                            <AlertTriangle className="mr-1 h-3 w-3" aria-hidden="true" />
                            Recall
                          </Badge>
                        )}
                        {!b.is_recalled && expStatus && (
                          <Badge tone={expStatus.tone}>{expStatus.label}</Badge>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-ink-mute">
                        Batch <strong className="font-mono text-ink">{b.batch_number}</strong> ·{' '}
                        {b.warehouse_name} · Exp: {b.expires_at ?? '—'}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-semibold text-forest-800">
                      Sisa {Number(b.quantity_on_hand)}
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                {...fefoMeta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={fefoPagination.setPage}
                onPageSizeChange={fefoPagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
