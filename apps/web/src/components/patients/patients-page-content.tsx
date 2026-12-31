'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { AlertTriangle, PawPrint, Pencil, Plus, QrCode, Search, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { ClinicQrCheckinDrawer } from '@/components/patients/clinic-qr-checkin-drawer';
import { PetCreateForm } from '@/components/patients/pet-create-form';
import { PetEditDrawer } from '@/components/patients/pet-edit-drawer';
import { PET_GENDER_LABELS } from '@/components/patients/patients.constants';
import type { PetListPayload, PetSummaryItem } from '@/components/patients/patients.types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';

export function PatientsPageContent({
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
  const [speciesId, setSpeciesId] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [qrCheckinOpen, setQrCheckinOpen] = useState(false);
  const [editingPet, setEditingPet] = useState<PetSummaryItem | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PetSummaryItem | null>(null);
  const isMobile = useIsMobile();
  const canManage = can('patient.manage');
  const canScanQr = canManage || can('customer.manage');
  const filterKey = `${debouncedSearch.trim()}|${speciesId}`;
  const pagination = useServerPagination(10, filterKey);

  const speciesQuery = useQuery({
    queryKey: ['catalogs', 'species', orgId],
    queryFn: async () =>
      (
        await apiRequest<{ id: string; code: string; name: string }[]>('/catalogs/species', {
          organizationId: orgId,
        })
      ).data,
  });

  const petsQuery = useQuery({
    queryKey: [
      'pets',
      orgId,
      debouncedSearch.trim(),
      speciesId,
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('search', debouncedSearch.trim());
      if (speciesId) qs.set('species_id', speciesId);
      const res = await apiRequest<PetListPayload>(`/pets?${qs.toString()}`, {
        organizationId: orgId,
      });
      return { items: res.data.items, pagination: res.meta };
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/pets/${id}`, { method: 'DELETE', organizationId: orgId }),
    onSuccess: () => {
      toast.success('Pasien hewan berhasil dihapus dari daftar aktif.');
      setPendingDelete(null);
      void queryClient.invalidateQueries({ queryKey: ['pets', orgId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menghapus data pasien hewan.')),
  });

  const columns = useMemo<ColumnDef<PetSummaryItem>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Pasien hewan',
        cell: ({ row }) => (
          <Link
            href={`/org/${orgSlug}/patients/${row.original.id}`}
            className="font-semibold text-ink hover:text-forest-700 hover:underline"
          >
            {row.original.name}
          </Link>
        ),
      },
      {
        accessorKey: 'species_name',
        header: 'Spesies / Ras',
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-medium text-ink">{row.original.species_name}</div>
            <div className="text-ink-mute">
              {row.original.breed_name ?? '—'} ·{' '}
              {PET_GENDER_LABELS[row.original.gender] ?? row.original.gender}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'primary_owner',
        header: 'Pemilik utama',
        cell: ({ row }) =>
          row.original.primary_owner ? (
            <div className="text-xs">
              <div className="font-medium">{row.original.primary_owner.customer_name}</div>
              <div className="text-ink-mute">
                {row.original.primary_owner.customer_phone ??
                  row.original.primary_owner.customer_code}
              </div>
            </div>
          ) : (
            <span className="text-xs text-ink-mute">—</span>
          ),
      },
      {
        accessorKey: 'latest_weight_kg',
        header: 'Berat terakhir',
        cell: ({ row }) => (
          <span className="font-mono text-xs">
            {row.original.latest_weight_kg
              ? `${Number(row.original.latest_weight_kg).toFixed(2)} kg`
              : '—'}
          </span>
        ),
      },
      {
        accessorKey: 'active_allergy_count',
        header: 'Peringatan',
        cell: ({ row }) =>
          (row.original.active_allergy_count ?? 0) > 0 ? (
            <Badge tone="clay">
              <AlertTriangle className="mr-1 h-3 w-3" />
              {row.original.active_allergy_count} alergi
            </Badge>
          ) : (
            <Badge tone="neutral">Aman</Badge>
          ),
      },
      ...(canManage
        ? [
            {
              id: 'actions',
              header: '',
              enableSorting: false,
              cell: ({ row }) => (
                <div className="flex justify-end gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setEditingPet(row.original)}
                    aria-label={`Ubah ${row.original.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5 text-ink-soft" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setPendingDelete(row.original)}
                    aria-label={`Hapus ${row.original.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-danger-600" aria-hidden="true" />
                  </Button>
                </div>
              ),
            } as ColumnDef<PetSummaryItem>,
          ]
        : []),
    ],
    [canManage, orgSlug],
  );

  const rawItems = petsQuery.data?.items ?? [];
  const items = useMobileAccumulatedRows(rawItems, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: petsQuery.isPlaceholderData,
    getKey: (p) => p.id,
  });
  const meta = pagination.resolveMeta(petsQuery.data?.pagination, rawItems.length);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full max-w-sm flex-1 sm:min-w-[240px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama hewan, microchip, atau pemilik..."
              className="pl-9"
            />
          </div>
          <Select
            placeholder="Semua spesies"
            value={speciesId}
            onChange={(e) => setSpeciesId(e.target.value)}
            className="w-44"
            aria-label="Filter spesies"
          >
            <option value="">Semua spesies</option>
            {(speciesQuery.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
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
                Tambah Pasien
              </Button>
            )}
          </div>
        )}
      </div>

      <Panel flush>
        <DataTable
          columns={columns}
          data={items}
          isLoading={petsQuery.isLoading && items.length === 0}
          disablePagination
          emptyIcon={<PawPrint className="h-5 w-5" aria-hidden="true" />}
          emptyTitle="Belum ada pasien hewan"
          emptyDescription="Daftarkan hewan peliharaan untuk mencatat profil klinis, alergi, berat badan, dan janji temu."
          emptyAction={
            canManage ? (
              <Button
                type="button"
                size="sm"
                iconLeft={<Plus className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setCreateOpen(true)}
              >
                Tambah Pasien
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
              isLoadingMore: petsQuery.isFetching && pagination.page > 1,
              onLoadMore: () => pagination.setPage(pagination.page + 1),
            }}
          />
        )}
      </Panel>

      <Drawer
        open={createOpen}
        onClose={() => {
          if (!createSubmitting) setCreateOpen(false);
        }}
        size="lg"
        title="Tambah Pasien Hewan"
        description="Pasien baru akan langsung ditautkan ke pemilik utamanya."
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
            <Button type="submit" form="pet-create-form" loading={createSubmitting}>
              Simpan pasien
            </Button>
          </>
        }
      >
        <PetCreateForm
          orgId={orgId}
          orgSlug={orgSlug}
          embedded
          formId="pet-create-form"
          hideFooter
          onSubmittingChange={setCreateSubmitting}
          onSuccess={() => setCreateOpen(false)}
          onCancel={() => setCreateOpen(false)}
        />
      </Drawer>

      <PetEditDrawer
        open={Boolean(editingPet)}
        onClose={() => setEditingPet(null)}
        orgId={orgId}
        pet={editingPet}
      />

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
        title="Hapus pasien hewan?"
        description={
          pendingDelete
            ? `Data pasien "${pendingDelete.name}" akan dihapus dari daftar aktif. Rekam medis historis yang sudah tercatat tetap tersimpan aman.`
            : null
        }
        confirmLabel="Ya, hapus pasien"
      />
    </div>
  );
}
