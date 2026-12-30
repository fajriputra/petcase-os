'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { CalendarClock, Eye, Pencil, Plus, Search, ShieldCheck, Syringe, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Alert } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import type { MyOrganizationSummary } from '@/components/workspace-shell.types';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { usePetCombobox } from '@/hooks/use-entity-comboboxes';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { printVaccinationCardA4 } from '@/lib/print-document';
import { toast } from '@/stores/toast.store';
import { ClinicalPreviewModal } from './clinical-preview-modal';
import {
  VACCINATION_CREATE_INITIAL,
  VACCINATION_DUE_FILTER_OPTIONS,
  VACCINATION_EDIT_INITIAL,
} from './clinical.constants';
import {
  createVaccinationSchema,
  updateVaccinationSchema,
  type CreateVaccinationValues,
  type UpdateVaccinationValues,
} from './clinical.schemas';
import type { VaccinationItem } from './clinical.types';
import {
  applyApiError,
  formatDateOnlyId,
  getBoosterDueMeta,
  getClinicalLocalIsoDate,
} from './clinical.utils';

const VACCINATION_FORM_FIELDS = [
  'pet_id',
  'vaccine_name',
  'manufacturer',
  'batch_number',
  'dose_description',
  'administered_at',
  'next_due_date',
  'notes',
] as const;

const VACCINATION_EDIT_FIELDS = [
  'vaccine_name',
  'manufacturer',
  'batch_number',
  'dose_description',
  'administered_at',
  'next_due_date',
  'is_shared_with_customer',
  'notes',
] as const;

