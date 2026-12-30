'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Building2, CreditCard, Eye, Plus, Printer, Receipt, Search, UserRound } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Field, Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { TapInfoPopover } from '@/components/ui/tap-info-popover';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime, formatEnumLabel, formatMoney } from '@/lib/format';
import { printInvoiceDocument } from '@/lib/print-document';
import { toast } from '@/stores/toast.store';
import { INVOICE_STATUS_FILTER_OPTIONS, INVOICE_STATUS_LABELS } from './finance.constants';
import type { InvoiceListItem, InvoicesPanelProps } from './finance.types';
import { InvoicePaymentDrawer } from './invoice-payment-drawer';
import { QuickBillDrawer } from './quick-bill-drawer';

function hasUnpaidBalance(invoice: InvoiceListItem): boolean {
  if (invoice.status !== 'ISSUED' && invoice.status !== 'PARTIALLY_PAID') {
    return false;
  }
  const collectibleTotal = Math.max(
    0,
    Number(invoice.grand_total) - Number(invoice.amount_credited ?? 0),
  );
  return collectibleTotal - Number(invoice.amount_paid) > 0.0001;
}

export function InvoicesPanel({
  orgId,
  branchId,
  canManage,
  canVoid,
  canRecordPayment = false,
}: InvoicesPanelProps) {
  const isMobile = useIsMobile();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [detailInvoice, setDetailInvoice] = useState<InvoiceListItem | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<InvoiceListItem | null>(null);
  const [voidTarget, setVoidTarget] = useState<InvoiceListItem | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidReasonError, setVoidReasonError] = useState<string | null>(null);
  const [manualBillOpen, setManualBillOpen] = useState(false);
  const debouncedSearch = useDebouncedValue(search, 350);
  const filterKey = `${debouncedSearch.trim()}|${statusFilter}`;
  const pagination = useServerPagination(10, filterKey);

  const query = useQuery({
    queryKey: [
      'finance',
      orgId,
      branchId,
      'invoices',
      debouncedSearch.trim(),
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
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      if (statusFilter) qs.set('status', statusFilter);
      const res = await apiRequest<{ items: InvoiceListItem[] }>(`/invoices?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
      return { items: res.data.items, pagination: res.meta };
    },
  });

  const issueMutation = useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) =>
      apiRequest(`/invoices/${id}/issue`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        idempotencyKey: `issue-inv-${id}-v${version}`,
        body: { version },
      }),
    onSuccess: () => {
      toast.success('Faktur diterbitkan dengan nomor resmi.');
      void queryClient.invalidateQueries({ queryKey: ['finance', orgId, branchId, 'invoices'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menerbitkan faktur.')),
  });

  const voidMutation = useMutation({
    mutationFn: ({
      id,
      version,
      reason,
    }: {
      id: string;
      version: number;
      reason: string;
    }) =>
      apiRequest(`/invoices/${id}/void`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        idempotencyKey: `void-inv-${id}-v${version}`,
        body: { version, void_reason: reason },
      }),
    onSuccess: () => {
      toast.success('Faktur dibatalkan (VOID) dan klaim penagihan dilepaskan.');
      setVoidTarget(null);
      setVoidReason('');
      setVoidReasonError(null);
      void queryClient.invalidateQueries({ queryKey: ['finance', orgId, branchId, 'invoices'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal membatalkan faktur.')),
  });

  const columns = useMemo<ColumnDef<InvoiceListItem>[]>(
    () => [
      {
        accessorKey: 'invoice_number',
        header: 'Nomor faktur & Cabang',
        cell: ({ row }) => (
          <div className="space-y-1">
            <TapInfoPopover
              label="Nomor Faktur"
              text={row.original.invoice_number}
              mono
              className="text-xs font-semibold"
            />
            {row.original.branch_name && (
              <div className="flex flex-wrap items-center gap-1">
                <Badge tone="neutral" className="gap-1 text-[11px]">
                  <Building2 className="h-3 w-3" aria-hidden="true" />
                  {row.original.branch_name}
                </Badge>
              </div>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'customer_name',
        header: 'Pelanggan & Kasir',
        cell: ({ row }) => (
          <div className="space-y-1 text-xs">
            <p className="font-medium text-ink">
              {row.original.customer_name ?? 'Pelanggan Walk-In'}
            </p>
            {row.original.cashier_name && (
              <span className="inline-flex items-center gap-1 rounded-md bg-paper-deep/70 px-1.5 py-0.5 text-[11px] text-ink-soft">
                <UserRound className="h-3 w-3 text-forest-700" aria-hidden="true" />
                {row.original.cashier_name}
              </span>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'grand_total',
        header: 'Total tagihan',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold">
            {formatMoney(row.original.grand_total, row.original.currency_code)}
          </span>
        ),
      },
      {
        accessorKey: 'amount_paid',
        header: 'Dibayar',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-forest-700">
            {formatMoney(row.original.amount_paid, row.original.currency_code)}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <Badge
            tone={
              row.original.status === 'PAID'
                ? 'forest'
                : row.original.status === 'VOIDED'
                  ? 'clay'
                  : 'ochre'
            }
          >
            {INVOICE_STATUS_LABELS[row.original.status] ?? row.original.status}
          </Badge>
        ),
      },
      {
        accessorKey: 'created_at',
        header: 'Dibuat',
        cell: ({ row }) => (
          <span className="text-xs text-ink-mute">{formatDateTime(row.original.created_at)}</span>
        ),
      },
      {
        id: 'actions',
        header: 'Aksi',
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1.5">
            <Button
              size="sm"
              variant="ghost"
              iconLeft={<Eye className="h-3.5 w-3.5" />}
              onClick={() => setDetailInvoice(row.original)}
            >
              Detail
            </Button>
            <Button
              size="sm"
              variant="secondary"
              iconLeft={<Printer className="h-3.5 w-3.5" />}
              onClick={() => printInvoiceDocument(row.original)}
            >
              Cetak A4
            </Button>
            {canRecordPayment && hasUnpaidBalance(row.original) && (
              <Button
                size="sm"
                variant="primary"
                className="bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800"
                iconLeft={<CreditCard className="h-3.5 w-3.5" />}
                onClick={() => setPaymentTarget(row.original)}
              >
                Bayar / Lunasi
              </Button>
            )}
            {canManage && row.original.status === 'DRAFT' && (
              <Button
                size="sm"
                onClick={() =>
                  issueMutation.mutate({ id: row.original.id, version: row.original.version })
                }
                loading={issueMutation.isPending}
              >
                Terbitkan
              </Button>
            )}
            {canVoid &&
              (row.original.status === 'DRAFT' || row.original.status === 'ISSUED') &&
              Number(row.original.amount_paid) === 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-danger-600 hover:bg-danger-50"
                  onClick={() => {
                    setVoidReason('');
                    setVoidReasonError(null);
                    setVoidTarget(row.original);
                  }}
                >
                  Void
                </Button>
              )}
          </div>
        ),
      },
    ],
    [canManage, canRecordPayment, canVoid, issueMutation],
  );

  const rawItems = query.data?.items ?? [];
  const items = useMobileAccumulatedRows(rawItems, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: query.isPlaceholderData,
    getKey: (inv) => inv.id,
  });
  const meta = pagination.resolveMeta(query.data?.pagination, rawItems.length);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm flex-1 sm:min-w-[220px]">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor faktur atau nama pelanggan…"
            className="pl-9"
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          options={INVOICE_STATUS_FILTER_OPTIONS}
          className="w-full sm:w-52"
          aria-label="Filter status faktur"
        />
        {canManage && (
          <Button
            type="button"
            variant="primary"
            disabled={!branchId}
            iconLeft={<Plus className="h-4 w-4" />}
            onClick={() => setManualBillOpen(true)}
            className="sm:ml-auto"
          >
            Buat Faktur Manual
          </Button>
        )}
      </div>

      <Panel flush>
        <DataTable
          columns={columns}
          data={items}
          isLoading={query.isLoading && items.length === 0}
          disablePagination
          emptyIcon={<Receipt className="h-5 w-5" aria-hidden="true" />}
          emptyTitle="Belum ada faktur pada cabang ini"
          emptyDescription="Faktur otomatis tercipta dari transaksi kasir atau penagihan layanan klinis."
        />
        {items.length > 0 && (
          <TablePagination
            currentPage={meta.currentPage}
            totalPages={meta.totalPages}
            totalItems={meta.totalItems}
            pageSize={meta.pageSize}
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

      {/* Drawer Detail Faktur & Rincian Item */}
      <Drawer
        open={Boolean(detailInvoice)}
        onClose={() => setDetailInvoice(null)}
        size="md"
        title={detailInvoice ? `Detail Faktur ${detailInvoice.invoice_number}` : 'Detail Faktur'}
        description="Tinjau cabang penerbit, petugas kasir, rincian item, dan ringkasan pembayaran sebelum mencetak A4."
        footer={
          detailInvoice ? (
            <>
              <Button type="button" variant="secondary" onClick={() => setDetailInvoice(null)}>
                Tutup
              </Button>
              <Button
                type="button"
                variant={
                  canRecordPayment && hasUnpaidBalance(detailInvoice) ? 'secondary' : 'primary'
                }
                iconLeft={<Printer className="h-4 w-4" />}
                onClick={() => printInvoiceDocument(detailInvoice)}
              >
                Cetak Faktur A4
              </Button>
              {canRecordPayment && hasUnpaidBalance(detailInvoice) && (
                <Button
                  type="button"
                  variant="primary"
                  className="bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800"
                  iconLeft={<CreditCard className="h-4 w-4" />}
                  onClick={() => {
                    const target = detailInvoice;
                    setDetailInvoice(null);
                    setPaymentTarget(target);
                  }}
                >
                  Bayar / Lunasi
                </Button>
              )}
            </>
          ) : undefined
        }
      >
        {detailInvoice && (
          <div className="space-y-4 text-sm">
            <div className="space-y-2 rounded-xl border border-line bg-paper/45 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-ink">
                    {detailInvoice.org_name ?? 'Bisnis'}
                  </p>
                  {detailInvoice.branch_name && (
                    <p className="text-forest-800">
                      {detailInvoice.branch_name}
                      {detailInvoice.branch_code ? ` (${detailInvoice.branch_code})` : ''}
                    </p>
                  )}
                </div>
                <Badge
                  tone={
                    detailInvoice.status === 'PAID'
                      ? 'forest'
                      : detailInvoice.status === 'VOIDED'
                        ? 'clay'
                        : 'ochre'
                  }
                >
                  {INVOICE_STATUS_LABELS[detailInvoice.status] ?? detailInvoice.status}
                </Badge>
              </div>
              {detailInvoice.branch_address && (
                <p className="text-ink-mute">{detailInvoice.branch_address}</p>
              )}
              <div className="grid grid-cols-2 gap-2 border-t border-line pt-2.5">
                <div>
                  <p className="text-[11px] text-ink-mute">Pelanggan</p>
                  <p className="font-medium text-ink">
                    {detailInvoice.customer_name ?? 'Pelanggan Walk-In'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-ink-mute">Kasir / Petugas</p>
                  <p className="font-medium text-ink">
                    {detailInvoice.cashier_name ?? 'Kasir / Administrasi'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-ink-mute">Tanggal</p>
                  <p className="font-medium text-ink">{formatDateTime(detailInvoice.created_at)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-ink-mute">Metode Bayar</p>
                  <p className="font-medium text-ink">
                    {detailInvoice.payment_method
                      ? formatEnumLabel(detailInvoice.payment_method)
                      : '—'}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                Rincian Item ({detailInvoice.lines?.length ?? 0})
              </p>
              <div className="overflow-hidden rounded-xl border border-line bg-white">
                {!detailInvoice.lines || detailInvoice.lines.length === 0 ? (
                  <p className="p-4 text-center text-xs text-ink-mute">
                    Tidak ada rincian baris item.
                  </p>
                ) : (
                  <ul className="divide-y divide-line text-xs">
                    {detailInvoice.lines.map((line) => (
                      <li key={line.id} className="flex items-start justify-between gap-3 p-3">
                        <div className="min-w-0">
                          <p className="font-medium text-ink">{line.description}</p>
                          <p className="font-mono text-[11px] text-ink-mute">
                            {Number(line.quantity)} ×{' '}
                            {formatMoney(line.unit_price, detailInvoice.currency_code)}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono font-semibold text-ink">
                          {formatMoney(line.line_total, detailInvoice.currency_code)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="space-y-1.5 rounded-xl border border-line bg-paper/45 p-4 text-xs">
              <div className="flex justify-between text-ink-soft">
                <span>Subtotal</span>
                <span className="font-mono">
                  {formatMoney(
                    detailInvoice.subtotal ?? detailInvoice.grand_total,
                    detailInvoice.currency_code,
                  )}
                </span>
              </div>
              {Number(detailInvoice.discount_total ?? 0) > 0 && (
                <div className="flex justify-between text-forest-700">
                  <span>
                    Diskon{detailInvoice.voucher_code ? ` (${detailInvoice.voucher_code})` : ''}
                  </span>
                  <span className="font-mono">
                    -{formatMoney(detailInvoice.discount_total!, detailInvoice.currency_code)}
                  </span>
                </div>
              )}
              {Number(detailInvoice.tax_total ?? 0) > 0 && (
                <div className="flex justify-between text-ink-soft">
                  <span>PPN / Pajak</span>
                  <span className="font-mono">
                    {formatMoney(detailInvoice.tax_total!, detailInvoice.currency_code)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-line pt-2 text-sm font-bold text-ink">
                <span>Total Tagihan</span>
                <span className="font-mono text-forest-800">
                  {formatMoney(detailInvoice.grand_total, detailInvoice.currency_code)}
                </span>
              </div>
              {Number(detailInvoice.amount_credited ?? 0) > 0 && (
                <div className="flex justify-between text-ink-soft">
                  <span>Nota Kredit</span>
                  <span className="font-mono text-forest-700">
                    -{formatMoney(detailInvoice.amount_credited, detailInvoice.currency_code)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-ink-soft">
                <span>Sudah Dibayar</span>
                <span className="font-mono">
                  {formatMoney(detailInvoice.amount_paid, detailInvoice.currency_code)}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-ink">
                <span>Sisa Tagihan</span>
                <span className="font-mono">
                  {formatMoney(
                    String(
                      Math.max(
                        0,
                        Math.max(
                          0,
                          Number(detailInvoice.grand_total) -
                            Number(detailInvoice.amount_credited ?? 0),
                        ) - Number(detailInvoice.amount_paid),
                      ),
                    ),
                    detailInvoice.currency_code,
                  )}
                </span>
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Drawer Catat Pembayaran / Lunasi Faktur */}
      <InvoicePaymentDrawer
        invoice={paymentTarget}
        orgId={orgId}
        branchId={branchId}
        onClose={() => setPaymentTarget(null)}
        onPaid={async () => {
          setDetailInvoice(null);
          await queryClient.invalidateQueries({
            queryKey: ['finance', orgId, branchId, 'cash-sessions'],
          });
        }}
      />

      {/* Drawer Buat Faktur Manual */}
      <QuickBillDrawer
        open={manualBillOpen}
        orgId={orgId}
        branchId={branchId}
        canRecordPayment={canRecordPayment}
        onClose={() => setManualBillOpen(false)}
      />

      {/* Dialog Konfirmasi Void Faktur */}
      <ConfirmDialog
        open={Boolean(voidTarget)}
        title="Batalkan (Void) Faktur?"
        description={
          voidTarget ? (
            <div className="space-y-3">
              <p>
                Faktur <strong className="font-mono">{voidTarget.invoice_number}</strong> akan
                dibatalkan secara permanen dan klaim penagihan item sumber akan dilepaskan.
              </p>
              <Field
                label="Alasan pembatalan (Void)"
                htmlFor="invoice-void-reason"
                required
                error={voidReasonError ?? undefined}
              >
                <Input
                  id="invoice-void-reason"
                  placeholder="Contoh: Salah input item layanan / duplikat penagihan"
                  invalid={Boolean(voidReasonError)}
                  value={voidReason}
                  onChange={(e) => {
                    setVoidReason(e.target.value);
                    if (voidReasonError) setVoidReasonError(null);
                  }}
                />
              </Field>
            </div>
          ) : null
        }
        confirmLabel="Ya, Void Faktur"
        tone="danger"
        loading={voidMutation.isPending}
        onCancel={() => {
          if (voidMutation.isPending) return;
          setVoidTarget(null);
          setVoidReason('');
          setVoidReasonError(null);
        }}
        onConfirm={() => {
          if (!voidTarget) return;
          const trimmedReason = voidReason.trim();
          if (trimmedReason.length < 3) {
            setVoidReasonError('Alasan pembatalan faktur wajib diisi (minimal 3 karakter).');
            return;
          }
          setVoidReasonError(null);
          voidMutation.mutate({
            id: voidTarget.id,
            version: voidTarget.version,
            reason: trimmedReason,
          });
        }}
      />
    </div>
  );
}
