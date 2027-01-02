'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Activity, Pencil, Plus, Receipt, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { DataTable } from '@/components/data-table';
import { QuickBillDrawer } from '@/components/finance/quick-bill-drawer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { ErrorState } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { usePetCombobox } from '@/hooks/use-entity-comboboxes';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { SURGERY_STATUS_META } from './surgery.constants';
import { getSurgeryInvoiceBadgeTone, useSurgeryBillingPermissions } from './surgery.hooks';
import { createSurgerySchema, updateSurgerySchema } from './surgery.schemas';
import type { SurgeryListItem } from './surgery.types';

const PRE_START_STATUSES = ['REQUESTED', 'SCHEDULED', 'PREPARATION', 'PRE_OP'];

function toLocalDateTimeInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function SurgeryListPanel({
  orgSlug,
  orgId,
  branchId,
  canManage,
  canIssueInvoice,
  canRecordPayment,
  canReadInvoice,
}: {
  orgSlug: string;
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
  canIssueInvoice?: boolean;
  canRecordPayment?: boolean;
  canReadInvoice?: boolean;
}) {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editingSurgery, setEditingSurgery] = useState<SurgeryListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SurgeryListItem | null>(null);
  const [billingTarget, setBillingTarget] = useState<SurgeryListItem | null>(null);

  const billingPerms = useSurgeryBillingPermissions(orgId, branchId, {
    canIssueInvoice,
    canRecordPayment,
    canReadInvoice,
  });
  const canViewInvoice = billingPerms.canIssueInvoice || billingPerms.canReadInvoice;

  const pagination = useServerPagination(10, statusFilter);
  const petCombo = usePetCombobox(orgId, { enabled: createOpen });

  const createForm = useZodForm(createSurgerySchema, {
    pet_id: '',
    procedure_name: '',
    scheduled_at: '',
    notes: '',
  });

  const editForm = useZodForm(updateSurgerySchema, {
    procedure_name: '',
    scheduled_at: '',
    notes: '',
  });

  const listQuery = useQuery({
    queryKey: ['surgeries', orgId, branchId, statusFilter, pagination.page, pagination.pageSize],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (statusFilter) qs.set('status', statusFilter);
      return apiRequest<SurgeryListItem[]>(`/surgeries?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const createMut = useMutation({
    mutationFn: async (vals: typeof createForm.values) => {
      await apiRequest('/surgeries', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          pet_id: vals.pet_id,
          procedure_name: vals.procedure_name.trim(),
          scheduled_at: vals.scheduled_at ? new Date(vals.scheduled_at).toISOString() : undefined,
          notes: vals.notes?.trim() || undefined,
        },
      });
    },
    onSuccess: async () => {
      toast.success('Jadwal pembedahan berhasil disimpan.');
      createForm.reset({ pet_id: '', procedure_name: '', scheduled_at: '', notes: '' });
      setCreateOpen(false);
      await qc.invalidateQueries({ queryKey: ['surgeries', orgId, branchId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menjadwalkan pembedahan.')),
  });

  const updateMut = useMutation({
    mutationFn: async ({
      target,
      vals,
    }: {
      target: SurgeryListItem;
      vals: typeof editForm.values;
    }) => {
      await apiRequest(`/surgeries/${target.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: {
          procedure_name: vals.procedure_name.trim(),
          scheduled_start_at: vals.scheduled_at
            ? new Date(vals.scheduled_at).toISOString()
            : null,
          notes: vals.notes?.trim() || null,
          version: target.version,
        },
      });
    },
    onSuccess: async () => {
      toast.success('Jadwal pembedahan berhasil diperbarui.');
      setEditingSurgery(null);
      await qc.invalidateQueries({ queryKey: ['surgeries', orgId, branchId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memperbarui jadwal pembedahan.')),
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest(`/surgeries/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      });
    },
    onSuccess: async () => {
      toast.success('Jadwal pembedahan berhasil dihapus.');
      setDeleteTarget(null);
      await qc.invalidateQueries({ queryKey: ['surgeries', orgId, branchId] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus jadwal pembedahan.'));
      setDeleteTarget(null);
    },
  });

  const openCreateDrawer = () => {
    createForm.reset({ pet_id: '', procedure_name: '', scheduled_at: '', notes: '' });
    setCreateOpen(true);
  };

  const openEditDrawer = (item: SurgeryListItem) => {
    setEditingSurgery(item);
    editForm.reset({
      procedure_name: item.procedure_name,
      scheduled_at: toLocalDateTimeInput(item.scheduled_at),
      notes: item.notes ?? '',
    });
  };

  const columns: ColumnDef<SurgeryListItem>[] = [
    {
      header: 'Prosedur & Pasien',
      accessorKey: 'procedure_name',
      cell: ({ row }) => (
        <div>
          <Link
            href={`/org/${orgSlug}/surgery/${row.original.id}`}
            className="font-semibold text-forest-700 hover:underline"
          >
            {row.original.procedure_name}
          </Link>
          <p className="text-xs text-ink-soft">Pasien: {row.original.pet_name ?? row.original.pet_id}</p>
        </div>
      ),
    },
    {
      header: 'Jadwal',
      accessorKey: 'scheduled_at',
      cell: ({ row }) => (
        <span className="font-mono text-xs text-ink-soft">
          {row.original.scheduled_at
            ? formatDateTime(row.original.scheduled_at)
            : 'Belum dijadwalkan'}
        </span>
      ),
    },
    {
      header: 'Status',
      accessorKey: 'status',
      cell: ({ row }) => {
        const item = row.original;
        const meta = SURGERY_STATUS_META[item.status] ?? {
          label: item.status,
          tone: 'neutral' as const,
        };
        const hasInvoice = Boolean(item.invoice_id && item.invoice_number);
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={meta.tone}>{meta.label}</Badge>
            {hasInvoice &&
              (canViewInvoice && Boolean(branchId) ? (
                <button
                  type="button"
                  onClick={() => setBillingTarget(item)}
                  className="inline-flex cursor-pointer rounded-full transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600/40"
                  title="Lihat ringkasan faktur & cetak A4"
                >
                  <Badge
                    tone={getSurgeryInvoiceBadgeTone(item.invoice_status)}
                    className="gap-1 font-mono text-[11px]"
                  >
                    <Receipt className="h-3 w-3" aria-hidden="true" />
                    Faktur #{item.invoice_number}
                  </Badge>
                </button>
              ) : (
                <Badge
                  tone={getSurgeryInvoiceBadgeTone(item.invoice_status)}
                  className="gap-1 font-mono text-[11px]"
                >
                  <Receipt className="h-3 w-3" aria-hidden="true" />
                  Faktur #{item.invoice_number}
                </Badge>
              ))}
          </div>
        );
      },
    },
    {
      header: 'Aksi',
      id: 'actions',
      cell: ({ row }) => {
        const item = row.original;
        const isEditable = PRE_START_STATUSES.includes(item.status);
        const hasInvoice = Boolean(item.invoice_id && item.invoice_number);
        const canCreateBillRow =
          billingPerms.canIssueInvoice &&
          !hasInvoice &&
          Boolean(branchId) &&
          item.status !== 'CANCELLED';
        const canViewInvoiceRow = hasInvoice && canViewInvoice && Boolean(branchId);
        return (
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {(canCreateBillRow || canViewInvoiceRow) && (
              <Button
                type="button"
                size="sm"
                variant={hasInvoice ? 'secondary' : 'primary'}
                className="whitespace-nowrap"
                onClick={() => setBillingTarget(item)}
              >
                <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                {hasInvoice ? 'Lihat Faktur' : 'Buat Tagihan / Faktur'}
              </Button>
            )}
            {canManage && isEditable && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => openEditDrawer(item)}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Ubah
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                  onClick={() => setDeleteTarget(item)}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Hapus
                </Button>
              </>
            )}
            <Link href={`/org/${orgSlug}/surgery/${item.id}`}>
              <Button size="sm" variant="secondary">
                Buka Detail Bedah
              </Button>
            </Link>
          </div>
        );
      },
    },
  ];

  const items = listQuery.data?.data ?? [];
  const meta = pagination.resolveMeta(listQuery.data?.meta, items.length);

  return (
    <>
      <Panel
        flush
        title={`Daftar Pembedahan & Anestesi (${meta.totalItems})`}
        description="Pantau jadwal tindakan bedah, persiapan pra-operasi, anestesi, hingga pemulihan pasien."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-44"
              aria-label="Filter status pembedahan"
            >
              <option value="">Semua status</option>
              {Object.entries(SURGERY_STATUS_META).map(([key, cfg]) => (
                <option key={key} value={key}>
                  {cfg.label}
                </option>
              ))}
            </Select>
            {canManage && (
              <Button type="button" size="sm" onClick={openCreateDrawer} disabled={!branchId}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Jadwalkan Bedah
              </Button>
            )}
          </div>
        }
      >
        {listQuery.isError ? (
          <ErrorState error={listQuery.error} onRetry={() => void listQuery.refetch()} />
        ) : (
          <>
            <DataTable
              columns={columns}
              data={items}
              isLoading={listQuery.isLoading && items.length === 0}
              disablePagination
              emptyIcon={<Activity className="h-5 w-5" aria-hidden="true" />}
              emptyTitle="Belum ada jadwal pembedahan"
              emptyDescription="Tindakan pembedahan yang dijadwalkan pada cabang ini akan tampil di sini."
              emptyAction={
                canManage ? (
                  <Button type="button" size="sm" onClick={openCreateDrawer} disabled={!branchId}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Jadwalkan Bedah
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

      {/* Drawer Jadwalkan Bedah Baru */}
      <Drawer
        open={createOpen}
        onClose={() => {
          if (!createMut.isPending) setCreateOpen(false);
        }}
        title="Jadwalkan Pembedahan Baru"
        description="Buat jadwal tindakan bedah dan catat persiapan awal pasien."
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={createMut.isPending}
              onClick={() => setCreateOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="surgery-create-drawer-form"
              loading={createMut.isPending}
              disabled={!branchId}
            >
              Simpan Jadwal
            </Button>
          </>
        }
      >
        <form
          id="surgery-create-drawer-form"
          noValidate
          className="space-y-4"
          onSubmit={createForm.handleSubmit((v) => createMut.mutate(v))}
        >
          <Field label="Pasien hewan" htmlFor="surg-pet" error={createForm.errors.pet_id} required>
            <Select
              id="surg-pet"
              value={createForm.values.pet_id}
              invalid={Boolean(createForm.errors.pet_id)}
              placeholder="Pilih pasien…"
              {...petCombo.selectProps}
              onChange={(e) => createForm.setValue('pet_id', e.target.value)}
            />
          </Field>
          <Field
            label="Nama prosedur bedah"
            htmlFor="surg-proc"
            error={createForm.errors.procedure_name}
            required
          >
            <Input
              id="surg-proc"
              value={createForm.values.procedure_name}
              invalid={Boolean(createForm.errors.procedure_name)}
              onChange={(e) => createForm.setValue('procedure_name', e.target.value)}
              placeholder="Contoh: Ovariohisterektomi / Pengangkatan Massa"
            />
          </Field>
          <Field label="Jadwal operasi" htmlFor="surg-date">
            <Input
              id="surg-date"
              type="datetime-local"
              value={createForm.values.scheduled_at ?? ''}
              onChange={(e) => createForm.setValue('scheduled_at', e.target.value)}
            />
          </Field>
          <Field label="Catatan persiapan / rencana anestesi" htmlFor="surg-notes">
            <Textarea
              id="surg-notes"
              placeholder="Tulis catatan puasa, persiapan kamar operasi, atau rencana anestesi…"
              rows={3}
              value={createForm.values.notes ?? ''}
              onChange={(e) => createForm.setValue('notes', e.target.value)}
            />
          </Field>
        </form>
      </Drawer>

      {/* Drawer Ubah Jadwal Pembedahan */}
      <Drawer
        open={Boolean(editingSurgery)}
        onClose={() => {
          if (!updateMut.isPending) setEditingSurgery(null);
        }}
        title="Ubah Jadwal Pembedahan"
        description={
          editingSurgery
            ? `Pasien: ${editingSurgery.pet_name ?? editingSurgery.pet_id}`
            : undefined
        }
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={updateMut.isPending}
              onClick={() => setEditingSurgery(null)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="surgery-edit-drawer-form"
              loading={updateMut.isPending}
            >
              Simpan Perubahan
            </Button>
          </>
        }
      >
        <form
          id="surgery-edit-drawer-form"
          noValidate
          className="space-y-4"
          onSubmit={editForm.handleSubmit((vals) => {
            if (editingSurgery) updateMut.mutate({ target: editingSurgery, vals });
          })}
        >
          <Field
            label="Nama prosedur bedah"
            htmlFor="edit-surg-proc"
            error={editForm.errors.procedure_name}
            required
          >
            <Input
              id="edit-surg-proc"
              value={editForm.values.procedure_name}
              invalid={Boolean(editForm.errors.procedure_name)}
              onChange={(e) => editForm.setValue('procedure_name', e.target.value)}
            />
          </Field>
          <Field label="Jadwal operasi" htmlFor="edit-surg-date">
            <Input
              id="edit-surg-date"
              type="datetime-local"
              value={editForm.values.scheduled_at ?? ''}
              onChange={(e) => editForm.setValue('scheduled_at', e.target.value)}
            />
          </Field>
          <Field label="Catatan persiapan / rencana anestesi" htmlFor="edit-surg-notes">
            <Textarea
              id="edit-surg-notes"
              rows={3}
              value={editForm.values.notes ?? ''}
              onChange={(e) => editForm.setValue('notes', e.target.value)}
            />
          </Field>
        </form>
      </Drawer>

      {/* ConfirmDialog Hapus Jadwal Bedah */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus jadwal bedah "${deleteTarget?.procedure_name ?? ''}"?`}
        description="Jadwal pembedahan yang belum dimulai dan belum memiliki catatan anestesi/bedah ini akan dihapus permanen."
        confirmLabel="Ya, Hapus"
        tone="danger"
        loading={deleteMut.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMut.mutate(deleteTarget.id);
        }}
      />

      <QuickBillDrawer
        open={Boolean(billingTarget)}
        orgId={orgId}
        branchId={branchId}
        sourceType="SURGERY"
        sourceId={billingTarget?.id}
        title={
          billingTarget
            ? billingTarget.invoice_id
              ? `Faktur Pembedahan — ${billingTarget.pet_name ?? billingTarget.procedure_name}`
              : `Buat Tagihan Pembedahan — ${billingTarget.pet_name ?? billingTarget.procedure_name}`
            : 'Buat Tagihan Pembedahan'
        }
        canIssueInvoice={billingPerms.canIssueInvoice}
        canRecordPayment={billingPerms.canRecordPayment}
        onClose={() => setBillingTarget(null)}
        onSuccess={async () => {
          await qc.invalidateQueries({ queryKey: ['surgeries', orgId] });
          if (billingTarget) {
            await qc.invalidateQueries({ queryKey: ['surgery-detail', orgId, billingTarget.id] });
          }
        }}
      />
    </>
  );
}
