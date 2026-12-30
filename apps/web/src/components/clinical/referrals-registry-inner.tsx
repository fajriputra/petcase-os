'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Eye, FileOutput, Pencil, Plus, Search, Stethoscope, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { printReferralLetterA4 } from '@/lib/print-document';
import { toast } from '@/stores/toast.store';
import { ClinicalPreviewModal } from './clinical-preview-modal';
import {
  ENCOUNTER_STATUS_LABELS,
  REFERRAL_CREATE_INITIAL,
  REFERRAL_EDIT_INITIAL,
  REFERRAL_STATUS_LABELS,
  REFERRAL_STATUS_OPTIONS,
  REFERRAL_STATUS_TONES,
} from './clinical.constants';
import {
  createReferralSchema,
  updateReferralSchema,
  type CreateReferralValues,
  type UpdateReferralValues,
} from './clinical.schemas';
import type { EncounterSummaryItem, ReferralItem } from './clinical.types';
import { applyApiError } from './clinical.utils';

const REFERRAL_FORM_FIELDS = [
  'pet_id',
  'encounter_id',
  'referred_to_name',
  'referred_to_clinic',
  'reason',
  'clinical_summary',
] as const;

const REFERRAL_EDIT_FIELDS = [
  'referred_to_name',
  'referred_to_clinic',
  'reason',
  'clinical_summary',
  'status',
] as const;

