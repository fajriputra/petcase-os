'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertTriangle, Pill } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/feedback';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import type {
  ControlledLogItem,
  DrugBatchFefoItem,
  PharmacyExpiryControlledPanelProps,
} from './pharmacy.types';

export function PharmacyExpiryControlledPanel({
  orgId,
  branchId,
  canReadControlled,
}: PharmacyExpiryControlledPanelProps) {
  const fefoPagination = useServerPagination(10);
  const ctrlPagination = useServerPagination(10);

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

  const ctrlQuery = useQuery({
    queryKey: [
      'pharmacy',
      orgId,
      branchId,
      'controlled',
      ctrlPagination.page,
      ctrlPagination.pageSize,
    ],
    enabled: Boolean(branchId) && canReadControlled,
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

  const fefoItems = fefoQuery.data?.data.items ?? [];
  const fefoMeta = fefoPagination.resolveMeta(fefoQuery.data?.meta, fefoItems.length);
  const ctrlItems = ctrlQuery.data?.data.items ?? [];
  const ctrlMeta = ctrlPagination.resolveMeta(ctrlQuery.data?.meta, ctrlItems.length);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel
        title={`Antrean batch mendekati kedaluwarsa (${fefoMeta.totalItems})`}
        description="Diurutkan otomatis berdasarkan tanggal kedaluwarsa terdekat. Batch recall/kedaluwarsa diblokir saat dispensing."
      >
        {fefoQuery.isLoading && fefoItems.length === 0 ? (
          <p className="text-sm text-ink-soft">Memuat daftar kedaluwarsa obat…</p>
        ) : fefoItems.length === 0 ? (
          <EmptyState
            compact
            icon={<Pill className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada stok batch obat aktif"
          />
        ) : (
          <div className="space-y-3">
            <ul className="divide-y divide-line text-sm">
              {fefoItems.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-ink">{b.variant_name}</span>
                      {b.is_recalled && (
                        <Badge tone="clay">
                          <AlertTriangle className="mr-1 h-3 w-3" />
                          RECALLED
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-ink-mute">
                      Batch {b.batch_number} · {b.warehouse_name} · Exp: {b.expires_at ?? '—'}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-forest-800">
                    {Number(b.quantity_on_hand)}
                  </span>
                </li>
              ))}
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

      <Panel
        title={`Catatan mutasi obat terkontrol (${ctrlMeta.totalItems})`}
        description="Setiap pengeluaran obat narkotika/psikotropika/OOT tercatat otomatis beserta saldo akhir."
      >
        {!canReadControlled ? (
          <p className="text-sm text-ink-mute">Memerlukan izin `pharmacy.controlled.read`.</p>
        ) : ctrlQuery.isLoading && ctrlItems.length === 0 ? (
          <p className="text-sm text-ink-soft">Memuat log obat terkontrol...</p>
        ) : ctrlItems.length === 0 ? (
          <EmptyState
            compact
            icon={<Pill className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada mutasi obat terkontrol"
          />
        ) : (
          <div className="space-y-3">
            <ul className="divide-y divide-line text-sm">
              {ctrlItems.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div>
                    <span className="font-medium text-ink">{c.variant_name}</span>
                    <p className="text-xs text-ink-mute">
                      {c.action_type} · Batch {c.batch_number ?? '—'} ·{' '}
                      {formatDateTime(c.occurred_at)}
                    </p>
                  </div>
                  <div className="text-right font-mono text-xs">
                    <div className="text-danger-600">{c.quantity_delta}</div>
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
