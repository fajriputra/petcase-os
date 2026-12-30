'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { BookMarked, CalendarClock, Eye, Pencil, Pill, Plus, Search, Trash2 } from 'lucide-react';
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
import { TapInfoPopover } from '@/components/ui/tap-info-popover';
import type { MyOrganizationSummary } from '@/components/workspace-shell.types';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { usePetCombobox } from '@/hooks/use-entity-comboboxes';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { printDischargeSummaryA4 } from '@/lib/print-document';
import { toast } from '@/stores/toast.store';
import { ClinicalPreviewModal } from './clinical-preview-modal';
import { DISCHARGE_CREATE_INITIAL, DISCHARGE_EDIT_INITIAL } from './clinical.constants';
import {
  createDischargeSummarySchema,
  updateDischargeSummarySchema,
  type CreateDischargeSummaryValues,
  type UpdateDischargeSummaryValues,
} from './clinical.schemas';
import type { DischargeSummaryItem } from './clinical.types';
import { applyApiError, formatDateOnlyId } from './clinical.utils';

const DISCHARGE_FORM_FIELDS = [
  'pet_id',
  'diagnosis_summary',
  'home_care_instructions',
  'medication_summary',
  'follow_up_date',
  'is_shared_with_customer',
] as const;

const DISCHARGE_EDIT_FIELDS = [
  'diagnosis_summary',
  'home_care_instructions',
  'medication_summary',
  'follow_up_date',
  'is_shared_with_customer',
] as const;

