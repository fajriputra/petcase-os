'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Package, Plus } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime, formatEnumLabel, formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type { ProcurementTabProps, PurchaseOrderItem, SupplierItem } from './inventory.types';
import { SupplierReturnsPanel } from './supplier-returns-panel';

export function ProcurementTab({
  orgId,
  branchId,
  canManageSuppliers,
  canApprovePo,
}: ProcurementTabProps) {
  const queryClient = useQueryClient();
  const [supCode, setSupCode] = useState('');
  const [supName, setSupName] = useState('');

  const suppliersQuery = useQuery({
    queryKey: ['procurement', orgId, 'suppliers'],
    queryFn: async () =>
      (await apiRequest<{ items: SupplierItem[] }>('/suppliers', { organizationId: orgId })).data
        .items,
  });

  const poPagination = useServerPagination(10);

  const poQuery = useQuery({
    queryKey: ['procurement', orgId, branchId, 'pos', poPagination.page, poPagination.pageSize],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(poPagination.page),
        page_size: String(poPagination.pageSize),
      });
      return apiRequest<{ items: PurchaseOrderItem[] }>(`/purchase-orders?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const poItems = poQuery.data?.data.items ?? [];
  const poMeta = poPagination.resolveMeta(poQuery.data?.meta, poItems.length);

  const createSupMutation = useMutation({
    mutationFn: () =>
      apiRequest('/suppliers', {
        method: 'POST',
        organizationId: orgId,
        body: { code: supCode.trim().toUpperCase(), name: supName.trim() },
      }),
    onSuccess: () => {
      toast.success('Pemasok baru ditambahkan.');
      setSupCode('');
      setSupName('');
      void queryClient.invalidateQueries({ queryKey: ['procurement', orgId, 'suppliers'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menambahkan pemasok.')),
  });

  const approvePoMutation = useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) =>
      apiRequest(`/purchase-orders/${id}/approve`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { version },
      }),
    onSuccess: () => {
      toast.success('Pesanan pembelian (PO) disetujui.');
      void queryClient.invalidateQueries({ queryKey: ['procurement', orgId, branchId, 'pos'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyetujui PO.')),
  });

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Pemasok (Suppliers)">
          {canManageSuppliers && (
            <div className="mb-4 flex flex-wrap gap-2">
              <Input
                placeholder="Kode (SUP-01)"
                value={supCode}
                onChange={(e) => setSupCode(e.target.value)}
                className="w-36"
              />
              <Input
                placeholder="Nama pemasok"
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                className="flex-1"
              />
              <Button
                size="sm"
                disabled={supCode.trim().length < 2 || supName.trim().length < 2}
                loading={createSupMutation.isPending}
                onClick={() => createSupMutation.mutate()}
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah
              </Button>
            </div>
          )}
          {!suppliersQuery.data || suppliersQuery.data.length === 0 ? (
            <EmptyState
              compact
              icon={<Package className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada pemasok terdaftar"
            />
          ) : (
            <ul className="divide-y divide-line text-sm">
              {suppliersQuery.data.map((s) => (
                <li key={s.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <span className="font-mono text-xs text-ink-mute">{s.code}</span>
                    <div className="font-medium text-ink">{s.name}</div>
                  </div>
                  <span className="text-xs text-ink-mute">{s.phone ?? s.email ?? '—'}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title={`Pesanan pembelian (Purchase Orders · ${poMeta.totalItems})`}>
          {poItems.length === 0 ? (
            <EmptyState
              compact
              icon={<Package className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada pesanan pembelian"
            />
          ) : (
            <div className="space-y-3">
              <ul className="divide-y divide-line text-sm">
                {poItems.map((po) => (
                  <li
                    key={po.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold">{po.po_number}</span>
                        <Badge tone={po.status === 'RECEIVED' ? 'forest' : 'ochre'}>
                          {formatEnumLabel(po.status)}
                        </Badge>
                      </div>
                      <p className="text-xs text-ink-mute">
                        {po.supplier_name} · {formatMoney(po.total, po.currency_code)} ·{' '}
                        {formatDateTime(po.created_at)}
                      </p>
                    </div>
                    {canApprovePo && po.status === 'DRAFT' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={approvePoMutation.isPending}
                        onClick={() => approvePoMutation.mutate({ id: po.id, version: po.version })}
                      >
                        Setujui PO
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
              <div className="overflow-hidden rounded-xl border border-line bg-white">
                <TablePagination
                  {...poMeta}
                  pageSizeOptions={[10, 25, 50]}
                  onPageChange={poPagination.setPage}
                  onPageSizeChange={poPagination.setPageSize}
                />
              </div>
            </div>
          )}
        </Panel>
      </div>
      <div className="mt-6">
        <SupplierReturnsPanel
          orgId={orgId}
          branchId={branchId}
          suppliers={suppliersQuery.data ?? []}
          canReceive={canApprovePo || canManageSuppliers}
        />
      </div>
    </>
  );
}
