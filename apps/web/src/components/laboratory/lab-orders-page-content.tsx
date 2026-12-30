'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Eye, FlaskConical, Lock, Pencil, Plus, Receipt, Search, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { QuickBillDrawer } from '@/components/finance/quick-bill-drawer';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Alert, ErrorState } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { usePetCombobox } from '@/hooks/use-entity-comboboxes';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import {
  LAB_ORDER_CREATE_INITIAL,
  LAB_ORDER_EDIT_INITIAL,
  LAB_PRIORITY_LABELS,
  LAB_PRIORITY_OPTIONS,
  LAB_STATUS_FILTER_OPTIONS,
  LAB_STATUS_LABELS,
} from './laboratory.constants';
import { getLabInvoiceBadgeTone, useLabBillingPermissions } from './laboratory.hooks';
import {
  createLabOrderSchema,
  updateLabOrderSchema,
  type CreateLabOrderValues,
  type UpdateLabOrderValues,
} from './laboratory.schemas';
import type { LabOrderItem, LabOrderPriority } from './laboratory.types';

export function LabOrdersPageContent({
  orgId,
  orgSlug,
  branchId,
  canManage,
  canIssueInvoice,
  canRecordPayment,
  canReadInvoice,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  canManage: boolean;
  canIssueInvoice?: boolean;
  canRecordPayment?: boolean;
  canReadInvoice?: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const [statusFilter, setStatusFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [editingOrder, setEditingOrder] = useState<LabOrderItem | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [deletingOrder, setDeletingOrder] = useState<LabOrderItem | null>(null);
  const [billingTarget, setBillingTarget] = useState<LabOrderItem | null>(null);

  const billingPerms = useLabBillingPermissions(orgId, branchId, {
    canIssueInvoice,
    canRecordPayment,
    canReadInvoice,
  });
  const canViewInvoice = billingPerms.canIssueInvoice || billingPerms.canReadInvoice;

  const pagination = useServerPagination(10, `${debouncedSearch.trim()}|${statusFilter}`);
  const form = useZodForm(createLabOrderSchema, LAB_ORDER_CREATE_INITIAL);
  const editForm = useZodForm(updateLabOrderSchema, LAB_ORDER_EDIT_INITIAL);
  const resetEditForm = editForm.reset;
  const petCombo = usePetCombobox(orgId, { enabled: createOpen });

  const query = useQuery({
    queryKey: tenantQueryKey(orgId, branchId ?? null, 'lab-orders', {
      q: debouncedSearch.trim(),
      statusFilter,
      page: pagination.page,
      pageSize: pagination.pageSize,
    }),
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      if (statusFilter) qs.set('status', statusFilter);
      const res = await apiRequest<LabOrderItem[]>(`/laboratory/orders?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
      return { items: res.data, pagination: res.meta };
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreateLabOrderValues) =>
      apiRequest<LabOrderItem>('/laboratory/orders', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          pet_id: values.pet_id,
          panel_name: values.panel_name,
          priority: values.priority,
          clinical_notes: values.clinical_notes || undefined,
        },
      }),
    onMutate: () => setCreateError(null),
    onSuccess: (res) => {
      toast.success(`Order laboratorium ${res.data.order_number} berhasil dibuat.`);
      form.reset(LAB_ORDER_CREATE_INITIAL);
      setCreateError(null);
      setCreateOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['tenant', orgId] });
      router.push(`/org/${orgSlug}/laboratory/${res.data.id}`);
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal membuat order laboratorium.');
      setCreateError(msg);
      toast.error(msg);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, values }: { id: string; values: UpdateLabOrderValues }) =>
      apiRequest<LabOrderItem>(`/laboratory/orders/${id}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: {
          panel_name: values.panel_name.trim(),
          priority: values.priority,
          clinical_notes: values.clinical_notes?.trim() ? values.clinical_notes.trim() : null,
        },
      }),
    onMutate: () => setEditError(null),
    onSuccess: (res) => {
      toast.success(`Order laboratorium ${res.data.order_number} berhasil diperbarui.`);
      setEditError(null);
      setEditingOrder(null);
      void queryClient.invalidateQueries({ queryKey: ['tenant', orgId] });
      void queryClient.invalidateQueries({ queryKey: ['lab-order', orgId, res.data.id] });
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal memperbarui order laboratorium.');
      setEditError(msg);
      toast.error(msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/laboratory/orders/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: () => {
      toast.success('Order laboratorium berhasil dihapus.');
      setDeletingOrder(null);
      void queryClient.invalidateQueries({ queryKey: ['tenant', orgId] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus order laboratorium.'));
    },
  });

  const openCreateDrawer = () => {
    form.reset(LAB_ORDER_CREATE_INITIAL);
    setCreateError(null);
    setCreateOpen(true);
  };

  const openEditDrawer = useCallback(
    (order: LabOrderItem) => {
      resetEditForm({
        panel_name: order.panel_name,
        priority: order.priority,
        clinical_notes: order.clinical_notes ?? '',
      });
      setEditError(null);
      setEditingOrder(order);
    },
    [resetEditForm],
  );

  const columns = useMemo<ColumnDef<LabOrderItem>[]>(
    () => [
      {
        accessorKey: 'order_number',
        header: 'No. Order Lab',
        cell: ({ row }) => (
          <Link
            href={`/org/${orgSlug}/laboratory/${row.original.id}`}
            className="font-mono text-xs font-semibold text-forest-800 hover:underline"
          >
            {row.original.order_number}
          </Link>
        ),
      },
      { accessorKey: 'pet_name', header: 'Pasien Hewan' },
      { accessorKey: 'panel_name', header: 'Panel Pemeriksaan' },
      {
        accessorKey: 'priority',
        header: 'Prioritas',
        cell: ({ row }) => (
          <Badge
            tone={
              row.original.priority === 'STAT'
                ? 'danger'
                : row.original.priority === 'URGENT'
                  ? 'warn'
                  : 'neutral'
            }
          >
            {LAB_PRIORITY_LABELS[row.original.priority] ?? row.original.priority}
          </Badge>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => {
          const order = row.original;
          const hasInvoice = Boolean(order.invoice_id && order.invoice_number);
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={order.status === 'VERIFIED' ? 'ok' : 'forest'}>
                {LAB_STATUS_LABELS[order.status]}
              </Badge>
              {hasInvoice &&
                (canViewInvoice && Boolean(branchId) ? (
                  <button
                    type="button"
                    onClick={() => setBillingTarget(order)}
                    className="inline-flex cursor-pointer rounded-full transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600/40"
                    title="Lihat ringkasan faktur & cetak A4"
                  >
                    <Badge
                      tone={getLabInvoiceBadgeTone(order.invoice_status)}
                      className="gap-1 font-mono text-[11px]"
                    >
                      <Receipt className="h-3 w-3" aria-hidden="true" />
                      Faktur #{order.invoice_number}
                    </Badge>
                  </button>
                ) : (
                  <Badge
                    tone={getLabInvoiceBadgeTone(order.invoice_status)}
                    className="gap-1 font-mono text-[11px]"
                  >
                    <Receipt className="h-3 w-3" aria-hidden="true" />
                    Faktur #{order.invoice_number}
                  </Badge>
                ))}
            </div>
          );
        },
      },
      {
        accessorKey: 'created_at',
        header: 'Waktu Order',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-ink-soft">
            {formatDateTime(row.original.created_at)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => {
          const order = row.original;
          const isMutable = order.status !== 'VERIFIED' && order.status !== 'CANCELLED';
          const hasInvoice = Boolean(order.invoice_id && order.invoice_number);
          const canCreateBillRow =
            billingPerms.canIssueInvoice &&
            !hasInvoice &&
            Boolean(branchId) &&
            order.status !== 'CANCELLED';
          const canViewInvoiceRow = hasInvoice && canViewInvoice && Boolean(branchId);
          return (
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              {(canCreateBillRow || canViewInvoiceRow) && (
                <Button
                  type="button"
                  size="sm"
                  variant={hasInvoice ? 'secondary' : 'primary'}
                  className="h-8 whitespace-nowrap px-2.5 text-xs"
                  onClick={() => setBillingTarget(order)}
                >
                  <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                  {hasInvoice ? 'Lihat Faktur' : 'Tagih / Faktur'}
                </Button>
              )}
              <Link
                href={`/org/${orgSlug}/laboratory/${order.id}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-white px-2.5 text-xs font-medium text-ink shadow-xs transition-colors hover:bg-paper-deep/80"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                Detail
              </Link>
              {canManage && branchId && isMutable && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 px-2.5 text-xs"
                    onClick={() => openEditDrawer(order)}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Ubah
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 px-2.5 text-xs text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                    onClick={() => setDeletingOrder(order)}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Hapus
                  </Button>
                </>
              )}
              {order.status === 'VERIFIED' && (
                <Badge tone="neutral" className="gap-1 text-[11px]">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Terkunci
                </Badge>
              )}
            </div>
          );
        },
      },
    ],
    [orgSlug, canManage, billingPerms.canIssueInvoice, canViewInvoice, branchId, openEditDrawer],
  );

  const items = query.data?.items ?? [];
  const meta = pagination.resolveMeta(query.data?.pagination, items.length);

  return (
    <>
      <Panel
        title="Daftar Order Laboratorium"
        description="Kelola permintaan pemeriksaan lab, pencatatan sampel, input parameter hasil, dan verifikasi terkunci."
        actions={
          canManage ? (
            <Button type="button" size="sm" onClick={openCreateDrawer} disabled={!branchId}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Order Lab Baru
            </Button>
          ) : undefined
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
              toolbar={
                <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
                  <div className="relative w-full sm:w-64">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                      aria-hidden="true"
                    />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Cari nomor order, pasien, panel…"
                      className="h-9 pl-9"
                    />
                  </div>
                  <Select
                    aria-label="Filter status laboratorium"
                    placeholder="Filter status…"
                    value={statusFilter}
                    options={LAB_STATUS_FILTER_OPTIONS}
                    className="w-full sm:w-48"
                    onChange={(e) => setStatusFilter(e.target.value)}
                  />
                </div>
              }
              emptyIcon={<FlaskConical className="h-5 w-5" aria-hidden="true" />}
              emptyTitle="Belum ada order laboratorium"
              emptyDescription="Buat order pemeriksaan darah, urin, feses, atau panel kimia klinis untuk pasien cabang ini."
              emptyAction={
                canManage ? (
                  <Button type="button" size="sm" onClick={openCreateDrawer} disabled={!branchId}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Order Lab Baru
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
              />
            )}
          </>
        )}
      </Panel>

      <Drawer
        open={createOpen}
        onClose={() => {
          if (!createMutation.isPending) setCreateOpen(false);
        }}
        title="Order Pemeriksaan Laboratorium Baru"
        description="Daftarkan permintaan panel laboratorium untuk pasien hewan cabang ini."
        size="lg"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={createMutation.isPending}
              onClick={() => setCreateOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="lab-order-create-drawer-form"
              loading={createMutation.isPending}
              disabled={!branchId}
            >
              <FlaskConical className="h-4 w-4" aria-hidden="true" />
              Buat Order Lab
            </Button>
          </>
        }
      >
        <form
          id="lab-order-create-drawer-form"
          noValidate
          onSubmit={form.handleSubmit((values) => createMutation.mutate(values))}
          className="space-y-4"
        >
          {createError && <Alert tone="danger">{createError}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Pasien hewan" htmlFor="lab-pet" required error={form.errors.pet_id}>
              <Select
                id="lab-pet"
                placeholder="Pilih pasien hewan…"
                invalid={Boolean(form.errors.pet_id)}
                value={form.values.pet_id}
                {...petCombo.selectProps}
                onChange={(e) => form.setValue('pet_id', e.target.value)}
              />
            </Field>
            <Field label="Prioritas" htmlFor="lab-prio" required>
              <Select
                id="lab-prio"
                placeholder="Pilih prioritas…"
                value={form.values.priority}
                options={LAB_PRIORITY_OPTIONS}
                onChange={(e) => form.setValue('priority', e.target.value as LabOrderPriority)}
              />
            </Field>
          </div>

          <Field
            label="Nama panel pemeriksaan"
            htmlFor="lab-panel"
            required
            error={form.errors.panel_name}
          >
            <Input
              id="lab-panel"
              placeholder="Contoh: Hematologi Lengkap (CBC), Kimia Darah Ginjal & Hati, Urinalisis"
              invalid={Boolean(form.errors.panel_name)}
              value={form.values.panel_name}
              onChange={(e) => form.setValue('panel_name', e.target.value)}
            />
          </Field>

          <Field label="Catatan klinis / indikasi (opsional)" htmlFor="lab-notes">
            <Textarea
              id="lab-notes"
              rows={3}
              placeholder="Tuliskan indikasi klinis atau instruksi khusus pengambilan sampel…"
              value={form.values.clinical_notes}
              onChange={(e) => form.setValue('clinical_notes', e.target.value)}
            />
          </Field>
        </form>
      </Drawer>

      {/* Drawer Ubah Order Lab */}
      <Drawer
        open={Boolean(editingOrder)}
        onClose={() => {
          if (!updateMutation.isPending) {
            setEditError(null);
            setEditingOrder(null);
          }
        }}
        title="Ubah Order Laboratorium"
        description={
          editingOrder
            ? `${editingOrder.order_number} · Pasien ${editingOrder.pet_name}`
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
                setEditingOrder(null);
              }}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="lab-order-edit-drawer-form"
              loading={updateMutation.isPending}
              disabled={!branchId}
            >
              <FlaskConical className="h-4 w-4" aria-hidden="true" />
              Simpan Perubahan
            </Button>
          </>
        }
      >
        <form
          id="lab-order-edit-drawer-form"
          noValidate
          onSubmit={editForm.handleSubmit((values) => {
            if (editingOrder) {
              updateMutation.mutate({ id: editingOrder.id, values });
            }
          })}
          className="space-y-4"
        >
          {editError && <Alert tone="danger">{editError}</Alert>}

          {editingOrder && (
            <div className="rounded-lg border border-line bg-paper/50 px-3.5 py-2.5 text-xs">
              <span className="font-mono font-semibold text-forest-800">
                {editingOrder.order_number}
              </span>
              <span className="text-ink-soft"> · Pasien: </span>
              <strong className="text-ink">{editingOrder.pet_name}</strong>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Nama panel pemeriksaan"
              htmlFor="lab-edit-panel"
              required
              error={editForm.errors.panel_name}
            >
              <Input
                id="lab-edit-panel"
                placeholder="Contoh: Hematologi Lengkap (CBC)"
                invalid={Boolean(editForm.errors.panel_name)}
                value={editForm.values.panel_name}
                onChange={(e) => editForm.setValue('panel_name', e.target.value)}
              />
            </Field>
            <Field label="Prioritas" htmlFor="lab-edit-prio" required>
              <Select
                id="lab-edit-prio"
                placeholder="Pilih prioritas…"
                value={editForm.values.priority}
                options={LAB_PRIORITY_OPTIONS}
                onChange={(e) =>
                  editForm.setValue('priority', e.target.value as LabOrderPriority)
                }
              />
            </Field>
          </div>

          <Field
            label="Catatan klinis / indikasi (opsional)"
            htmlFor="lab-edit-notes"
            error={editForm.errors.clinical_notes}
          >
            <Textarea
              id="lab-edit-notes"
              rows={3}
              placeholder="Tuliskan indikasi klinis atau instruksi khusus pengambilan sampel…"
              value={editForm.values.clinical_notes}
              onChange={(e) => editForm.setValue('clinical_notes', e.target.value)}
            />
          </Field>
        </form>
      </Drawer>

      {/* Dialog Konfirmasi Hapus Order Lab */}
      <ConfirmDialog
        open={Boolean(deletingOrder)}
        tone="danger"
        title="Hapus order laboratorium?"
        description={
          deletingOrder
            ? `Order ${deletingOrder.order_number} (${deletingOrder.panel_name}) untuk ${deletingOrder.pet_name} beserta sampel dan hasil sementara yang belum diverifikasi akan dihapus secara permanen.`
            : 'Order laboratorium ini akan dihapus secara permanen.'
        }
        confirmLabel="Ya, hapus order"
        loading={deleteMutation.isPending}
        onCancel={() => {
          if (!deleteMutation.isPending) setDeletingOrder(null);
        }}
        onConfirm={() => {
          if (deletingOrder) deleteMutation.mutate(deletingOrder.id);
        }}
      />

      <QuickBillDrawer
        open={Boolean(billingTarget)}
        orgId={orgId}
        branchId={branchId}
        sourceType="LAB_ORDER"
        sourceId={billingTarget?.id}
        title={
          billingTarget
            ? billingTarget.invoice_id
              ? `Faktur Lab ${billingTarget.order_number} — ${billingTarget.pet_name}`
              : `Tagih Order Lab ${billingTarget.order_number} — ${billingTarget.pet_name}`
            : 'Buat Tagihan Laboratorium'
        }
        canIssueInvoice={billingPerms.canIssueInvoice}
        canRecordPayment={billingPerms.canRecordPayment}
        onClose={() => setBillingTarget(null)}
        onSuccess={async () => {
          await queryClient.invalidateQueries({
            queryKey: tenantQueryKey(orgId, branchId ?? null, 'lab-orders'),
          });
          await queryClient.invalidateQueries({ queryKey: ['lab-order', orgId] });
        }}
      />
    </>
  );
}