export function DischargesRegistryInner({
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
  const [formOpen, setFormOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<DischargeSummaryItem | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [deletingItem, setDeletingItem] = useState<DischargeSummaryItem | null>(null);
  const [previewItem, setPreviewItem] = useState<DischargeSummaryItem | null>(null);

  const filterKey = debouncedSearch.trim();
  const pagination = useServerPagination(10, filterKey);

  const form = useZodForm(createDischargeSummarySchema, DISCHARGE_CREATE_INITIAL);
  const editForm = useZodForm(updateDischargeSummarySchema, DISCHARGE_EDIT_INITIAL);
  const resetEditForm = editForm.reset;
  const petCombo = usePetCombobox(orgId, { enabled: formOpen });

  const listQuery = useQuery({
    queryKey: [
      'discharge-summaries',
      orgId,
      branchId,
      debouncedSearch.trim(),
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      const res = await apiRequest<{ items: DischargeSummaryItem[] }>(
        `/discharge-summaries?${qs.toString()}`,
        {
          organizationId: orgId,
          branchId,
        },
      );
      return { items: res.data.items ?? [], pagination: res.meta };
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreateDischargeSummaryValues) =>
      apiRequest<DischargeSummaryItem>('/discharge-summaries', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          pet_id: values.pet_id,
          diagnosis_summary: values.diagnosis_summary.trim(),
          home_care_instructions: values.home_care_instructions.trim(),
          medication_summary: values.medication_summary?.trim() || undefined,
          follow_up_date: values.follow_up_date || undefined,
          is_shared_with_customer: values.is_shared_with_customer,
        },
      }),
    onMutate: () => setCreateError(null),
    onSuccess: (res) => {
      toast.success('Ringkasan pulang pasien berhasil diterbitkan.');
      form.reset(DISCHARGE_CREATE_INITIAL);
      setCreateError(null);
      setFormOpen(false);
      pagination.setPage(1);
      setPreviewItem(res.data);
      void queryClient.invalidateQueries({ queryKey: ['discharge-summaries', orgId] });
    },
    onError: (err) => {
      const msg = applyApiError(
        err,
        form.setFieldError,
        DISCHARGE_FORM_FIELDS,
        'Gagal menyimpan ringkasan pulang pasien.',
      );
      setCreateError(msg);
      toast.error(msg);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, values }: { id: string; values: UpdateDischargeSummaryValues }) =>
      apiRequest<DischargeSummaryItem>(`/discharge-summaries/${id}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: {
          diagnosis_summary: values.diagnosis_summary.trim(),
          home_care_instructions: values.home_care_instructions.trim(),
          medication_summary: values.medication_summary?.trim()
            ? values.medication_summary.trim()
            : null,
          follow_up_date: values.follow_up_date ? values.follow_up_date : null,
          is_shared_with_customer: values.is_shared_with_customer,
        },
      }),
    onMutate: () => setEditError(null),
    onSuccess: (res) => {
      toast.success('Ringkasan pulang pasien berhasil diperbarui.');
      setEditError(null);
      setEditingItem(null);
      if (previewItem?.id === res.data.id) {
        setPreviewItem(res.data);
      }
      void queryClient.invalidateQueries({ queryKey: ['discharge-summaries', orgId] });
    },
    onError: (err) => {
      const msg = applyApiError(
        err,
        editForm.setFieldError,
        DISCHARGE_EDIT_FIELDS,
        'Gagal memperbarui ringkasan pulang pasien.',
      );
      setEditError(msg);
      toast.error(msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/discharge-summaries/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: (_res, id) => {
      toast.success('Ringkasan pulang pasien berhasil dihapus.');
      setDeletingItem(null);
      if (previewItem?.id === id) {
        setPreviewItem(null);
      }
      void queryClient.invalidateQueries({ queryKey: ['discharge-summaries', orgId] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus ringkasan pulang pasien.'));
    },
  });

  const openCreateForm = () => {
    form.reset(DISCHARGE_CREATE_INITIAL);
    setCreateError(null);
    setFormOpen(true);
  };

  const openEditForm = useCallback(
    (item: DischargeSummaryItem) => {
      resetEditForm({
        diagnosis_summary: item.diagnosis_summary,
        home_care_instructions: item.home_care_instructions,
        medication_summary: item.medication_summary ?? '',
        follow_up_date: item.follow_up_date ? item.follow_up_date.slice(0, 10) : '',
        is_shared_with_customer: item.is_shared_with_customer,
      });
      setEditError(null);
      setEditingItem(item);
    },
    [resetEditForm],
  );

  const columns = useMemo<ColumnDef<DischargeSummaryItem>[]>(
    () => [
      {
        accessorKey: 'created_at',
        header: 'Tanggal terbit',
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-medium text-ink">{formatDateTime(row.original.created_at)}</div>
            <div className="text-ink-mute">
              {row.original.author_name ?? '—'}
              {row.original.branch_name ? ` · ${row.original.branch_name}` : ''}
            </div>
          </div>
        ),
      },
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
        accessorKey: 'diagnosis_summary',
        header: 'Ringkasan diagnosis',
        cell: ({ row }) => (
          <div className="space-y-1">
            <TapInfoPopover
              label="Ringkasan Diagnosis"
              text={row.original.diagnosis_summary}
              clampLines={2}
              copyable={false}
              className="text-xs text-ink-soft"
            />
            {row.original.medication_summary && (
              <Badge tone="neutral" className="gap-1 text-[10px]">
                <Pill className="h-3 w-3" aria-hidden="true" />
                Ada panduan obat
              </Badge>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'follow_up_date',
        header: 'Kontrol ulang & akses',
        cell: ({ row }) => (
          <div className="space-y-1 text-xs">
            <div className="font-medium text-ink">
              {row.original.follow_up_date
                ? formatDateOnlyId(row.original.follow_up_date)
                : 'Sesuai kebutuhan'}
            </div>
            <Badge tone={row.original.is_shared_with_customer ? 'forest' : 'neutral'}>
              {row.original.is_shared_with_customer ? 'Dibagikan ke Pemilik' : 'Internal Klinik'}
            </Badge>
          </div>
        ),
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
              Pratinjau &amp; Cetak A4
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
    getKey: (d) => d.id,
  });
  const meta = pagination.resolveMeta(listQuery.data?.pagination, rawItems.length);

  const diagLen = form.values.diagnosis_summary.trim().length;
  const careLen = form.values.home_care_instructions.trim().length;

  return (
    <div className="space-y-5">
      {/* Toolbar & Primary Action */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full max-w-sm flex-1 sm:min-w-[240px]">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari pasien, pemilik, diagnosis, atau instruksi…"
            className="pl-9"
            aria-label="Cari ringkasan pulang pasien"
          />
        </div>

        {canManage && (
          <Button type="button" onClick={openCreateForm} disabled={!branchId}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Buat Ringkasan Pulang
          </Button>
        )}
      </div>

      {/* Daftar Ringkasan Pulang Tersimpan */}
      <Panel flush>
        <DataTable
          columns={columns}
          data={items}
          isLoading={listQuery.isLoading && items.length === 0}
          disablePagination
          emptyIcon={<BookMarked className="h-5 w-5" aria-hidden="true" />}
          emptyTitle={
            debouncedSearch.trim()
              ? 'Tidak ada ringkasan pulang yang cocok'
              : 'Belum ada ringkasan pulang tersimpan'
          }
          emptyDescription={
            debouncedSearch.trim()
              ? 'Coba ubah kata kunci pencarian Anda.'
              : 'Buat lembar panduan perawatan rumah, jadwal obat, dan kontrol ulang untuk pemilik pasien.'
          }
          emptyAction={
            debouncedSearch.trim() ? (
              <Button type="button" size="sm" variant="secondary" onClick={() => setSearch('')}>
                Reset pencarian
              </Button>
            ) : canManage ? (
              <Button type="button" size="sm" onClick={openCreateForm} disabled={!branchId}>
                <BookMarked className="h-4 w-4" aria-hidden="true" />
                Buat Ringkasan Pulang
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

      {/* Drawer Form Buat Ringkasan Pulang */}
      <Drawer
        open={formOpen}
        onClose={() => {
          if (!createMutation.isPending) setFormOpen(false);
        }}
        title="Terbitkan Ringkasan Pulang Pasien"
        description="Panduan perawatan rumah, ringkasan obat, dan jadwal kontrol tersimpan permanen & siap dicetak A4."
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
              form="discharge-create-form"
              loading={createMutation.isPending}
              disabled={createMutation.isPending || !branchId}
            >
              <BookMarked className="h-4 w-4" aria-hidden="true" />
              Simpan Ringkasan Pulang
            </Button>
          </>
        }
      >
        <form
          id="discharge-create-form"
          noValidate
          onSubmit={form.handleSubmit((v) => createMutation.mutate(v))}
          className="space-y-4"
        >
          {createError && <Alert tone="danger">{createError}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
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
              label="Tanggal kontrol ulang (opsional)"
              htmlFor="follow_up_date"
              error={form.errors.follow_up_date}
            >
              <Input
                id="follow_up_date"
                type="date"
                value={form.values.follow_up_date ?? ''}
                onChange={(e) => form.setValue('follow_up_date', e.target.value)}
              />
            </Field>
          </div>

          <Field
            label="Ringkasan diagnosis & kondisi pulang"
            htmlFor="diagnosis_summary"
            required
            error={form.errors.diagnosis_summary}
            hint={
              <span className={cn(diagLen >= 4 ? 'text-forest-700' : 'text-ink-mute')}>
                {diagLen} / min 4 karakter
              </span>
            }
          >
            <Textarea
              id="diagnosis_summary"
              rows={3}
              placeholder="Ringkasan diagnosis dan kondisi klinis pasien saat dinyatakan boleh pulang…"
              invalid={Boolean(form.errors.diagnosis_summary)}
              value={form.values.diagnosis_summary}
              onChange={(e) => form.setValue('diagnosis_summary', e.target.value)}
              onBlur={() => form.blur('diagnosis_summary')}
            />
          </Field>

          <Field
            label="Ringkasan obat & dosis (opsional)"
            htmlFor="medication_summary"
            error={form.errors.medication_summary}
          >
            <Textarea
              id="medication_summary"
              rows={3}
              placeholder="Mis. Amoxicillin 125 mg (2×1 tablet sesudah makan selama 5 hari), Vitamin B-Kompleks…"
              invalid={Boolean(form.errors.medication_summary)}
              value={form.values.medication_summary ?? ''}
              onChange={(e) => form.setValue('medication_summary', e.target.value)}
            />
          </Field>

          <Field
            label="Instruksi perawatan di rumah & tanda bahaya"
            htmlFor="home_care_instructions"
            required
            error={form.errors.home_care_instructions}
            hint={
              <span className={cn(careLen >= 4 ? 'text-forest-700' : 'text-ink-mute')}>
                {careLen} / min 4 karakter
              </span>
            }
          >
            <Textarea
              id="home_care_instructions"
              rows={4}
              placeholder="Pola pakan, pembatasan aktivitas, perawatan luka/jahitan, serta tanda bahaya untuk segera kembali ke klinik…"
              invalid={Boolean(form.errors.home_care_instructions)}
              value={form.values.home_care_instructions}
              onChange={(e) => form.setValue('home_care_instructions', e.target.value)}
              onBlur={() => form.blur('home_care_instructions')}
            />
          </Field>

          <CheckboxField
            name="is_shared_with_customer"
            label="Bagikan ringkasan pulang ke portal pemilik hewan"
            description="Pemilik hewan dapat melihat panduan perawatan rumah dan tanggal kontrol dari portal Pawsnora."
            checked={form.values.is_shared_with_customer}
            onChange={(e) => form.setValue('is_shared_with_customer', e.target.checked)}
          />
        </form>
      </Drawer>

      {/* Drawer Ubah Ringkasan Pulang */}
      <Drawer
        open={Boolean(editingItem)}
        onClose={() => {
          if (!updateMutation.isPending) {
            setEditError(null);
            setEditingItem(null);
          }
        }}
        title="Ubah Ringkasan Pulang Pasien"
        description={
          editingItem
            ? `Perbarui panduan perawatan rumah, obat, atau jadwal kontrol untuk ${editingItem.pet_name}.`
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
              form="discharge-edit-form"
              loading={updateMutation.isPending}
              disabled={updateMutation.isPending || !branchId}
            >
              <BookMarked className="h-4 w-4" aria-hidden="true" />
              Simpan Perubahan
            </Button>
          </>
        }
      >
        <form
          id="discharge-edit-form"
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
            label="Tanggal kontrol ulang (opsional)"
            htmlFor="edit_follow_up_date"
            error={editForm.errors.follow_up_date}
          >
            <Input
              id="edit_follow_up_date"
              type="date"
              value={editForm.values.follow_up_date ?? ''}
              onChange={(e) => editForm.setValue('follow_up_date', e.target.value)}
            />
          </Field>

          <Field
            label="Ringkasan diagnosis & kondisi pulang"
            htmlFor="edit_diagnosis_summary"
            required
            error={editForm.errors.diagnosis_summary}
          >
            <Textarea
              id="edit_diagnosis_summary"
              rows={3}
              placeholder="Ringkasan diagnosis dan kondisi klinis pasien saat dinyatakan boleh pulang…"
              invalid={Boolean(editForm.errors.diagnosis_summary)}
              value={editForm.values.diagnosis_summary}
              onChange={(e) => editForm.setValue('diagnosis_summary', e.target.value)}
              onBlur={() => editForm.blur('diagnosis_summary')}
            />
          </Field>

          <Field
            label="Ringkasan obat & dosis (opsional)"
            htmlFor="edit_medication_summary"
            error={editForm.errors.medication_summary}
          >
            <Textarea
              id="edit_medication_summary"
              rows={3}
              placeholder="Mis. Amoxicillin 125 mg (2×1 tablet sesudah makan selama 5 hari), Vitamin B-Kompleks…"
              invalid={Boolean(editForm.errors.medication_summary)}
              value={editForm.values.medication_summary ?? ''}
              onChange={(e) => editForm.setValue('medication_summary', e.target.value)}
            />
          </Field>

          <Field
            label="Instruksi perawatan di rumah & tanda bahaya"
            htmlFor="edit_home_care_instructions"
            required
            error={editForm.errors.home_care_instructions}
          >
            <Textarea
              id="edit_home_care_instructions"
              rows={4}
              placeholder="Pola pakan, pembatasan aktivitas, perawatan luka/jahitan, serta tanda bahaya untuk segera kembali ke klinik…"
              invalid={Boolean(editForm.errors.home_care_instructions)}
              value={editForm.values.home_care_instructions}
              onChange={(e) => editForm.setValue('home_care_instructions', e.target.value)}
              onBlur={() => editForm.blur('home_care_instructions')}
            />
          </Field>

          <CheckboxField
            name="edit_is_shared_with_customer"
            label="Bagikan ringkasan pulang ke portal pemilik hewan"
            description="Pemilik hewan dapat melihat panduan perawatan rumah dan tanggal kontrol dari portal Pawsnora."
            checked={editForm.values.is_shared_with_customer}
            onChange={(e) => editForm.setValue('is_shared_with_customer', e.target.checked)}
          />
        </form>
      </Drawer>

      {/* Dialog Konfirmasi Hapus Ringkasan Pulang */}
      <ConfirmDialog
        open={Boolean(deletingItem)}
        tone="danger"
        title="Hapus ringkasan pulang pasien?"
        description={
          deletingItem
            ? `Ringkasan pulang untuk ${deletingItem.pet_name} akan dihapus secara permanen.`
            : 'Ringkasan pulang ini akan dihapus.'
        }
        confirmLabel="Ya, hapus ringkasan"
        loading={deleteMutation.isPending}
        onCancel={() => {
          if (!deleteMutation.isPending) setDeletingItem(null);
        }}
        onConfirm={() => {
          if (deletingItem) deleteMutation.mutate(deletingItem.id);
        }}
      />

      {/* Modal Pratinjau Ringkasan Pulang Tersimpan */}
      <ClinicalPreviewModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title="Pratinjau Ringkasan Pulang Pasien"
        subtitle={
          previewItem
            ? `${previewItem.pet_name} · ${formatDateTime(previewItem.created_at)}`
            : undefined
        }
        printLabel="Cetak Kertas A4"
        onPrint={() => {
          if (previewItem) {
            printDischargeSummaryA4({
              ...previewItem,
              org_name: resolvedOrgName ?? null,
              branch_name: previewItem.branch_name ?? resolvedBranchName ?? null,
            });
          }
        }}
      >
        {previewItem && (
          <div className="space-y-4 rounded-xl border border-line bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-forest-700 pb-3.5">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-forest-700">
                  {previewItem.branch_name || resolvedBranchName || resolvedOrgName || 'Klinik Hewan'}
                </p>
                <h3 className="mt-0.5 font-display text-lg font-bold text-ink">
                  RINGKASAN PULANG PASIEN
                </h3>
                <p className="font-mono text-[11px] text-ink-mute">
                  No. DSC-{previewItem.id.slice(0, 8).toUpperCase()}
                </p>
              </div>
              <div className="text-right text-xs text-ink-soft">
                <Badge tone={previewItem.is_shared_with_customer ? 'forest' : 'neutral'}>
                  {previewItem.is_shared_with_customer
                    ? 'Dibagikan ke Pemilik'
                    : 'Internal Klinik'}
                </Badge>
                <p className="mt-1">{formatDateTime(previewItem.created_at)}</p>
              </div>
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
                <span className="text-ink-mute">Dokter Penanggung Jawab</span>
                <p className="font-semibold text-ink">{previewItem.author_name ?? '—'}</p>
              </div>
              <div>
                <span className="text-ink-mute">Cabang Layanan</span>
                <p className="font-semibold text-ink">{previewItem.branch_name ?? '—'}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-forest-300 bg-forest-50/70 px-4 py-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-forest-800">
                <CalendarClock className="h-4 w-4" aria-hidden="true" />
                Jadwal Kontrol Ulang
              </span>
              <span className="text-sm font-bold text-forest-950">
                {previewItem.follow_up_date
                  ? formatDateOnlyId(previewItem.follow_up_date)
                  : 'Sesuai kebutuhan / bila muncul gejala'}
              </span>
            </div>

            <div className="rounded-lg border border-line p-3.5 text-xs">
              <p className="font-semibold uppercase tracking-wider text-forest-800">
                Ringkasan Diagnosis &amp; Kondisi Pulang
              </p>
              <p className="mt-1 whitespace-pre-wrap leading-relaxed text-ink">
                {previewItem.diagnosis_summary}
              </p>
            </div>

            {previewItem.medication_summary && (
              <div className="rounded-lg border border-line bg-paper/40 p-3.5 text-xs">
                <p className="font-semibold uppercase tracking-wider text-forest-800">
                  Ringkasan Obat &amp; Dosis
                </p>
                <p className="mt-1 whitespace-pre-wrap leading-relaxed text-ink">
                  {previewItem.medication_summary}
                </p>
              </div>
            )}

            <div className="rounded-lg border border-line p-3.5 text-xs">
              <p className="font-semibold uppercase tracking-wider text-forest-800">
                Instruksi Perawatan di Rumah &amp; Tanda Bahaya
              </p>
              <p className="mt-1 whitespace-pre-wrap leading-relaxed text-ink-soft">
                {previewItem.home_care_instructions}
              </p>
            </div>
          </div>
        )}
      </ClinicalPreviewModal>
    </div>
  );
}