export function VaccinationsRegistryInner({
  orgId,
  orgSlug,
  orgName: orgNameProp,
  branchId,
  activeBranchName: activeBranchNameProp,
  canManage = true,
}: {
  orgId: string;
  orgSlug: string;
  orgName?: string;
  branchId: string | undefined;
  activeBranchName?: string;
  canManage?: boolean;
}) {
  const queryClient = useQueryClient();
  const cachedOrg = queryClient
    .getQueryData<MyOrganizationSummary[]>(['me', 'organizations'])
    ?.find((o) => o.organization_id === orgId);
  const resolvedOrgName = orgNameProp ?? cachedOrg?.name;
  const resolvedBranchName =
    activeBranchNameProp ?? cachedOrg?.branches.find((b) => b.id === branchId)?.name;
  const isMobile = useIsMobile();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const [dueFilter, setDueFilter] = useState<'ALL' | 'UPCOMING' | 'OVERDUE'>('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<VaccinationItem | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [deletingItem, setDeletingItem] = useState<VaccinationItem | null>(null);
  const [previewItem, setPreviewItem] = useState<VaccinationItem | null>(null);

  const filterKey = `${debouncedSearch.trim()}|${dueFilter}`;
  const pagination = useServerPagination(10, filterKey);

  const form = useZodForm(createVaccinationSchema, {
    ...VACCINATION_CREATE_INITIAL,
    administered_at: getClinicalLocalIsoDate(),
  });
  const editForm = useZodForm(updateVaccinationSchema, VACCINATION_EDIT_INITIAL);
  const resetEditForm = editForm.reset;
  const petCombo = usePetCombobox(orgId, { enabled: formOpen });

  const listQuery = useQuery({
    queryKey: [
      'vaccinations',
      orgId,
      branchId,
      debouncedSearch.trim(),
      dueFilter,
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
        due_filter: dueFilter,
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      const res = await apiRequest<{ items: VaccinationItem[] }>(
        `/vaccinations?${qs.toString()}`,
        {
          organizationId: orgId,
          branchId,
        },
      );
      return { items: res.data.items ?? [], pagination: res.meta };
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreateVaccinationValues) =>
      apiRequest<VaccinationItem>('/vaccinations', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          pet_id: values.pet_id,
          vaccine_name: values.vaccine_name.trim(),
          manufacturer: values.manufacturer?.trim() || undefined,
          batch_number: values.batch_number?.trim() || undefined,
          dose_description: values.dose_description?.trim() || undefined,
          administered_at: values.administered_at
            ? `${values.administered_at}T00:00:00+07:00`
            : undefined,
          next_due_date: values.next_due_date || undefined,
          notes: values.notes?.trim() || undefined,
        },
      }),
    onMutate: () => setCreateError(null),
    onSuccess: (res) => {
      toast.success('Catatan vaksinasi berhasil disimpan.');
      form.reset({
        ...VACCINATION_CREATE_INITIAL,
        administered_at: getClinicalLocalIsoDate(),
      });
      setCreateError(null);
      setFormOpen(false);
      pagination.setPage(1);
      setPreviewItem(res.data);
      void queryClient.invalidateQueries({ queryKey: ['vaccinations', orgId] });
    },
    onError: (err) => {
      const msg = applyApiError(
        err,
        form.setFieldError,
        VACCINATION_FORM_FIELDS,
        'Gagal menyimpan catatan vaksinasi.',
      );
      setCreateError(msg);
      toast.error(msg);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, values }: { id: string; values: UpdateVaccinationValues }) =>
      apiRequest<VaccinationItem>(`/vaccinations/${id}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: {
          vaccine_name: values.vaccine_name.trim(),
          manufacturer: values.manufacturer?.trim() ? values.manufacturer.trim() : null,
          batch_number: values.batch_number?.trim() ? values.batch_number.trim() : null,
          dose_description: values.dose_description?.trim() ? values.dose_description.trim() : null,
          administered_at: values.administered_at
            ? `${values.administered_at}T00:00:00+07:00`
            : undefined,
          next_due_date: values.next_due_date ? values.next_due_date : null,
          is_shared_with_customer: values.is_shared_with_customer,
          notes: values.notes?.trim() ? values.notes.trim() : null,
        },
      }),
    onMutate: () => setEditError(null),
    onSuccess: (res) => {
      toast.success('Catatan vaksinasi berhasil diperbarui.');
      setEditError(null);
      setEditingItem(null);
      if (previewItem?.id === res.data.id) {
        setPreviewItem(res.data);
      }
      void queryClient.invalidateQueries({ queryKey: ['vaccinations', orgId] });
    },
    onError: (err) => {
      const msg = applyApiError(
        err,
        editForm.setFieldError,
        VACCINATION_EDIT_FIELDS,
        'Gagal memperbarui catatan vaksinasi.',
      );
      setEditError(msg);
      toast.error(msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/vaccinations/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: (_res, id) => {
      toast.success('Catatan vaksinasi berhasil dihapus.');
      setDeletingItem(null);
      if (previewItem?.id === id) {
        setPreviewItem(null);
      }
      void queryClient.invalidateQueries({ queryKey: ['vaccinations', orgId] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus catatan vaksinasi.'));
    },
  });

  const openCreateForm = () => {
    form.reset({
      ...VACCINATION_CREATE_INITIAL,
      administered_at: getClinicalLocalIsoDate(),
    });
    setCreateError(null);
    setFormOpen(true);
  };

  const openEditForm = useCallback(
    (item: VaccinationItem) => {
      resetEditForm({
        vaccine_name: item.vaccine_name,
        manufacturer: item.manufacturer ?? '',
        batch_number: item.batch_number ?? '',
        dose_description: item.dose_description ?? '',
        administered_at: item.administered_at
          ? getClinicalLocalIsoDate(new Date(item.administered_at))
          : '',
        next_due_date: item.next_due_date ? item.next_due_date.slice(0, 10) : '',
        is_shared_with_customer: item.is_shared_with_customer ?? true,
        notes: item.notes ?? '',
      });
      setEditError(null);
      setEditingItem(item);
    },
    [resetEditForm],
  );

  const columns = useMemo<ColumnDef<VaccinationItem>[]>(
    () => [
      {
        accessorKey: 'pet_name',
        header: 'Pasien & pemilik',
        cell: ({ row }) => (
          <div className="text-xs">
            <Link
              href={`/org/${orgSlug}/patients/${row.original.pet_id}`}
              className="font-semibold text-ink hover:text-forest-700 hover:underline"
            >
              {row.original.pet_name}
            </Link>
            <div className="text-ink-mute">
              {row.original.owner_name ?? '—'}
              {row.original.species_name ? ` · ${row.original.species_name}` : ''}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'vaccine_name',
        header: 'Vaksin & batch',
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-semibold text-ink">{row.original.vaccine_name}</div>
            <div className="text-ink-mute">
              {[
                row.original.manufacturer,
                row.original.batch_number ? `Batch ${row.original.batch_number}` : null,
                row.original.dose_description,
              ]
                .filter(Boolean)
                .join(' · ') || '—'}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'administered_at',
        header: 'Tanggal vaksin',
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-medium text-ink">
              {formatDateTime(row.original.administered_at)}
            </div>
            <div className="text-ink-mute">
              {row.original.administered_by_name ?? '—'}
              {row.original.branch_name ? ` · ${row.original.branch_name}` : ''}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'next_due_date',
        header: 'Jadwal booster',
        cell: ({ row }) => {
          const due = getBoosterDueMeta(row.original.next_due_date);
          return (
            <div className="space-y-1 text-xs">
              <div className="font-medium text-ink">
                {formatDateOnlyId(row.original.next_due_date)}
              </div>
              <Badge tone={due.tone}>{due.label}</Badge>
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setPreviewItem(row.original)}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              Pratinjau &amp; Cetak Kartu
            </Button>
            {canManage && branchId && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => openEditForm(row.original)}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Ubah
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                  onClick={() => setDeletingItem(row.original)}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Hapus
                </Button>
              </>
            )}
          </div>
        ),
      },
    ],
    [orgSlug, branchId, canManage, openEditForm],
  );

  const rawItems = listQuery.data?.items ?? [];
  const items = useMobileAccumulatedRows(rawItems, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: listQuery.isPlaceholderData,
    getKey: (v) => v.id,
  });
  const meta = pagination.resolveMeta(listQuery.data?.pagination, rawItems.length);
  const vaccineNameLen = form.values.vaccine_name.trim().length;

  return (
    <div className="space-y-5">
      {/* Toolbar & Primary Action */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full max-w-sm flex-1 sm:min-w-[230px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari pasien, pemilik, vaksin, batch, produsen…"
              className="pl-9"
              aria-label="Cari riwayat vaksinasi"
            />
          </div>

          <Select
            value={dueFilter}
            options={VACCINATION_DUE_FILTER_OPTIONS}
            onChange={(e) => setDueFilter(e.target.value as 'ALL' | 'UPCOMING' | 'OVERDUE')}
            className="w-full sm:w-60"
            aria-label="Filter status jadwal booster"
          />
        </div>

        {canManage && (
          <Button type="button" onClick={openCreateForm} disabled={!branchId}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Catat Vaksinasi Baru
          </Button>
        )}
      </div>

      {/* Daftar Riwayat Vaksinasi Tersimpan */}
      <Panel flush>
        <DataTable
          columns={columns}
          data={items}
          isLoading={listQuery.isLoading && items.length === 0}
          disablePagination
          emptyIcon={<Syringe className="h-5 w-5" aria-hidden="true" />}
          emptyTitle={
            debouncedSearch.trim() || dueFilter !== 'ALL'
              ? 'Tidak ada catatan vaksinasi yang cocok'
              : 'Belum ada riwayat vaksinasi tersimpan'
          }
          emptyDescription={
            debouncedSearch.trim() || dueFilter !== 'ALL'
              ? 'Coba ubah filter status booster atau kata kunci pencarian.'
              : 'Catat pemberian vaksin pertama untuk membangun Buku Vaksin Digital dan pengingat booster otomatis.'
          }
          emptyAction={
            debouncedSearch.trim() || dueFilter !== 'ALL' ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setSearch('');
                  setDueFilter('ALL');
                }}
              >
                Reset filter
              </Button>
            ) : canManage ? (
              <Button type="button" size="sm" onClick={openCreateForm} disabled={!branchId}>
                <Syringe className="h-4 w-4" aria-hidden="true" />
                Catat Vaksinasi Baru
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
              isLoadingMore: listQuery.isFetching && pagination.page > 1,
              onLoadMore: () => pagination.setPage(pagination.page + 1),
            }}
          />
        )}
      </Panel>

      {/* Drawer Form Catat Vaksinasi Baru */}
      <Drawer
        open={formOpen}
        onClose={() => {
          if (!createMutation.isPending) setFormOpen(false);
        }}
        title="Catat Vaksinasi Baru"
        description="Riwayat vaksin otomatis tersimpan ke Buku Vaksin Digital pasien dan dapat langsung dicetak."
        size="lg"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={createMutation.isPending}
              onClick={() => setFormOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="vaccination-create-form"
              loading={createMutation.isPending}
              disabled={createMutation.isPending || !branchId}
            >
              <Syringe className="h-4 w-4" aria-hidden="true" />
              Simpan Catatan Vaksinasi
            </Button>
          </>
        }
      >
        <form
          id="vaccination-create-form"
          noValidate
          onSubmit={form.handleSubmit((v) => createMutation.mutate(v))}
          className="space-y-4"
        >
          {createError && <Alert tone="danger">{createError}</Alert>}
          <Field label="Pasien hewan" htmlFor="pet_id" required error={form.errors.pet_id}>
            <Select
              id="pet_id"
              placeholder="Pilih pasien hewan…"
              invalid={Boolean(form.errors.pet_id)}
              value={form.values.pet_id}
              {...petCombo.selectProps}
              onChange={(e) => form.setValue('pet_id', e.target.value)}
            />
          </Field>

          <Field
            label="Nama vaksin"
            htmlFor="vaccine_name"
            required
            error={form.errors.vaccine_name}
            hint={`${vaccineNameLen} karakter (minimal 2 karakter)`}
          >
            <Input
              id="vaccine_name"
              placeholder="Mis. Felocell 4 / Rabisin / Vanguard Plus 5"
              invalid={Boolean(form.errors.vaccine_name)}
              value={form.values.vaccine_name}
              onChange={(e) => form.setValue('vaccine_name', e.target.value)}
              onBlur={() => form.blur('vaccine_name')}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Produsen / merek (opsional)" htmlFor="manufacturer" error={form.errors.manufacturer}>
              <Input
                id="manufacturer"
                placeholder="Mis. Zoetis / Boehringer Ingelheim"
                invalid={Boolean(form.errors.manufacturer)}
                value={form.values.manufacturer ?? ''}
                onChange={(e) => form.setValue('manufacturer', e.target.value)}
              />
            </Field>
            <Field label="Nomor batch / lot (opsional)" htmlFor="batch_number" error={form.errors.batch_number}>
              <Input
                id="batch_number"
                placeholder="Nomor lot pada botol vaksin"
                invalid={Boolean(form.errors.batch_number)}
                value={form.values.batch_number ?? ''}
                onChange={(e) => form.setValue('batch_number', e.target.value)}
              />
            </Field>
          </div>

          <Field
            label="Dosis & rute pemberian (opsional)"
            htmlFor="dose_description"
            error={form.errors.dose_description}
          >
            <Input
              id="dose_description"
              placeholder="Mis. 1 ml Subkutan (SC) — Dosis Primer 2"
              invalid={Boolean(form.errors.dose_description)}
              value={form.values.dose_description ?? ''}
              onChange={(e) => form.setValue('dose_description', e.target.value)}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tanggal diberikan" htmlFor="administered_at" error={form.errors.administered_at}>
              <Input
                id="administered_at"
                type="date"
                value={form.values.administered_at ?? ''}
                onChange={(e) => form.setValue('administered_at', e.target.value)}
              />
            </Field>
            <Field
              label="Jadwal booster berikutnya (opsional)"
              htmlFor="next_due_date"
              error={form.errors.next_due_date}
            >
              <Input
                id="next_due_date"
                type="date"
                value={form.values.next_due_date ?? ''}
                onChange={(e) => form.setValue('next_due_date', e.target.value)}
              />
            </Field>
          </div>

          <Field label="Catatan klinis pasca-vaksin (opsional)" htmlFor="notes" error={form.errors.notes}>
            <Textarea
              id="notes"
              rows={3}
              placeholder="Suhu tubuh pra-vaksin, kondisi umum, atau observasi 15 menit pasca-vaksin…"
              invalid={Boolean(form.errors.notes)}
              value={form.values.notes ?? ''}
              onChange={(e) => form.setValue('notes', e.target.value)}
            />
          </Field>
        </form>
      </Drawer>

      {/* Drawer Ubah Catatan Vaksinasi */}
      <Drawer
        open={Boolean(editingItem)}
        onClose={() => {
          if (!updateMutation.isPending) {
            setEditError(null);
            setEditingItem(null);
          }
        }}
        title="Ubah Catatan Vaksinasi"
        description={
          editingItem
            ? `Perbarui detail vaksinasi untuk ${editingItem.pet_name}.`
            : undefined
        }
        size="lg"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={updateMutation.isPending}
              onClick={() => {
                setEditError(null);
                setEditingItem(null);
              }}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="vaccination-edit-form"
              loading={updateMutation.isPending}
              disabled={updateMutation.isPending || !branchId}
            >
              <Syringe className="h-4 w-4" aria-hidden="true" />
              Simpan Perubahan
            </Button>
          </>
        }
      >
        <form
          id="vaccination-edit-form"
          noValidate
          onSubmit={editForm.handleSubmit((v) => {
            if (editingItem) {
              updateMutation.mutate({ id: editingItem.id, values: v });
            }
          })}
          className="space-y-4"
        >
          {editError && <Alert tone="danger">{editError}</Alert>}

          {editingItem && (
            <div className="rounded-lg border border-line bg-paper/50 px-3.5 py-2.5 text-xs">
              <span className="text-ink-mute">Pasien Hewan: </span>
              <strong className="text-ink">{editingItem.pet_name}</strong>
              {editingItem.owner_name && (
                <span className="text-ink-soft"> · Pemilik: {editingItem.owner_name}</span>
              )}
            </div>
          )}

          <Field
            label="Nama vaksin"
            htmlFor="edit_vaccine_name"
            required
            error={editForm.errors.vaccine_name}
          >
            <Input
              id="edit_vaccine_name"
              placeholder="Mis. Felocell 4 / Rabisin / Vanguard Plus 5"
              invalid={Boolean(editForm.errors.vaccine_name)}
              value={editForm.values.vaccine_name}
              onChange={(e) => editForm.setValue('vaccine_name', e.target.value)}
              onBlur={() => editForm.blur('vaccine_name')}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Produsen / merek (opsional)"
              htmlFor="edit_manufacturer"
              error={editForm.errors.manufacturer}
            >
              <Input
                id="edit_manufacturer"
                placeholder="Mis. Zoetis / Boehringer Ingelheim"
                invalid={Boolean(editForm.errors.manufacturer)}
                value={editForm.values.manufacturer ?? ''}
                onChange={(e) => editForm.setValue('manufacturer', e.target.value)}
              />
            </Field>
            <Field
              label="Nomor batch / lot (opsional)"
              htmlFor="edit_batch_number"
              error={editForm.errors.batch_number}
            >
              <Input
                id="edit_batch_number"
                placeholder="Nomor lot pada botol vaksin"
                invalid={Boolean(editForm.errors.batch_number)}
                value={editForm.values.batch_number ?? ''}
                onChange={(e) => editForm.setValue('batch_number', e.target.value)}
              />
            </Field>
          </div>

          <Field
            label="Dosis & rute pemberian (opsional)"
            htmlFor="edit_dose_description"
            error={editForm.errors.dose_description}
          >
            <Input
              id="edit_dose_description"
              placeholder="Mis. 1 ml Subkutan (SC) — Dosis Primer 2"
              invalid={Boolean(editForm.errors.dose_description)}
              value={editForm.values.dose_description ?? ''}
              onChange={(e) => editForm.setValue('dose_description', e.target.value)}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Tanggal diberikan"
              htmlFor="edit_administered_at"
              error={editForm.errors.administered_at}
            >
              <Input
                id="edit_administered_at"
                type="date"
                value={editForm.values.administered_at ?? ''}
                onChange={(e) => editForm.setValue('administered_at', e.target.value)}
              />
            </Field>
            <Field
              label="Jadwal booster berikutnya (opsional)"
              htmlFor="edit_next_due_date"
              error={editForm.errors.next_due_date}
            >
              <Input
                id="edit_next_due_date"
                type="date"
                value={editForm.values.next_due_date ?? ''}
                onChange={(e) => editForm.setValue('next_due_date', e.target.value)}
              />
            </Field>
          </div>

          <Field
            label="Catatan klinis pasca-vaksin (opsional)"
            htmlFor="edit_notes"
            error={editForm.errors.notes}
          >
            <Textarea
              id="edit_notes"
              rows={3}
              placeholder="Suhu tubuh pra-vaksin, kondisi umum, atau observasi 15 menit pasca-vaksin…"
              invalid={Boolean(editForm.errors.notes)}
              value={editForm.values.notes ?? ''}
              onChange={(e) => editForm.setValue('notes', e.target.value)}
            />
          </Field>

          <CheckboxField
            name="edit_is_shared_with_customer"
            label="Bagikan ke Buku Vaksin Digital pemilik hewan"
            description="Jika diaktifkan, pemilik dapat melihat catatan vaksin dan pengingat booster di portal Pawsnora."
            checked={editForm.values.is_shared_with_customer}
            onChange={(e) => editForm.setValue('is_shared_with_customer', e.target.checked)}
          />
        </form>
      </Drawer>

      {/* Dialog Konfirmasi Hapus Vaksinasi */}
      <ConfirmDialog
        open={Boolean(deletingItem)}
        tone="danger"
        title="Hapus catatan vaksinasi?"
        description={
          deletingItem
            ? `Catatan vaksinasi "${deletingItem.vaccine_name}" untuk ${deletingItem.pet_name} akan dihapus secara permanen dari riwayat klinis.`
            : 'Catatan vaksinasi ini akan dihapus.'
        }
        confirmLabel="Ya, hapus vaksinasi"
        loading={deleteMutation.isPending}
        onCancel={() => {
          if (!deleteMutation.isPending) setDeletingItem(null);
        }}
        onConfirm={() => {
          if (deletingItem) deleteMutation.mutate(deletingItem.id);
        }}
      />

      {/* Modal Pratinjau Kartu Vaksin */}
      <ClinicalPreviewModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title="Pratinjau Kartu Vaksinasi"
        subtitle={
          previewItem
            ? `${previewItem.pet_name} · ${previewItem.vaccine_name}`
            : undefined
        }
        printLabel="Cetak Kertas A4"
        onPrint={() => {
          if (previewItem) {
            printVaccinationCardA4({
              ...previewItem,
              org_name: resolvedOrgName ?? null,
              branch_name: previewItem.branch_name ?? resolvedBranchName ?? null,
            });
          }
        }}
      >
        {previewItem && (() => {
          const due = getBoosterDueMeta(previewItem.next_due_date);
          return (
            <div className="space-y-4 rounded-xl border border-forest-700/25 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-forest-700 pb-3.5">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-widest text-forest-700">
                    {previewItem.branch_name || resolvedBranchName || resolvedOrgName || 'Klinik Hewan'}
                  </p>
                  <h3 className="mt-0.5 font-display text-lg font-bold text-ink">
                    SERTIFIKAT &amp; KARTU VAKSINASI HEWAN
                  </h3>
                  <p className="font-mono text-[11px] text-ink-mute">
                    No. Reg: {previewItem.id.slice(0, 8).toUpperCase()}
                  </p>
                </div>
                <Badge tone="forest" className="gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Tercatat Resmi
                </Badge>
              </div>

              <div className="grid gap-3 rounded-lg border border-line bg-paper/60 p-3.5 text-xs sm:grid-cols-2">
                <div>
                  <span className="text-ink-mute">Pasien Hewan</span>
                  <p className="font-semibold text-ink">
                    {previewItem.pet_name}
                    {previewItem.species_name ? ` (${previewItem.species_name})` : ''}
                  </p>
                </div>
                <div>
                  <span className="text-ink-mute">Pemilik Utama</span>
                  <p className="font-semibold text-ink">{previewItem.owner_name ?? '—'}</p>
                </div>
                <div>
                  <span className="text-ink-mute">Dokter / Vaksinator</span>
                  <p className="font-semibold text-ink">
                    {previewItem.administered_by_name ?? '—'}
                  </p>
                </div>
                <div>
                  <span className="text-ink-mute">Tanggal Pemberian</span>
                  <p className="font-semibold text-ink">
                    {formatDateTime(previewItem.administered_at)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-forest-300 bg-forest-50/70 px-4 py-3">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-forest-700">
                    Vaksin Diberikan
                  </p>
                  <p className="text-base font-bold text-forest-950">{previewItem.vaccine_name}</p>
                </div>
                <div className="text-right">
                  <p className="flex items-center justify-end gap-1 text-[11px] font-medium uppercase tracking-wider text-forest-700">
                    <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                    Booster Berikutnya
                  </p>
                  <div className="mt-0.5 flex items-center justify-end gap-2">
                    <span className="text-sm font-bold text-ink">
                      {formatDateOnlyId(previewItem.next_due_date)}
                    </span>
                    <Badge tone={due.tone}>{due.label}</Badge>
                  </div>
                </div>
              </div>

              <dl className="grid gap-2.5 text-xs sm:grid-cols-3">
                <div className="rounded-lg border border-line px-3 py-2">
                  <dt className="text-ink-mute">Produsen / Merek</dt>
                  <dd className="mt-0.5 font-semibold text-ink">
                    {previewItem.manufacturer ?? '—'}
                  </dd>
                </div>
                <div className="rounded-lg border border-line px-3 py-2">
                  <dt className="text-ink-mute">Nomor Batch / Lot</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-ink">
                    {previewItem.batch_number ?? '—'}
                  </dd>
                </div>
                <div className="rounded-lg border border-line px-3 py-2">
                  <dt className="text-ink-mute">Dosis &amp; Rute</dt>
                  <dd className="mt-0.5 font-semibold text-ink">
                    {previewItem.dose_description ?? '—'}
                  </dd>
                </div>
              </dl>

              {previewItem.notes && (
                <div className="rounded-lg border border-line bg-paper/40 p-3.5 text-xs">
                  <p className="font-semibold text-ink">Catatan Klinis Pasca-Vaksin</p>
                  <p className="mt-1 whitespace-pre-wrap text-ink-soft">{previewItem.notes}</p>
                </div>
              )}
            </div>
          );
        })()}
      </ClinicalPreviewModal>
    </div>
  );
}