export function ReferralsRegistryInner({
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
  const [editingItem, setEditingItem] = useState<ReferralItem | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [deletingItem, setDeletingItem] = useState<ReferralItem | null>(null);
  const [previewItem, setPreviewItem] = useState<ReferralItem | null>(null);

  const filterKey = debouncedSearch.trim();
  const pagination = useServerPagination(10, filterKey);

  const form = useZodForm(createReferralSchema, REFERRAL_CREATE_INITIAL);
  const editForm = useZodForm(updateReferralSchema, REFERRAL_EDIT_INITIAL);
  const resetEditForm = editForm.reset;
  const setFormValue = form.setValue;
  const petCombo = usePetCombobox(orgId, { enabled: formOpen });

  // Ambil daftar kunjungan klinis pasien yang dipilih
  const petEncountersQuery = useQuery({
    queryKey: ['pets', orgId, form.values.pet_id, 'encounters-for-referral'],
    enabled: formOpen && Boolean(form.values.pet_id),
    queryFn: async () => {
      const res = await apiRequest<{ items: EncounterSummaryItem[] }>(
        `/pets/${form.values.pet_id}/encounters?page=1&page_size=20`,
        { organizationId: orgId, branchId },
      );
      return res.data.items ?? [];
    },
  });

  const petEncounters = useMemo(() => petEncountersQuery.data ?? [], [petEncountersQuery.data]);

  // Otomatis pilih kunjungan klinis terbaru saat pasien dipilih
  useEffect(() => {
    if (!formOpen || !form.values.pet_id) return;
    if (petEncounters.length > 0) {
      const currentStillExists = petEncounters.some((e) => e.id === form.values.encounter_id);
      if (!currentStillExists) {
        setFormValue('encounter_id', petEncounters[0]!.id);
      }
    } else if (!petEncountersQuery.isLoading && form.values.encounter_id) {
      setFormValue('encounter_id', '');
    }
  }, [
    formOpen,
    form.values.pet_id,
    form.values.encounter_id,
    petEncounters,
    petEncountersQuery.isLoading,
    setFormValue,
  ]);

  const listQuery = useQuery({
    queryKey: [
      'referrals',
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
      const res = await apiRequest<{ items: ReferralItem[] }>(`/referrals?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
      return { items: res.data.items ?? [], pagination: res.meta };
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreateReferralValues) =>
      apiRequest<ReferralItem>('/referrals', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          pet_id: values.pet_id,
          encounter_id: values.encounter_id || undefined,
          referred_to_name: values.referred_to_name.trim(),
          referred_to_clinic: values.referred_to_clinic?.trim() || undefined,
          reason: values.reason.trim(),
          clinical_summary: values.clinical_summary.trim(),
        },
      }),
    onMutate: () => setCreateError(null),
    onSuccess: (res) => {
      toast.success('Surat rujukan klinis berhasil diterbitkan.');
      form.reset(REFERRAL_CREATE_INITIAL);
      setCreateError(null);
      setFormOpen(false);
      pagination.setPage(1);
      setPreviewItem(res.data);
      void queryClient.invalidateQueries({ queryKey: ['referrals', orgId] });
    },
    onError: (err) => {
      const msg = applyApiError(
        err,
        form.setFieldError,
        REFERRAL_FORM_FIELDS,
        'Gagal menerbitkan surat rujukan klinis.',
      );
      setCreateError(msg);
      toast.error(msg);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, values }: { id: string; values: UpdateReferralValues }) =>
      apiRequest<ReferralItem>(`/referrals/${id}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: {
          referred_to_name: values.referred_to_name.trim(),
          referred_to_clinic: values.referred_to_clinic?.trim()
            ? values.referred_to_clinic.trim()
            : null,
          reason: values.reason.trim(),
          clinical_summary: values.clinical_summary.trim(),
          status: values.status,
        },
      }),
    onMutate: () => setEditError(null),
    onSuccess: (res) => {
      toast.success('Surat rujukan klinis berhasil diperbarui.');
      setEditError(null);
      setEditingItem(null);
      if (previewItem?.id === res.data.id) {
        setPreviewItem(res.data);
      }
      void queryClient.invalidateQueries({ queryKey: ['referrals', orgId] });
    },
    onError: (err) => {
      const msg = applyApiError(
        err,
        editForm.setFieldError,
        REFERRAL_EDIT_FIELDS,
        'Gagal memperbarui surat rujukan klinis.',
      );
      setEditError(msg);
      toast.error(msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/referrals/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: (_res, id) => {
      toast.success('Surat rujukan klinis berhasil dihapus.');
      setDeletingItem(null);
      if (previewItem?.id === id) {
        setPreviewItem(null);
      }
      void queryClient.invalidateQueries({ queryKey: ['referrals', orgId] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus surat rujukan klinis.'));
    },
  });

  const openCreateForm = () => {
    form.reset(REFERRAL_CREATE_INITIAL);
    setCreateError(null);
    setFormOpen(true);
  };

  const openEditForm = useCallback(
    (item: ReferralItem) => {
      const validStatuses = ['DRAFT', 'ISSUED', 'ACCEPTED', 'COMPLETED', 'CANCELLED'] as const;
      const status = validStatuses.includes(item.status as UpdateReferralValues['status'])
        ? (item.status as UpdateReferralValues['status'])
        : 'ISSUED';
      resetEditForm({
        referred_to_name: item.referred_to_name,
        referred_to_clinic: item.referred_to_clinic ?? '',
        reason: item.reason,
        clinical_summary: item.clinical_summary,
        status,
      });
      setEditError(null);
      setEditingItem(item);
    },
    [resetEditForm],
  );

  const columns = useMemo<ColumnDef<ReferralItem>[]>(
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
        accessorKey: 'referred_to_name',
        header: 'Dokter / fasilitas tujuan',
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-semibold text-ink">{row.original.referred_to_name}</div>
            {row.original.referred_to_clinic && (
              <div className="text-ink-mute">{row.original.referred_to_clinic}</div>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'reason',
        header: 'Alasan rujukan',
        cell: ({ row }) => (
          <TapInfoPopover
            label="Alasan Rujukan"
            text={row.original.reason}
            clampLines={2}
            copyable={false}
            className="text-xs text-ink-soft"
          />
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <Badge tone={REFERRAL_STATUS_TONES[row.original.status] ?? 'neutral'}>
            {REFERRAL_STATUS_LABELS[row.original.status] ?? formatEnumLabel(row.original.status)}
          </Badge>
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
    getKey: (r) => r.id,
  });
  const meta = pagination.resolveMeta(listQuery.data?.pagination, rawItems.length);

  const toNameLen = form.values.referred_to_name.trim().length;
  const reasonLen = form.values.reason.trim().length;
  const summaryLen = form.values.clinical_summary.trim().length;
  const petHasNoEncounter =
    Boolean(form.values.pet_id) && !petEncountersQuery.isLoading && petEncounters.length === 0;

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
            placeholder="Cari pasien, pemilik, dokter/RS tujuan, alasan…"
            className="pl-9"
            aria-label="Cari surat rujukan"
          />
        </div>

        {canManage && (
          <Button type="button" onClick={openCreateForm} disabled={!branchId}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Terbitkan Surat Rujukan
          </Button>
        )}
      </div>

      {/* Daftar Surat Rujukan Terbit */}
      <Panel flush>
        <DataTable
          columns={columns}
          data={items}
          isLoading={listQuery.isLoading && items.length === 0}
          disablePagination
          emptyIcon={<FileOutput className="h-5 w-5" aria-hidden="true" />}
          emptyTitle={
            debouncedSearch.trim()
              ? 'Tidak ada surat rujukan yang cocok'
              : 'Belum ada surat rujukan terbit'
          }
          emptyDescription={
            debouncedSearch.trim()
              ? 'Coba ubah kata kunci pencarian Anda.'
              : 'Terbitkan surat rujukan resmi ke dokter spesialis atau rumah sakit hewan rujukan.'
          }
          emptyAction={
            debouncedSearch.trim() ? (
              <Button type="button" size="sm" variant="secondary" onClick={() => setSearch('')}>
                Reset pencarian
              </Button>
            ) : canManage ? (
              <Button type="button" size="sm" onClick={openCreateForm} disabled={!branchId}>
                <FileOutput className="h-4 w-4" aria-hidden="true" />
                Terbitkan Surat Rujukan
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

      {/* Drawer Form Terbitkan Surat Rujukan */}
      <Drawer
        open={formOpen}
        onClose={() => {
          if (!createMutation.isPending) setFormOpen(false);
        }}
        title="Terbitkan Surat Rujukan Klinis"
        description="Isi tujuan dokter/fasilitas rujukan beserta ringkasan klinis pasien."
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
              form="referral-create-form"
              loading={createMutation.isPending}
              disabled={createMutation.isPending || !branchId}
            >
              <FileOutput className="h-4 w-4" aria-hidden="true" />
              Terbitkan Surat Rujukan
            </Button>
          </>
        }
      >
        <form
          id="referral-create-form"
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
              onChange={(e) => {
                form.setValue('pet_id', e.target.value);
                form.setValue('encounter_id', '');
              }}
            />
          </Field>

          {form.values.pet_id &&
            (petEncountersQuery.isLoading ? (
              <p className="text-xs text-ink-soft">Memeriksa riwayat kunjungan klinis pasien…</p>
            ) : petHasNoEncounter ? (
              <Alert tone="warn">
                <div className="space-y-2.5">
                  <p className="font-medium">
                    Pasien ini belum memiliki riwayat kunjungan klinis (SOAP).
                  </p>
                  <p className="text-xs leading-relaxed">
                    Surat rujukan perlu ditautkan ke kunjungan klinis pasien. Silakan buat kunjungan
                    klinis terlebih dahulu agar riwayat pemeriksaan tercatat lengkap.
                  </p>
                  <Link
                    href={`/org/${orgSlug}/clinical/encounters/new?pet_id=${form.values.pet_id}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-forest-700 px-3 text-xs font-semibold text-paper transition-colors hover:bg-forest-800"
                  >
                    <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
                    Buat Kunjungan Klinis (SOAP)
                  </Link>
                </div>
              </Alert>
            ) : (
              <Field
                label="Kunjungan klinis terkait"
                htmlFor="encounter_id"
                error={form.errors.encounter_id}
                hint="Otomatis memilih kunjungan terbaru; Anda dapat memilih kunjungan lain jika diperlukan."
              >
                <Select
                  id="encounter_id"
                  value={form.values.encounter_id ?? ''}
                  onChange={(e) => form.setValue('encounter_id', e.target.value)}
                  options={petEncounters.map((enc) => ({
                    value: enc.id,
                    label: `${formatDateTime(enc.occurred_at)} — ${enc.chief_complaint || 'Tanpa keluhan utama'} (${ENCOUNTER_STATUS_LABELS[enc.status] ?? formatEnumLabel(enc.status)})`,
                  }))}
                />
              </Field>
            ))}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Nama dokter / spesialis tujuan"
              htmlFor="referred_to_name"
              required
              error={form.errors.referred_to_name}
              hint={
                <span className={cn(toNameLen >= 2 ? 'text-forest-700' : 'text-ink-mute')}>
                  {toNameLen} / min 2 karakter
                </span>
              }
            >
              <Input
                id="referred_to_name"
                placeholder="Mis. drh. Hendra Wijaya, Sp.Bedah"
                invalid={Boolean(form.errors.referred_to_name)}
                value={form.values.referred_to_name}
                onChange={(e) => form.setValue('referred_to_name', e.target.value)}
                onBlur={() => form.blur('referred_to_name')}
              />
            </Field>

            <Field
              label="Klinik / RS Hewan tujuan (opsional)"
              htmlFor="referred_to_clinic"
              error={form.errors.referred_to_clinic}
            >
              <Input
                id="referred_to_clinic"
                placeholder="Mis. RSH Jakarta — Unit Ortopedi"
                invalid={Boolean(form.errors.referred_to_clinic)}
                value={form.values.referred_to_clinic ?? ''}
                onChange={(e) => form.setValue('referred_to_clinic', e.target.value)}
              />
            </Field>
          </div>

          <Field
            label="Alasan rujukan"
            htmlFor="reason"
            required
            error={form.errors.reason}
            hint={
              <span className={cn(reasonLen >= 4 ? 'text-forest-700' : 'text-ink-mute')}>
                {reasonLen} / min 4 karakter
              </span>
            }
          >
            <Input
              id="reason"
              placeholder="Mis. Evaluasi radiologi lanjutan & tindakan bedah fraktur femur"
              invalid={Boolean(form.errors.reason)}
              value={form.values.reason}
              onChange={(e) => form.setValue('reason', e.target.value)}
              onBlur={() => form.blur('reason')}
            />
          </Field>

          <Field
            label="Ringkasan klinis & terapi sebelumnya"
            htmlFor="clinical_summary"
            required
            error={form.errors.clinical_summary}
            hint={
              <span className={cn(summaryLen >= 10 ? 'text-forest-700' : 'text-ink-mute')}>
                {summaryLen} / min 10 karakter
              </span>
            }
          >
            <Textarea
              id="clinical_summary"
              rows={5}
              placeholder="Tuliskan anamnesis singkat, temuan pemeriksaan fisik, hasil penunjang, dan terapi/obat yang sudah diberikan…"
              invalid={Boolean(form.errors.clinical_summary)}
              value={form.values.clinical_summary}
              onChange={(e) => form.setValue('clinical_summary', e.target.value)}
              onBlur={() => form.blur('clinical_summary')}
            />
          </Field>
        </form>
      </Drawer>

      {/* Drawer Ubah Surat Rujukan */}
      <Drawer
        open={Boolean(editingItem)}
        onClose={() => {
          if (!updateMutation.isPending) {
            setEditError(null);
            setEditingItem(null);
          }
        }}
        title="Ubah Surat Rujukan Klinis"
        description={
          editingItem
            ? `Perbarui tujuan rujukan, status, atau ringkasan klinis untuk ${editingItem.pet_name}.`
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
              form="referral-edit-form"
              loading={updateMutation.isPending}
              disabled={updateMutation.isPending || !branchId}
            >
              <FileOutput className="h-4 w-4" aria-hidden="true" />
              Simpan Perubahan
            </Button>
          </>
        }
      >
        <form
          id="referral-edit-form"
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

          <Field label="Status rujukan" htmlFor="edit_referral_status" error={editForm.errors.status}>
            <Select
              id="edit_referral_status"
              value={editForm.values.status}
              options={REFERRAL_STATUS_OPTIONS}
              onChange={(e) =>
                editForm.setValue('status', e.target.value as UpdateReferralValues['status'])
              }
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Nama dokter / spesialis tujuan"
              htmlFor="edit_referred_to_name"
              required
              error={editForm.errors.referred_to_name}
            >
              <Input
                id="edit_referred_to_name"
                placeholder="Mis. drh. Hendra Wijaya, Sp.Bedah"
                invalid={Boolean(editForm.errors.referred_to_name)}
                value={editForm.values.referred_to_name}
                onChange={(e) => editForm.setValue('referred_to_name', e.target.value)}
                onBlur={() => editForm.blur('referred_to_name')}
              />
            </Field>

            <Field
              label="Klinik / RS Hewan tujuan (opsional)"
              htmlFor="edit_referred_to_clinic"
              error={editForm.errors.referred_to_clinic}
            >
              <Input
                id="edit_referred_to_clinic"
                placeholder="Mis. RSH Jakarta — Unit Ortopedi"
                invalid={Boolean(editForm.errors.referred_to_clinic)}
                value={editForm.values.referred_to_clinic ?? ''}
                onChange={(e) => editForm.setValue('referred_to_clinic', e.target.value)}
              />
            </Field>
          </div>

          <Field
            label="Alasan rujukan"
            htmlFor="edit_reason"
            required
            error={editForm.errors.reason}
          >
            <Input
              id="edit_reason"
              placeholder="Mis. Evaluasi radiologi lanjutan & tindakan bedah fraktur femur"
              invalid={Boolean(editForm.errors.reason)}
              value={editForm.values.reason}
              onChange={(e) => editForm.setValue('reason', e.target.value)}
              onBlur={() => editForm.blur('reason')}
            />
          </Field>

          <Field
            label="Ringkasan klinis & terapi sebelumnya"
            htmlFor="edit_clinical_summary"
            required
            error={editForm.errors.clinical_summary}
          >
            <Textarea
              id="edit_clinical_summary"
              rows={5}
              placeholder="Tuliskan anamnesis singkat, temuan pemeriksaan fisik, hasil penunjang, dan terapi/obat yang sudah diberikan…"
              invalid={Boolean(editForm.errors.clinical_summary)}
              value={editForm.values.clinical_summary}
              onChange={(e) => editForm.setValue('clinical_summary', e.target.value)}
              onBlur={() => editForm.blur('clinical_summary')}
            />
          </Field>
        </form>
      </Drawer>

      {/* Dialog Konfirmasi Hapus Surat Rujukan */}
      <ConfirmDialog
        open={Boolean(deletingItem)}
        tone="danger"
        title="Hapus surat rujukan klinis?"
        description={
          deletingItem
            ? `Surat rujukan untuk ${deletingItem.pet_name} ke ${deletingItem.referred_to_name} akan dihapus secara permanen.`
            : 'Surat rujukan ini akan dihapus.'
        }
        confirmLabel="Ya, hapus rujukan"
        loading={deleteMutation.isPending}
        onCancel={() => {
          if (!deleteMutation.isPending) setDeletingItem(null);
        }}
        onConfirm={() => {
          if (deletingItem) deleteMutation.mutate(deletingItem.id);
        }}
      />

      {/* Modal Pratinjau Surat Rujukan */}
      <ClinicalPreviewModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title="Pratinjau Surat Rujukan Klinis"
        subtitle={
          previewItem ? `${previewItem.pet_name} → ${previewItem.referred_to_name}` : undefined
        }
        printLabel="Cetak Kertas A4"
        onPrint={() => {
          if (previewItem) {
            printReferralLetterA4({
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
                  SURAT RUJUKAN KLINIS VETERINER
                </h3>
                <p className="font-mono text-[11px] text-ink-mute">
                  No. REF-{previewItem.id.slice(0, 8).toUpperCase()}
                </p>
              </div>
              <div className="text-right text-xs text-ink-soft">
                <Badge tone={REFERRAL_STATUS_TONES[previewItem.status] ?? 'forest'}>
                  {REFERRAL_STATUS_LABELS[previewItem.status] ??
                    formatEnumLabel(previewItem.status)}
                </Badge>
                <p className="mt-1">{formatDateTime(previewItem.created_at)}</p>
              </div>
            </div>

            <div className="rounded-lg border border-forest-300 bg-forest-50/70 px-4 py-3">
              <p className="text-[11px] font-medium uppercase tracking-wider text-forest-700">
                Kepada Yth. Dokter / Fasilitas Rujukan
              </p>
              <p className="mt-0.5 text-base font-bold text-forest-950">
                {previewItem.referred_to_name}
              </p>
              {previewItem.referred_to_clinic && (
                <p className="text-xs font-medium text-forest-800">
                  {previewItem.referred_to_clinic}
                </p>
              )}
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
                <span className="text-ink-mute">Dokter Perujuk</span>
                <p className="font-semibold text-ink">{previewItem.author_name ?? '—'}</p>
              </div>
              <div>
                <span className="text-ink-mute">Cabang Asal</span>
                <p className="font-semibold text-ink">{previewItem.branch_name ?? '—'}</p>
              </div>
            </div>

            <div className="rounded-lg border border-line p-3.5 text-xs">
              <p className="font-semibold uppercase tracking-wider text-forest-800">
                Alasan Rujukan
              </p>
              <p className="mt-1 whitespace-pre-wrap font-medium text-ink">{previewItem.reason}</p>
            </div>

            <div className="rounded-lg border border-line p-3.5 text-xs">
              <p className="font-semibold uppercase tracking-wider text-forest-800">
                Ringkasan Klinis &amp; Terapi Sebelumnya
              </p>
              <p className="mt-1 whitespace-pre-wrap leading-relaxed text-ink-soft">
                {previewItem.clinical_summary}
              </p>
            </div>
          </div>
        )}
      </ClinicalPreviewModal>
    </div>
  );
}
