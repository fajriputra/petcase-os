'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardEdit, Eye, EyeOff, Package, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/feedback';
import { Field, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type { StockCountItem, StockCountTabProps, WarehouseItem } from './inventory.types';
import { StockCountDetailDrawer } from './stock-count-detail-drawer';
import { StockCountGuideBanner } from './stock-count-guide-banner';

export function StockCountTab({
  orgId,
  branchId,
  warehouses: warehousesProp,
  canExecute,
  canApprove,
}: StockCountTabProps) {
  const queryClient = useQueryClient();

  const warehousesQuery = useQuery({
    queryKey: ['inventory', orgId, 'warehouses', 'opname-lookup'],
    enabled: !warehousesProp,
    queryFn: async () =>
      extractList<WarehouseItem>(
        (
          await apiRequest<unknown>('/warehouses?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const warehouses = warehousesProp ?? warehousesQuery.data ?? [];

  const branchWarehouses = useMemo(() => {
    const active = warehouses.filter((w) => w.is_active !== false);
    if (!branchId) return active;
    return active.filter((w) => !w.branch_id || w.branch_id === branchId);
  }, [warehouses, branchId]);

  const [showForm, setShowForm] = useState(false);
  const [selectedWh, setSelectedWh] = useState(branchWarehouses[0]?.id ?? '');
  const [blindMode, setBlindMode] = useState<'DEFAULT' | 'BLIND' | 'OPEN'>('DEFAULT');
  const [activeCountId, setActiveCountId] = useState<string | null>(null);
  const [approvingCount, setApprovingCount] = useState<StockCountItem | null>(null);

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

  const stockCounts = extractList<StockCountItem>(query.data?.data);
  const meta = pagination.resolveMeta(query.data?.meta, stockCounts.length);

  const createMutation = useMutation({
    mutationFn: () => {
      const body: { warehouse_id?: string; is_blind_count?: boolean } = {
        warehouse_id: selectedWh || branchWarehouses[0]?.id,
      };
      if (blindMode === 'BLIND') {
        body.is_blind_count = true;
      } else if (blindMode === 'OPEN') {
        body.is_blind_count = false;
      }
      return apiRequest<StockCountItem>('/stock-counts', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body,
      });
    },
    onSuccess: (res) => {
      toast.success('Sesi stock opname baru dibuat.');
      setShowForm(false);
      setBlindMode('DEFAULT');
      void queryClient.invalidateQueries({ queryKey: ['inventory', orgId, 'stock-counts'] });
      if (res.data?.id) {
        setActiveCountId(res.data.id);
      }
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
      setApprovingCount(null);
      void queryClient.invalidateQueries({ queryKey: ['inventory', orgId] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menyetujui opname.'));
      setApprovingCount(null);
    },
  });

  const canCreate = canExecute && branchWarehouses.length > 0;

  return (
    <>
      <Panel
        title={`Riwayat dokumen stock opname (${meta.totalItems})`}
        description="Kelola sesi perhitungan stok fisik berkala dan persetujuan selisih ke buku besar."
        actions={
          canCreate ? (
            <Button
              type="button"
              size="sm"
              iconLeft={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                setBlindMode('DEFAULT');
                setShowForm(true);
              }}
            >
              Mulai Stock Opname
            </Button>
          ) : undefined
        }
      >
        <StockCountGuideBanner />

        {query.isLoading && stockCounts.length === 0 ? (
          <p className="text-sm text-ink-soft">Memuat stock opname…</p>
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
              {stockCounts.map((sc) => {
                const countedLines = sc.lines.filter((l) => l.counted_quantity !== null).length;
                const isInProgress = sc.status === 'IN_PROGRESS' || sc.status === 'DRAFT';
                const isReviewable = sc.status === 'SUBMITTED' || sc.status === 'APPROVED';

                return (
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
                        {sc.warehouse_name} · {countedLines}/{sc.lines.length} baris terisi ·{' '}
                        {formatDateTime(sc.created_at)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {canExecute && isInProgress && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            iconLeft={<ClipboardEdit className="h-3.5 w-3.5" />}
                            onClick={() => setActiveCountId(sc.id)}
                          >
                            Input Hitungan Fisik
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => submitMutation.mutate({ id: sc.id, version: sc.version })}
                            loading={submitMutation.isPending}
                          >
                            Ajukan
                          </Button>
                        </>
                      )}
                      {isReviewable && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          iconLeft={<Eye className="h-3.5 w-3.5" />}
                          onClick={() => setActiveCountId(sc.id)}
                        >
                          Tinjau Selisih
                        </Button>
                      )}
                      {canApprove && sc.status === 'SUBMITTED' && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={approveMutation.isPending}
                          onClick={() => setApprovingCount(sc)}
                        >
                          Setujui &amp; posting
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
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

      <Drawer
        open={showForm}
        onClose={() => !createMutation.isPending && setShowForm(false)}
        size="md"
        title="Mulai Stock Opname Baru"
        description="Pada mode Blind Opname, stok sistem disembunyikan di sisi server sampai dokumen diajukan."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={createMutation.isPending}
              onClick={() => setShowForm(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              onClick={() => createMutation.mutate()}
              loading={createMutation.isPending}
              iconLeft={<Plus className="h-4 w-4" />}
            >
              Buat Opname
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Gudang Opname" htmlFor="opname-wh" required>
            <Select
              id="opname-wh"
              placeholder="Pilih gudang opname…"
              value={selectedWh || branchWarehouses[0]?.id || ''}
              onChange={(e) => setSelectedWh(e.target.value)}
            >
              {branchWarehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Mode Blind Opname"
            htmlFor="opname-blind-mode"
            hint="Secara bawaan mengikuti kebijakan blind opname pada gudang terpilih atau pengaturan organisasi."
          >
            <Select
              id="opname-blind-mode"
              value={blindMode}
              options={[
                { value: 'DEFAULT', label: 'Ikuti Pengaturan Gudang / Organisasi (Bawaan)' },
                { value: 'BLIND', label: 'Wajib Blind (Sembunyikan Stok Sistem)' },
                { value: 'OPEN', label: 'Terbuka (Tampilkan Stok Sistem)' },
              ]}
              onChange={(e) => setBlindMode(e.target.value as 'DEFAULT' | 'BLIND' | 'OPEN')}
            />
          </Field>
        </div>
      </Drawer>

      <ConfirmDialog
        open={Boolean(approvingCount)}
        tone="primary"
        title="Setujui & posting stock opname?"
        description={
          approvingCount ? (
            <>
              Dokumen opname <strong>{approvingCount.count_number}</strong> pada gudang{' '}
              <strong>{approvingCount.warehouse_name}</strong> akan disetujui dan seluruh selisih
              stok langsung diposting ke buku besar inventaris secara permanen. Tindakan ini tidak
              dapat dibatalkan.
            </>
          ) : null
        }
        confirmLabel="Ya, setujui & posting"
        loading={approveMutation.isPending}
        onCancel={() => {
          if (!approveMutation.isPending) setApprovingCount(null);
        }}
        onConfirm={() => {
          if (approvingCount) {
            approveMutation.mutate({ id: approvingCount.id, version: approvingCount.version });
          }
        }}
      />

      <StockCountDetailDrawer
        open={Boolean(activeCountId)}
        orgId={orgId}
        countId={activeCountId}
        canExecute={canExecute}
        canApprove={canApprove}
        onClose={() => setActiveCountId(null)}
      />
    </>
  );
}
