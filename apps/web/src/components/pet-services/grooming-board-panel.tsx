'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Camera, Pencil, Plus, Receipt, Scissors, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { QuickBillDrawer } from '@/components/finance/quick-bill-drawer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatEnumLabel, formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { GroomingCreateForm } from './grooming-create-form';
import { GroomingPhotosDrawer } from './grooming-photos-drawer';
import { GroomingStatusTransitionDrawer } from './grooming-status-transition-drawer';
import {
  formatGroomingScheduleRange,
  getDefaultGroomingNextAction,
  resolveGroomingSubStage,
} from './grooming.utils';
import {
  GROOMING_PHASE_LABELS,
  GROOMING_STATUS_META,
  GROOMING_TERMINAL_STATUSES,
} from './pet-services.constants';
import type { GroomingBookingItem, GroomingProgressActionTarget } from './pet-services.types';

function getGroomingInvoiceBadgeMeta(status?: string | null): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'PAID':
      return {
        label: 'Lunas',
        className: 'border-emerald-600/30 bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
      };
    case 'PARTIALLY_PAID':
      return {
        label: 'Dibayar Sebagian',
        className: 'border-amber-500/35 bg-amber-50 text-amber-800 hover:bg-amber-100',
      };
    case 'ISSUED':
      return {
        label: 'Terbit',
        className: 'border-amber-500/35 bg-amber-50 text-amber-800 hover:bg-amber-100',
      };
    case 'DRAFT':
      return {
        label: 'Draf',
        className: 'border-line-strong bg-paper-deep text-ink-soft hover:bg-paper',
      };
    default:
      return {
        label: status ? formatEnumLabel(status) : 'Terbit',
        className: 'border-forest-200 bg-forest-50 text-forest-800 hover:bg-forest-100',
      };
  }
}

function getGroomingDeleteBlockReason(booking: GroomingBookingItem): string | null {
  if (booking.status === 'COMPLETED') {
    return 'Sesi grooming yang sudah selesai tidak dapat dihapus demi keutuhan riwayat layanan.';
  }
  if (Number(booking.deposit_paid_amount ?? 0) > 0) {
    return 'Jadwal grooming yang sudah memiliki pembayaran DP tidak dapat dihapus; gunakan pembatalan jadwal.';
  }
  if (booking.invoice_id && booking.invoice_status !== 'VOIDED') {
    return 'Jadwal grooming ini terhubung dengan faktur aktif. Batalkan (void) faktur terlebih dahulu sebelum menghapus.';
  }
  if (booking.public_booking_id) {
    return 'Jadwal grooming dari booking online publik tidak dapat dihapus; gunakan pembatalan status.';
  }
  return null;
}

