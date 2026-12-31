'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Pencil, Plus, QrCode, Search, Trash2, UsersRound } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CustomerDetailDrawer } from '@/components/customers/customer-detail-drawer';
import { CustomerForm } from '@/components/customers/customer-form';
import {
  CUSTOMER_SORT_OPTIONS,
  CUSTOMER_STATUS_OPTIONS,
} from '@/components/customers/customers.constants';
import type { CustomerItem, CustomerListPayload } from '@/components/customers/customers.types';
import { DataTable } from '@/components/data-table';
import { ClinicQrCheckinDrawer } from '@/components/patients/clinic-qr-checkin-drawer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { toast } from '@/stores/toast.store';

export function CustomersPageContent({
  orgId,
  orgSlug,
  branchId,
  can,
}: {
  orgId: string;
  orgSlug: string;
  branchId?: string;
  can: (p: string) => boolean;
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const [isActive, setIsActive] = useState<string>('all');
  const [sort, setSort] = useState<string>('created_at');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [qrCheckinOpen, setQrCheckinOpen] = useState(false);
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<CustomerItem | null>(null);

  const editDetailQuery = useQuery({
    queryKey: ['customers', orgId, 'detail', editingCustomerId],
    enabled: Boolean(editingCustomerId),
    queryFn: async () =>
      (await apiRequest<CustomerItem>(`/customers/${editingCustomerId}`, { organizationId: orgId }))
        .data,
  });

  const isMobile = useIsMobile();
  const canManage = can('customer.manage');
  const canScanQr = canManage || can('patient.manage');
  const canPseudonymize = can('customer.privacy.pseudonymize');
  const filterKey = `${debouncedSearch.trim()}|${isActive}|${sort}`;
  const pagination = useServerPagination(10, filterKey);

  const query = useQuery({
    queryKey: [
      'customers',
      orgId,
      debouncedSearch.trim(),
      isActive,
      sort,
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        sort,
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('search', debouncedSearch.trim());
      if (isActive !== 'all') qs.set('is_active', isActive);
      const res = await apiRequest<CustomerListPayload>(`/customers?${qs.toString()}`, {
        organizationId: orgId,
      });
      return { items: res.data.items, pagination: res.meta };
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/customers/${id}`, { method: 'DELETE', organizationId: orgId }),
    onSuccess: () => {
      toast.success('Pelanggan berhasil dihapus dari daftar aktif.');
      setPendingDelete(null);
      void queryClient.invalidateQueries({ queryKey: ['customers', orgId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menghapus pelanggan.')),
  });

  const columns = useMemo<ColumnDef<CustomerItem>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-ink-soft">{row.original.code}</span>
        ),
      },
      {
        accessorKey: 'full_name',
        header: 'Nama pelanggan',
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => setSelectedId(row.original.id)}
            className="text-left font-medium text-ink hover:text-forest-700 hover:underline"
          >
            {row.original.full_name}
          </button>
        ),
      },
      {
        accessorKey: 'phone',
        header: 'Kontak',
        cell: ({ row }) => (
          <div className="text-xs">
            <div>{row.original.phone ?? '—'}</div>
            {row.original.email && <div className="text-ink-mute">{row.original.email}</div>}
          </div>
        ),
      },
      {
        accessorKey: 'pet_count',
        header: 'Hewan',
        cell: ({ row }) => <Badge tone="neutral">{row.original.pet_count ?? 0} ekor</Badge>,
      },
      {
        accessorKey: 'is_active',
        header: 'Status',
        cell: ({ row }) =>
          row.original.is_pseudonymized ? (
            <Badge tone="clay">Disamarkan</Badge>
          ) : (
            <Badge tone={row.original.is_active ? 'forest' : 'neutral'}>
              {row.original.is_active ? 'Aktif' : 'Nonaktif'}
            </Badge>
          ),
      },
      {
        accessorKey: 'created_at',
        header: 'Terdaftar',
        cell: ({ row }) => (
          <span className="text-xs text-ink-mute">{formatDateTime(row.original.created_at)}</span>
        ),
      },
      ...(canManage
        ? [
            {
              id: 'actions',
              header: '',
              enableSorting: false,
              cell: ({ row }) => (
                <div className="flex justify-end gap-1.5">
                  {!row.original.is_pseudonymized && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() => setEditingCustomerId(row.original.id)}
                    >
                      Ubah
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setPendingDelete(row.original)}
                    aria-label={`Hapus ${row.original.full_name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-danger-600" aria-hidden="true" />
                  </Button>
                </div>
              ),
            } as ColumnDef<CustomerItem>,
          ]
        : []),
    ],
    [canManage, orgSlug],
  );

  const rawItems = query.data?.items ?? [];
  const items = useMobileAccumulatedRows(rawItems, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: query.isPlaceholderData,
    getKey: (c) => c.id,
  });
  const meta = pagination.resolveMeta(query.data?.pagination, rawItems.length);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full max-w-sm flex-1 sm:min-w-[240px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, telepon, email, atau kode..."
              className="pl-9"
            />
          </div>
          <Select
            placeholder="Filter status pelanggan…"
            value={isActive}
            onChange={(e) => setIsActive(e.target.value)}
            className="w-40"
            aria-label="Filter status pelanggan"
            options={CUSTOMER_STATUS_OPTIONS}
          />
          <Select
            placeholder="Pilih urutkan pelanggan…"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="w-40"
            aria-label="Urutkan pelanggan"
            options={CUSTOMER_SORT_OPTIONS}
          />
        </div>

        {(canManage || canScanQr) && (
          <div className="flex flex-wrap items-center gap-2">
            {canScanQr && (
              <Button
                type="button"
                variant="secondary"
                iconLeft={<QrCode className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setQrCheckinOpen(true)}
              >
                Pindai QR Pawrent
              </Button>
            )}
            {canManage && (
              <Button
                type="button"
                iconLeft={<Plus className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setCreateOpen(true)}
              >
                Tambah Pelanggan
              </Button>
            )}
          </div>
        )}
      </div>

      <Panel flush>
        <DataTable
          columns={columns}
          data={items}
          isLoading={query.isLoading && items.length === 0}
          disablePagination
          emptyIcon={<UsersRound className="h-5 w-5" aria-hidden="true" />}
          emptyTitle="Belum ada pelanggan"
          emptyDescription="Tambahkan pemilik hewan pertama untuk mulai menjadwalkan layanan atau transaksi."
          emptyAction={
            canManage ? (
              <Button
                type="button"
                size="sm"
                iconLeft={<Plus className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setCreateOpen(true)}
              >
                Tambah Pelanggan
              </Button>
            ) : undefined
          }
        />
        {items.length > 0 && (
          <TablePagination
            {...meta}
            pageSizeOptions={[10, 25, 50]}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
            mobileInfinite={{
              enabled: true,
              loadedCount: items.length,
              isLoadingMore: query.isFetching && pagination.page > 1,
              onLoadMore: () => pagination.setPage(pagination.page + 1),
            }}
          />
        )}
      </Panel>

      <CustomerDetailDrawer
        open={Boolean(selectedId)}
        onClose={() => setSelectedId(null)}
        orgId={orgId}
        orgSlug={orgSlug}
        customerId={selectedId}
        canManage={canManage}
        canPseudonymize={canPseudonymize}
        onEdit={(customer) => setEditingCustomerId(customer.id)}
      />

      <Drawer
        open={createOpen}
        onClose={() => {
          if (!createSubmitting) setCreateOpen(false);
        }}
        size="lg"
        title="Tambah Pelanggan Baru"
        description="Kode pelanggan dibuat otomatis dan dapat digunakan lintas cabang."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={createSubmitting}
              onClick={() => setCreateOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" form="customer-create-form" loading={createSubmitting}>
              Simpan pelanggan
            </Button>
          </>
        }
      >
        <CustomerForm
          orgId={orgId}
          orgSlug={orgSlug}
          embedded
          formId="customer-create-form"
          hideFooter
          onSubmittingChange={setCreateSubmitting}
          onSuccess={() => setCreateOpen(false)}
          onCancel={() => setCreateOpen(false)}
        />
      </Drawer>

      <Drawer
        open={Boolean(editingCustomerId)}
        onClose={() => {
          if (!editSubmitting) setEditingCustomerId(null);
        }}
        size="lg"
        title="Ubah Data Pelanggan"
        description="Perbarui identitas, kontak, dan wilayah alamat pelanggan."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={editSubmitting}
              onClick={() => setEditingCustomerId(null)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="customer-edit-form"
              loading={editSubmitting}
              disabled={editDetailQuery.isLoading}
            >
              Simpan perubahan
            </Button>
          </>
        }
      >
        {editDetailQuery.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : (
          <CustomerForm
            orgId={orgId}
            orgSlug={orgSlug}
            editingCustomer={editDetailQuery.data ?? null}
            embedded
            formId="customer-edit-form"
            hideFooter
            onSubmittingChange={setEditSubmitting}
            onSuccess={() => setEditingCustomerId(null)}
            onCancel={() => setEditingCustomerId(null)}
          />
        )}
      </Drawer>

      <ClinicQrCheckinDrawer
        open={qrCheckinOpen}
        onClose={() => setQrCheckinOpen(false)}
        orgId={orgId}
        branchId={branchId}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) deleteMutation.mutate(pendingDelete.id);
        }}
        loading={deleteMutation.isPending}
        tone="danger"
        title="Hapus data pelanggan?"
        description={
          pendingDelete
            ? `Pelanggan "${pendingDelete.full_name}" akan dihapus dari daftar aktif. Riwayat transaksi dan rekam medis yang sudah tercatat tetap terjaga.`
            : null
        }
        confirmLabel="Ya, hapus pelanggan"
      />
    </div>
  );
}
