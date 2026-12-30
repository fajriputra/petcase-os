'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Activity, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { type FormEvent, useCallback, useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Alert, ErrorState } from '@/components/ui/feedback';
import {
  CheckboxField,
  CodeInput,
  FieldShell,
  Input,
  SelectField,
  TextField,
} from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import {
  CATALOG_EDIT_POLICY_NOTICE,
  OBSERVATION_VALUE_KIND_LABELS,
  OBSERVATION_VALUE_KIND_OPTIONS,
} from './catalogs.constants';
import { observationTypeCreateSchema } from './catalogs.schemas';
import type { ObservationTypeRow } from './catalogs.types';

const OBS_FORM_ID = 'catalog-observation-type-drawer-form';

function ObservationTypeForm({
  orgId,
  initialData,
  formId,
  onSuccess,
  onPendingChange,
}: {
  orgId: string;
  initialData?: ObservationTypeRow | null;
  formId: string;
  onSuccess: () => void;
  onPendingChange: (pending: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const isEdit = Boolean(initialData);

  const form = useZodForm(observationTypeCreateSchema, {
    code: initialData?.code ?? '',
    displayName: initialData?.display_name ?? '',
    defaultUnit: initialData?.default_unit ?? '',
    valueKind: (initialData?.value_kind === 'TEXT' || initialData?.value_kind === 'BOOLEAN'
      ? initialData.value_kind
      : 'NUMERIC') as 'NUMERIC' | 'TEXT' | 'BOOLEAN',
    isActive: initialData?.is_active ?? true,
  });

  const submitMutation = useMutation({
    mutationFn: (v: {
      code: string;
      displayName: string;
      defaultUnit: string;
      valueKind: 'NUMERIC' | 'TEXT' | 'BOOLEAN';
      isActive: boolean;
    }) => {
      onPendingChange(true);
      const trimmedCode = v.code.trim();
      if (initialData) {
        return apiRequest(`/catalogs/observation-types/${initialData.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          body: {
            ...(trimmedCode ? { code: trimmedCode } : {}),
            display_name: v.displayName,
            default_unit: v.defaultUnit.trim() || null,
            value_kind: v.valueKind,
            is_active: v.isActive,
          },
        });
      }
      return apiRequest('/catalogs/observation-types', {
        method: 'POST',
        organizationId: orgId,
        body: {
          ...(trimmedCode ? { code: trimmedCode } : {}),
          display_name: v.displayName,
          default_unit: v.defaultUnit.trim() || undefined,
          value_kind: v.valueKind,
        },
      });
    },
    onSuccess: () => {
      onPendingChange(false);
      toast.success(
        isEdit ? 'Perubahan tipe observasi disimpan.' : 'Tipe observasi baru ditambahkan.',
      );
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-observation-types'),
      });
      onSuccess();
    },
    onError: (err) => {
      onPendingChange(false);
      toast.error(
        describeApiError(
          err,
          isEdit ? 'Gagal memperbarui tipe observasi.' : 'Gagal menambahkan tipe observasi.',
        ),
      );
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = form.validate();
    if (parsed) submitMutation.mutate(parsed);
  }

  return (
    <form id={formId} noValidate onSubmit={handleSubmit} className="space-y-4">
      {isEdit && <Alert tone="info">{CATALOG_EDIT_POLICY_NOTICE.diagnosis}</Alert>}
      <FieldShell
        id="obsCode"
        label="Kode observasi"
        optional={!isEdit}
        error={form.errors.code}
        hint={
          isEdit
            ? undefined
            : 'Kosongkan untuk kode otomatis OBS-XXX-001, atau isi singkatan klinis (mis. SUHU_C).'
        }
      >
        {(aria) => (
          <CodeInput
            mode="upper"
            id="obsCode"
            name="obsCode"
            placeholder={isEdit ? 'TEMP_C' : 'Otomatis (mis. OBS-SHU-001)'}
            value={form.values.code}
            invalid={Boolean(form.errors.code)}
            onValueChange={(v) => form.setValue('code', v)}
            onBlur={() => form.blur('code')}
            {...aria}
          />
        )}
      </FieldShell>
      <TextField
        name="obsName"
        label="Nama parameter observasi"
        placeholder="Suhu Tubuh Rektal"
        value={form.values.displayName}
        error={form.errors.displayName}
        onChange={(e) => form.setValue('displayName', e.target.value)}
        onBlur={() => form.blur('displayName')}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          name="obsKind"
          label="Tipe nilai"
          value={form.values.valueKind}
          error={form.errors.valueKind}
          options={OBSERVATION_VALUE_KIND_OPTIONS}
          onChange={(e) =>
            form.setValue('valueKind', e.target.value as 'NUMERIC' | 'TEXT' | 'BOOLEAN')
          }
        />
        <TextField
          name="obsUnit"
          label="Satuan standar"
          optional
          placeholder="°C / kg / bpm / mmHg"
          value={form.values.defaultUnit}
          error={form.errors.defaultUnit}
          onChange={(e) => form.setValue('defaultUnit', e.target.value)}
        />
      </div>
      {isEdit && (
        <CheckboxField
          name="obsActive"
          label="Tipe observasi aktif"
          description="Nonaktifkan jika parameter tanda vital tidak lagi dipakai pada pemeriksaan baru."
          checked={form.values.isActive}
          onChange={(e) => form.setValue('isActive', e.target.checked)}
        />
      )}
    </form>
  );
}

export function ObservationTypesPanel({
  orgId,
  canManage,
}: {
  orgId: string;
  canManage: boolean;
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<ObservationTypeRow | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ObservationTypeRow | null>(null);
  const debouncedSearch = useDebouncedValue(search, 350);
  const pag = useServerPagination(10, debouncedSearch.trim());

  const openCreate = useCallback(() => {
    setEditing(null);
    setDrawerOpen(true);
  }, []);

  const openEdit = useCallback((row: ObservationTypeRow) => {
    setEditing(row);
    setDrawerOpen(true);
  }, []);

  const closeDrawer = useCallback(() => {
    if (isSubmitting) return;
    setDrawerOpen(false);
    setEditing(null);
  }, [isSubmitting]);

  const query = useQuery({
    queryKey: [
      ...tenantQueryKey(orgId, null, 'catalog-observation-types'),
      debouncedSearch.trim(),
      pag.page,
      pag.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pag.page),
        page_size: String(pag.pageSize),
        include_inactive: 'true',
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      const res = await apiRequest<ObservationTypeRow[]>(
        `/catalogs/observation-types?${qs.toString()}`,
        { organizationId: orgId },
      );
      return { items: extractList<ObservationTypeRow>(res.data), meta: res.meta };
    },
    retry: false,
  });

  const deleteMutation = useMutation({
    mutationFn: (row: ObservationTypeRow) =>
      apiRequest(`/catalogs/observation-types/${row.id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      setPendingDelete(null);
      toast.success('Tipe observasi kustom berhasil dihapus.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-observation-types'),
      });
    },
    onError: (err) => {
      setPendingDelete(null);
      toast.error(describeApiError(err, 'Gagal menghapus tipe observasi.'));
    },
  });

  const columns = useMemo<ColumnDef<ObservationTypeRow, unknown>[]>(() => {
    const cols: ColumnDef<ObservationTypeRow, unknown>[] = [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ getValue }) => <span className="font-mono text-xs">{String(getValue())}</span>,
      },
      {
        accessorKey: 'display_name',
        header: 'Parameter observasi',
        cell: ({ row }) => (
          <div>
            <span className="font-medium text-ink">{row.original.display_name}</span>
            {row.original.default_unit && (
              <span className="ml-2 rounded bg-paper-deep px-1.5 py-0.5 font-mono text-[11px] text-ink-soft">
                {row.original.default_unit}
              </span>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'value_kind',
        header: 'Tipe nilai',
        cell: ({ getValue }) => (
          <Badge tone="ochre">
            {OBSERVATION_VALUE_KIND_LABELS[String(getValue())] ?? String(getValue())}
          </Badge>
        ),
      },
      {
        accessorKey: 'is_global',
        header: 'Sumber',
        cell: ({ getValue }) =>
          getValue() ? <Badge tone="forest">Standar Global</Badge> : <Badge>Kustom Klinik</Badge>,
      },
      {
        accessorKey: 'is_active',
        header: 'Status',
        cell: ({ getValue }) => (
          <Badge tone={getValue() ? 'ok' : 'neutral'}>{getValue() ? 'Aktif' : 'Nonaktif'}</Badge>
        ),
      },
    ];
    if (canManage) {
      cols.push({
        id: 'actions',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => {
          if (row.original.is_global) {
            return <span className="text-xs text-ink-mute">Baca-saja</span>;
          }
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => openEdit(row.original)}
              >
                Ubah
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-danger-600 hover:bg-danger-50 hover:text-danger-600"
                iconLeft={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => setPendingDelete(row.original)}
              >
                Hapus
              </Button>
            </div>
          );
        },
      });
    }
    return cols;
  }, [canManage, openEdit]);

  const items = query.data?.items ?? [];
  const meta = pag.resolveMeta(query.data?.meta, items.length);

  return (
    <>
      <Panel
        title={`Tipe observasi & tanda vital (${meta.totalItems})`}
        description="Parameter tanda vital & hasil observasi fisik (suhu, berat badan, detak jantung, BCS, dll.) saat pemeriksaan klinis."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode atau parameter…"
                className="h-9 pl-9"
              />
            </div>
            {canManage && (
              <Button
                type="button"
                size="sm"
                iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={openCreate}
              >
                Tambah Tipe Observasi
              </Button>
            )}
          </div>
        }
        flush
      >
        {query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <>
            <DataTable
              columns={columns}
              data={items}
              isLoading={query.isLoading && items.length === 0}
              disablePagination
              emptyIcon={<Activity className="h-5 w-5" aria-hidden="true" />}
              emptyTitle="Belum ada tipe observasi"
              emptyDescription="Tambahkan parameter observasi klinis kustom sesuai protokol pemeriksaan klinik Anda."
            />
            {items.length > 0 && (
              <TablePagination
                {...meta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={pag.setPage}
                onPageSizeChange={pag.setPageSize}
              />
            )}
          </>
        )}
      </Panel>

      <Drawer
        open={drawerOpen}
        onClose={closeDrawer}
        size="md"
        title={editing ? 'Ubah Tipe Observasi' : 'Tambah Tipe Observasi'}
        description={
          editing
            ? 'Perbarui kode, nama parameter, satuan standar, atau status aktifnya.'
            : 'Tambahkan parameter observasi kustom yang muncul saat pencatatan rekam medis.'
        }
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={closeDrawer}
            >
              Batal
            </Button>
            <Button type="submit" form={OBS_FORM_ID} loading={isSubmitting}>
              Simpan
            </Button>
          </>
        }
      >
        <ObservationTypeForm
          key={editing?.id ?? 'create'}
          orgId={orgId}
          initialData={editing}
          formId={OBS_FORM_ID}
          onPendingChange={setIsSubmitting}
          onSuccess={() => {
            setDrawerOpen(false);
            setEditing(null);
          }}
        />
      </Drawer>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        tone="danger"
        title="Hapus tipe observasi ini?"
        description={`Tipe observasi "${pendingDelete?.display_name ?? ''}" (${pendingDelete?.code ?? ''}) akan dihapus permanen. Jika sudah tercatat pada rekam medis pasien, penghapusan akan ditolak.`}
        confirmLabel="Ya, hapus"
        loading={deleteMutation.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => pendingDelete && deleteMutation.mutate(pendingDelete)}
      />
    </>
  );
}