export function GroomingBoardPanel({
  orgId,
  orgSlug,
  branchId,
  canManage,
  canIssueInvoice = false,
  canRecordPayment = false,
  canReadInvoice = false,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  canManage: boolean;
  canIssueInvoice?: boolean;
  canRecordPayment?: boolean;
  canReadInvoice?: boolean;
}) {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [editingBooking, setEditingBooking] = useState<GroomingBookingItem | null>(null);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [transitionState, setTransitionState] = useState<{
    booking: GroomingBookingItem;
    target: GroomingProgressActionTarget;
  } | null>(null);
  const [photosBooking, setPhotosBooking] = useState<GroomingBookingItem | null>(null);
  const [deletingBooking, setDeletingBooking] = useState<GroomingBookingItem | null>(null);
  const [billingTarget, setBillingTarget] = useState<GroomingBookingItem | null>(null);
  const pagination = useServerPagination(10, statusFilter);
  const canViewInvoiceDrawer = canIssueInvoice || canReadInvoice;

  const bookingsQuery = useQuery({
    queryKey: [
      'grooming-bookings',
      orgId,
      branchId,
      statusFilter,
      pagination.page,
      pagination.pageSize,
    ],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (statusFilter) qs.set('status', statusFilter);
      return apiRequest<GroomingBookingItem[]>(`/grooming-bookings?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (bookingId: string) => {
      await apiRequest(`/grooming-bookings/${bookingId}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      });
    },
    onSuccess: async () => {
      toast.success('Jadwal grooming berhasil dihapus.');
      setDeletingBooking(null);
      await qc.invalidateQueries({ queryKey: ['grooming-bookings', orgId, branchId] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus jadwal grooming.'));
    },
  });

  const columns = useMemo<ColumnDef<GroomingBookingItem>[]>(
    () => [
      {
        header: 'Hewan & Pemilik',
        accessorKey: 'pet_name',
        cell: ({ row }) => {
          const b = row.original;
          return (
            <div>
              <p className="font-medium text-ink">{b.pet_name ?? b.pet_id}</p>
              <p className="text-xs text-ink-soft">{b.customer_name}</p>
              {b.intake_condition_note && (
                <p className="mt-0.5 line-clamp-1 text-[11px] text-ink-mute">
                  {b.intake_condition_note}
                </p>
              )}
            </div>
          );
        },
      },
      {
        header: 'Layanan & Sumber Daya',
        accessorKey: 'service_name',
        cell: ({ row }) => {
          const b = row.original;
          const details = [b.station_name, b.groomer_name].filter(Boolean);
          return (
            <div>
              <p className="text-sm font-medium text-ink">{b.service_name ?? '—'}</p>
              {details.length > 0 && (
                <p className="mt-0.5 text-xs text-ink-mute">{details.join(' · ')}</p>
              )}
            </div>
          );
        },
      },
      {
        header: 'Jadwal',
        accessorKey: 'scheduled_starts_at',
        cell: ({ row }) => {
          const { dateLabel, timeLabel } = formatGroomingScheduleRange(
            row.original.scheduled_starts_at,
            row.original.scheduled_ends_at,
          );
          return (
            <div className="font-mono text-xs text-ink-soft">
              <p className="font-sans font-medium text-ink">{dateLabel}</p>
              <p>{timeLabel}</p>
            </div>
          );
        },
      },
      {
        header: 'Status & Tagihan',
        accessorKey: 'status',
        cell: ({ row }) => {
          const b = row.original;
          const meta = GROOMING_STATUS_META[b.status] ?? {
            label: formatEnumLabel(b.status),
            tone: 'neutral' as const,
          };
          const subStage = resolveGroomingSubStage(b);
          const photoCount = b.status_photos?.length ?? 0;
          const depositPaid = Number(b.deposit_paid_amount ?? 0);
          const invMeta = b.invoice_id ? getGroomingInvoiceBadgeMeta(b.invoice_status) : null;

          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={meta.tone}>{meta.label}</Badge>
              {subStage && (
                <Badge tone="ochre">
                  {GROOMING_PHASE_LABELS[subStage] ?? formatEnumLabel(subStage)}
                </Badge>
              )}
              {depositPaid > 0 && (
                <Badge tone="ok" className="font-mono text-[11px]">
                  DP Lunas {formatMoney(b.deposit_paid_amount ?? '0')}
                </Badge>
              )}
              {b.invoice_id && invMeta && (
                canViewInvoiceDrawer ? (
                  <button
                    type="button"
                    onClick={() => setBillingTarget(b)}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors',
                      invMeta.className,
                    )}
                    title="Lihat ringkasan faktur & cetak A4"
                  >
                    <Receipt className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>
                      Faktur #{b.invoice_number ?? 'INV'} ({invMeta.label})
                    </span>
                  </button>
                ) : (
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium',
                      invMeta.className,
                    )}
                  >
                    <Receipt className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>
                      Faktur #{b.invoice_number ?? 'INV'} ({invMeta.label})
                    </span>
                  </span>
                )
              )}
              {photoCount > 0 && (
                <button
                  type="button"
                  onClick={() => setPhotosBooking(b)}
                  className="inline-flex items-center gap-1 rounded-full border border-forest-200 bg-forest-50 px-2 py-0.5 text-[11px] font-medium text-forest-800 transition-colors hover:bg-forest-100"
                  title="Lihat foto progres grooming"
                >
                  <Camera className="h-3 w-3" aria-hidden="true" />
                  <span>{photoCount} foto</span>
                </button>
              )}
            </div>
          );
        },
      },
      {
        header: 'Aksi',
        id: 'actions',
        cell: ({ row }) => {
          const b = row.original;
          const nextAction = canManage ? getDefaultGroomingNextAction(b) : null;
          const canEdit = canManage && !GROOMING_TERMINAL_STATUSES.has(b.status);
          const canDelete = canManage && b.status !== 'COMPLETED';
          const deleteBlockReason = getGroomingDeleteBlockReason(b);
          const canBill =
            canIssueInvoice && b.status !== 'CANCELLED' && b.status !== 'NO_SHOW';
          const showViewInvoice = Boolean(b.invoice_id && canViewInvoiceDrawer);

          if (!nextAction && !canEdit && !canDelete && !canBill && !showViewInvoice) {
            return <span className="text-xs text-ink-mute">—</span>;
          }

          return (
            <div className="flex flex-wrap items-center gap-1.5">
              {nextAction && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setTransitionState({ booking: b, target: nextAction })}
                >
                  {nextAction.label}
                </Button>
              )}
              {canBill && !b.invoice_id && (
                <Button
                  type="button"
                  size="sm"
                  variant={b.status === 'COMPLETED' ? 'primary' : 'secondary'}
                  iconLeft={<Receipt className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => setBillingTarget(b)}
                >
                  Tagih / Bayar
                </Button>
              )}
              {showViewInvoice && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  iconLeft={<Receipt className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => setBillingTarget(b)}
                >
                  Faktur
                </Button>
              )}
              {canEdit && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => setEditingBooking(b)}
                >
                  Ubah
                </Button>
              )}
              {canDelete && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={Boolean(deleteBlockReason)}
                  title={deleteBlockReason ?? undefined}
                  className="text-danger-700 hover:bg-danger-50 hover:text-danger-800"
                  iconLeft={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => setDeletingBooking(b)}
                >
                  Hapus
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [canManage, canIssueInvoice, canViewInvoiceDrawer],
  );

  const items = bookingsQuery.data?.data ?? [];
  const meta = pagination.resolveMeta(bookingsQuery.data?.meta, items.length);

  return (
    <Panel
      flush
      title={`Antrean Grooming Cabang (${meta.totalItems})`}
      description="Kelola jadwal, paket grooming, progres tahapan, dokumentasi foto, serta catatan kondisi hewan."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-44"
            aria-label="Filter status grooming"
          >
            <option value="">Semua status</option>
            {Object.entries(GROOMING_STATUS_META).map(([key, cfg]) => (
              <option key={key} value={key}>
                {cfg.label}
              </option>
            ))}
          </Select>
          {canManage && (
            <Button
              type="button"
              size="sm"
              iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => setCreateOpen(true)}
            >
              Booking Grooming
            </Button>
          )}
        </div>
      }
    >
      <DataTable
        columns={columns}
        data={items}
        isLoading={bookingsQuery.isLoading && items.length === 0}
        disablePagination
        emptyIcon={<Scissors className="h-5 w-5" aria-hidden="true" />}
        emptyTitle="Belum ada jadwal grooming"
        emptyDescription="Jadwal grooming yang didaftarkan pada cabang ini akan tampil di sini."
      />
      {items.length > 0 && (
        <TablePagination
          {...meta}
          pageSizeOptions={[10, 25, 50]}
          onPageChange={pagination.setPage}
          onPageSizeChange={pagination.setPageSize}
        />
      )}

      <Drawer
        open={createOpen}
        onClose={() => {
          if (!createSubmitting) setCreateOpen(false);
        }}
        size="lg"
        title="Booking Grooming Baru"
        description="Catat jadwal layanan grooming, stasiun, groomer, serta kondisi awal hewan."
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
            <Button
              type="submit"
              form="grooming-create-form"
              loading={createSubmitting}
              disabled={!branchId}
            >
              Simpan jadwal
            </Button>
          </>
        }
      >
        <GroomingCreateForm
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          embedded
          formId="grooming-create-form"
          hideFooter
          onSubmittingChange={setCreateSubmitting}
          onSuccess={() => setCreateOpen(false)}
          onCancel={() => setCreateOpen(false)}
        />
      </Drawer>

      <Drawer
        open={Boolean(editingBooking)}
        onClose={() => {
          if (!editSubmitting) setEditingBooking(null);
        }}
        size="lg"
        title={
          editingBooking
            ? `Ubah Jadwal Grooming — ${editingBooking.pet_name ?? 'Anabul'}`
            : 'Ubah Jadwal Grooming'
        }
        description="Perbarui paket grooming, stasiun, groomer, jadwal, atau catatan kondisi."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={editSubmitting}
              onClick={() => setEditingBooking(null)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="grooming-edit-form"
              loading={editSubmitting}
              disabled={!branchId}
            >
              Simpan perubahan
            </Button>
          </>
        }
      >
        {editingBooking && (
          <GroomingCreateForm
            orgId={orgId}
            orgSlug={orgSlug}
            branchId={branchId}
            initialData={editingBooking}
            embedded
            formId="grooming-edit-form"
            hideFooter
            onSubmittingChange={setEditSubmitting}
            onSuccess={() => setEditingBooking(null)}
            onCancel={() => setEditingBooking(null)}
          />
        )}
      </Drawer>

      <GroomingStatusTransitionDrawer
        booking={transitionState?.booking ?? null}
        initialTarget={transitionState?.target ?? null}
        orgId={orgId}
        branchId={branchId}
        canIssueInvoice={canIssueInvoice}
        onClose={() => setTransitionState(null)}
        onSaved={async (options) => {
          await qc.invalidateQueries({ queryKey: ['grooming-bookings', orgId, branchId] });
          if (options?.openBilling && options.booking) {
            setBillingTarget(options.booking);
          }
        }}
      />

      <QuickBillDrawer
        open={Boolean(billingTarget)}
        orgId={orgId}
        branchId={branchId}
        sourceType="GROOMING"
        sourceId={billingTarget?.id}
        title={
          billingTarget
            ? `Penagihan Grooming — ${billingTarget.pet_name ?? 'Anabul'}`
            : 'Penagihan Grooming'
        }
        canIssueInvoice={canIssueInvoice}
        canRecordPayment={canRecordPayment}
        onClose={() => setBillingTarget(null)}
        onSuccess={async () => {
          await qc.invalidateQueries({ queryKey: ['grooming-bookings', orgId, branchId] });
        }}
      />

      <GroomingPhotosDrawer
        booking={photosBooking}
        orgId={orgId}
        onClose={() => setPhotosBooking(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingBooking)}
        tone="danger"
        title="Hapus jadwal grooming ini?"
        description={
          <>
            Jadwal grooming untuk <strong>{deletingBooking?.pet_name ?? 'anabul'}</strong> (
            {deletingBooking?.service_name ?? 'layanan'}) akan dihapus permanen beserta catatan
            progresnya. Tindakan ini tidak dapat dibatalkan.
          </>
        }
        confirmLabel="Ya, hapus jadwal"
        loading={deleteMutation.isPending}
        onCancel={() => {
          if (!deleteMutation.isPending) setDeletingBooking(null);
        }}
        onConfirm={() => {
          if (deletingBooking) {
            deleteMutation.mutate(deletingBooking.id);
          }
        }}
      />
    </Panel>
  );
}
