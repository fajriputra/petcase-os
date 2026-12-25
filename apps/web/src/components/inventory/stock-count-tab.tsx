'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { EyeOff, Package, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type { StockCountItem, StockCountTabProps } from './inventory.types';

export function StockCountTab({
  orgId,
  branchId,
  warehouses,
  canExecute,
  canApprove,
}: StockCountTabProps) {
  const queryClient = useQueryClient();
  const branchWarehouses = useMemo(() => {
    if (!branchId) return warehouses;
    const matched = warehouses.filter((w) => !w.branch_id || w.branch_id === branchId);
    return matched.length > 0 ? matched : warehouses;
  }, [warehouses, branchId]);
  const [selectedWh, setSelectedWh] = useState(branchWarehouses[0]?.id ?? '');
  const [blindMode, setBlindMode] = useState(true);

  useEffect(() => {
    if (!branchWarehouses.some((w) => w.id === selectedWh)) {
      setSelectedWh(branchWarehouses[0]?.id ?? '');
    }
  }, [branchWarehouses, selectedWh]);

  const pagination = useServerPagination(10);

  const query = useQuery({
    queryKey: ['inventory', orgId, 'stock-counts', pagination.page, pagination.pageSize],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      return apiRequest<{ items: StockCountItem[] }>(`/stock-counts?${qs.toString()}`, {
        organizationId: orgId,
      });
    },
  });

  const stockCounts = query.data?.data.items ?? [];
  const meta = pagination.resolveMeta(query.data?.meta, stockCounts.length);

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest('/stock-counts', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { warehouse_id: selectedWh || branchWarehouses[0]?.id, is_blind_count: blindMode },
      }),
    onSuccess: () => {
      toast.success('Sesi stock opname baru dibuat.');
      void queryClient.invalidateQueries({ queryKey: ['inventory', orgId, 'stock-counts'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memulai stock opname.')),
  });

  const submitMutation = useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) =>
      apiRequest(`/stock-counts/${id}/submit`, {
        method: 'POST',
        organizationId: orgId,
        body: { version },
      }),
    onSuccess: () => {
      toast.success('Stock opname diajukan untuk persetujuan.');
      void queryClient.invalidateQueries({ queryKey: ['inventory', orgId, 'stock-counts'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengajukan opname.')),
  });

  const approveMutation = useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) =>
      apiRequest(`/stock-counts/${id}/approve`, {
        method: 'POST',
        organizationId: orgId,
        idempotencyKey: `approve-sc-${id}-v${version}`,
        body: { version },
      }),
    onSuccess: () => {
      toast.success('Opname disetujui dan selisih stok dicatat ke ledger.');
      void queryClient.invalidateQueries({ queryKey: ['inventory', orgId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyetujui opname.')),
  });

  return (
    <div className="space-y-5">
      {canExecute && branchWarehouses.length > 0 && (
        <Panel
          title="Mulai stock opname baru"
          description="Pada mode Blind Opname, stok sistem disembunyikan di sisi server sampai dokumen diajukan."
        >
          <div className="flex flex-wrap items-center gap-3">
            <Select
              placeholder="Pilih gudang opname…"
              value={selectedWh || branchWarehouses[0]?.id || ''}
              onChange={(e) => setSelectedWh(e.target.value)}
              className="w-full sm:w-64"
              aria-label="Pilih gudang opname"
            >
              {branchWarehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </Select>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={blindMode}
                onChange={(e) => setBlindMode(e.target.checked)}
                className="h-4 w-4 rounded border-line text-forest-700"
              />
              Mode Blind Opname
            </label>
            <Button onClick={() => createMutation.mutate()} loading={createMutation.isPending}>
              <Plus className="h-4 w-4" />
              Buat opname
            </Button>
          </div>
        </Panel>
      )}

      <Panel title={`Riwayat dokumen stock opname (${meta.totalItems})`}>
        {query.isLoading && stockCounts.length === 0 ? (
          <p className="text-sm text-ink-soft">Memuat stock opname...</p>
        ) : stockCounts.length === 0 ? (
          <EmptyState
            compact
            icon={<Package className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada sesi stock opname"
            description="Mulai sesi perhitungan stok fisik berkala untuk menjaga keakuratan inventaris."
          />
        ) : (
          <div className="space-y-3">
            <ul className="divide-y divide-line">
              {stockCounts.map((sc) => (
                <li
                  key={sc.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-ink">{sc.count_number}</span>
                      <Badge tone={sc.status === 'APPROVED' ? 'forest' : 'ochre'}>
                        {formatEnumLabel(sc.status)}
                      </Badge>
                      {sc.is_blind_count && (
                        <Badge tone="neutral">
                          <EyeOff className="mr-1 h-3 w-3" />
                          Blind
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-ink-mute">
                      {sc.warehouse_name} · {sc.lines.length} baris ·{' '}
                      {formatDateTime(sc.created_at)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {canExecute && sc.status === 'IN_PROGRESS' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => submitMutation.mutate({ id: sc.id, version: sc.version })}
                        loading={submitMutation.isPending}
                      >
                        Ajukan
                      </Button>
                    )}
                    {canApprove && sc.status === 'SUBMITTED' && (
                      <Button
                        size="sm"
                        onClick={() => approveMutation.mutate({ id: sc.id, version: sc.version })}
                        loading={approveMutation.isPending}
                      >
                        Setujui & posting
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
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
    </div>
  );
}
