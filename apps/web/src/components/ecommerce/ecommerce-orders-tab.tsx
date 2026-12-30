'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  CheckCircle2,
  Copy,
  Package,
  PackageCheck,
  ReceiptText,
  Search,
  ShoppingBag,
  Store,
  Truck,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import {
  formatCourierProviderLabel,
  STOREFRONT_ORDER_STATUS_LABELS,
} from '@/components/public/public.constants';
import type {
  StorefrontOrder,
  StorefrontOrderStatus,
  StorefrontSettlementPaymentMethod,
} from '@/components/public/public.types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { TapInfoPopover } from '@/components/ui/tap-info-popover';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatDateTime, formatMoney } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { EcommerceOrderPaymentProofPanel } from './ecommerce-order-payment-proof-panel';
import { EcommercePickupSettlementDrawer } from './ecommerce-pickup-settlement-drawer';
import type { EcommerceOrdersTabProps } from './ecommerce.types';

const STATUS_FILTER_TABS = [
  { id: '', label: 'Semua' },
  { id: 'PENDING_PAYMENT', label: 'Masuk / Menunggu Bayar' },
  { id: 'PAID,PACKING', label: 'Perlu Diproses' },
  { id: 'READY_FOR_PICKUP,SHIPPED', label: 'Siap / Dikirim' },
  { id: 'COMPLETED', label: 'Selesai' },
  { id: 'CANCELLED', label: 'Dibatalkan' },
] as const;

const PAYMENT_METHOD_BADGE: Record<string, string> = {
  QRIS_DYNAMIC: 'QRIS Dinamis',
  QRIS_STATIC: 'QRIS Statis',
  PAY_ON_DELIVERY: 'Bayar di Lokasi',
};

function getQrisOrderStepIndex(status: StorefrontOrderStatus): number {
  switch (status) {
    case 'PENDING_PAYMENT':
      return 0;
    case 'PAID':
      return 1;
    case 'PACKING':
      return 2;
    case 'READY_FOR_PICKUP':
    case 'SHIPPED':
      return 3;
    case 'COMPLETED':
      return 4;
    default:
      return -1;
  }
}

function getPodOrderStepIndex(status: StorefrontOrderStatus): number {
  switch (status) {
    case 'PENDING_PAYMENT':
      return 1;
    case 'PACKING':
      return 2;
    case 'READY_FOR_PICKUP':
      return 3;
    case 'COMPLETED':
      return 4;
    default:
      return 0;
  }
}

function OrderProgressStepper({ order }: { order: StorefrontOrder }) {
  if (order.status === 'CANCELLED') {
    return (
      <div className="mt-3 flex items-center gap-2 rounded-lg border border-danger-100 bg-danger-50/70 px-3 py-2 text-xs font-medium text-danger-600">
        <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Pesanan dibatalkan · stok produk &amp; kuota promo telah dikembalikan otomatis.</span>
      </div>
    );
  }

  const isPickup = order.delivery_method === 'PICKUP';
  const isPayOnDelivery = order.payment_instruction?.payment_method === 'PAY_ON_DELIVERY';

  const steps = isPayOnDelivery
    ? [
        { idx: 1, label: '1. Pesanan Masuk' },
        { idx: 2, label: '2. Dikemas' },
        { idx: 3, label: '3. Siap Diambil' },
        { idx: 4, label: '4. Bayar & Selesai' },
      ]
    : [
        { idx: 1, label: 'Dibayar' },
        { idx: 2, label: 'Dikemas' },
        { idx: 3, label: isPickup ? 'Siap Diambil' : 'Dikirim' },
        { idx: 4, label: 'Selesai' },
      ];
  const currentIdx = isPayOnDelivery
    ? getPodOrderStepIndex(order.status)
    : getQrisOrderStepIndex(order.status);

  return (
    <div className="mt-3 grid grid-cols-4 gap-1.5" aria-label="Progres pesanan">
      {steps.map((step) => {
        const completed = currentIdx >= step.idx;
        const isCurrent = currentIdx === step.idx && order.status !== 'COMPLETED';
        return (
          <div key={step.idx} className="space-y-1">
            <div
              className={cn(
                'h-1.5 rounded-full transition-colors',
                completed ? 'bg-forest-600' : 'bg-line',
              )}
            />
            <p
              className={cn(
                'truncate text-[11px]',
                isCurrent
                  ? 'font-semibold text-forest-800'
                  : completed
                    ? 'font-medium text-ink-soft'
                    : 'text-ink-mute',
              )}
            >
              {step.label}
            </p>
          </div>
        );
      })}
    </div>
  );
}

export function EcommerceOrdersTab({ orgId, branchId, canManage }: EcommerceOrdersTabProps) {
  const isMobile = useIsMobile();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const filterKey = `${statusFilter}|${debouncedSearch.trim()}`;
  const pagination = useServerPagination(10, filterKey);
  const [trackingNo, setTrackingNo] = useState<Record<string, string>>({});
  const [showManualResi, setShowManualResi] = useState<Record<string, boolean>>({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [pendingCancelOrder, setPendingCancelOrder] = useState<StorefrontOrder | null>(null);
  const [pendingVerifyPaidOrder, setPendingVerifyPaidOrder] = useState<StorefrontOrder | null>(
    null,
  );
  const [settlementOrder, setSettlementOrder] = useState<StorefrontOrder | null>(null);
  const [copiedResiId, setCopiedResiId] = useState<string | null>(null);

  const ordersQuery = useQuery({
    queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-orders', {
      q: debouncedSearch.trim(),
      status: statusFilter,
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
      return apiRequest<StorefrontOrder[]>(`/ecommerce/orders?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const advanceMutation = useMutation({
    mutationFn: ({
      orderId,
      status,
      trackingNumber,
      settlementPaymentMethod,
      settlementNote,
    }: {
      orderId: string;
      status: StorefrontOrderStatus;
      trackingNumber?: string;
      settlementPaymentMethod?: StorefrontSettlementPaymentMethod;
      settlementNote?: string;
    }) => {
      setBusyOrderId(orderId);
      return apiRequest<StorefrontOrder>(`/ecommerce/orders/${orderId}/advance-status`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          status,
          tracking_number: trackingNumber?.trim() || undefined,
          settlement_payment_method: settlementPaymentMethod,
          settlement_note: settlementNote?.trim() || undefined,
          description:
            settlementPaymentMethod !== undefined
              ? undefined
              : `Status diperbarui ke ${STOREFRONT_ORDER_STATUS_LABELS[status]}.`,
        },
      });
    },
    onSuccess: (res, vars) => {
      setBusyOrderId(null);
      setPendingCancelOrder(null);
      setPendingVerifyPaidOrder(null);
      setSettlementOrder(null);
      const invPart = res.data.invoice_number ? ` · Faktur ${res.data.invoice_number}` : '';
      toast.success(
        `Status pesanan diperbarui menjadi "${STOREFRONT_ORDER_STATUS_LABELS[vars.status]}"${invPart}.`,
      );
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-orders'),
      });
    },
    onError: (err) => {
      setBusyOrderId(null);
      setPendingCancelOrder(null);
      setPendingVerifyPaidOrder(null);
      toast.error(describeApiError(err, 'Gagal memperbarui status pesanan.'));
    },
  });

  const dispatchMutation = useMutation({
    mutationFn: (orderId: string) => {
      setBusyOrderId(orderId);
      return apiRequest<StorefrontOrder>(`/ecommerce/orders/${orderId}/dispatch-courier`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { tracking_number: trackingNo[orderId]?.trim() || undefined },
      });
    },
    onSuccess: (res) => {
      setBusyOrderId(null);
      toast.success(
        `Kurir dipesan & pesanan dikirim! No. Resi: ${res.data.tracking_number ?? '-'}`,
      );
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-orders'),
      });
    },
    onError: (err) => {
      setBusyOrderId(null);
      toast.error(describeApiError(err, 'Gagal memesan pickup kurir.'));
    },
  });

  function copyTrackingNumber(orderId: string, tracking: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(tracking);
      setCopiedResiId(orderId);
      toast.success(`No. resi ${tracking} disalin.`);
      window.setTimeout(() => setCopiedResiId(null), 2000);
    }
  }

  const rawOrders = ordersQuery.data?.data ?? [];
  const orders = useMobileAccumulatedRows(rawOrders, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: ordersQuery.isPlaceholderData,
    getKey: (o) => o.id,
  });
  const meta = pagination.resolveMeta(ordersQuery.data?.meta, rawOrders.length);

  if (ordersQuery.isLoading && orders.length === 0) return <Skeleton className="h-56 w-full" />;
  if (ordersQuery.isError) {
    return <ErrorState error={ordersQuery.error} onRetry={() => void ordersQuery.refetch()} />;
  }

  return (
    <>
      <Panel
        title={`Pesanan Toko Online & Kurir (${meta.totalItems})`}
        description="Ikuti langkah proses pesanan secara bertahap: verifikasi pembayaran (atau langsung kemas untuk Bayar di Lokasi), serahkan ke pelanggan/kurir, hingga faktur otomatis diterbitkan."
        actions={
          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari no. pesanan, nama, resi…"
              className="pl-9"
            />
          </div>
        }
      >
        {/* Tab Filter Status */}
        <div className="no-scrollbar mb-4 flex items-center gap-1.5 overflow-x-auto pb-1">
          {STATUS_FILTER_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id || 'all'}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={cn(
                  'shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'border-forest-700 bg-forest-700 text-white'
                    : 'border-line bg-white text-ink-soft hover:bg-paper-deep hover:text-ink',
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {orders.length === 0 ? (
          <EmptyState
            icon={<Store className="h-5 w-5" aria-hidden="true" />}
            title={
              debouncedSearch.trim() || statusFilter
                ? 'Tidak ada pesanan pada filter ini'
                : 'Belum ada pesanan toko online'
            }
            description={
              debouncedSearch.trim() || statusFilter
                ? 'Coba pilih tab status lain atau ubah kata kunci pencarian.'
                : 'Pesanan pelanggan dari etalase publik cabang Anda akan muncul di sini secara otomatis.'
            }
            compact={Boolean(debouncedSearch.trim() || statusFilter)}
          />
        ) : (
          <div className="space-y-4">
            <div className="space-y-4">
              {orders.map((order) => {
                const isPickup = order.delivery_method === 'PICKUP';
                const isTerminal = order.status === 'COMPLETED' || order.status === 'CANCELLED';
                const isThisBusy =
                  busyOrderId === order.id &&
                  (advanceMutation.isPending || dispatchMutation.isPending);
                const payMethodKey = order.payment_instruction?.payment_method ?? '';
                const payMethodLabel = PAYMENT_METHOD_BADGE[payMethodKey] ?? null;
                const isPayOnDelivery = payMethodKey === 'PAY_ON_DELIVERY';
                const hasProof = Boolean(order.payment_instruction?.payment_proof_url);
                const manualResiOpen = Boolean(showManualResi[order.id]);
                const statusBadgeLabel =
                  isPayOnDelivery && order.status === 'PENDING_PAYMENT'
                    ? 'Pesanan Masuk (Bayar di Lokasi)'
                    : STOREFRONT_ORDER_STATUS_LABELS[order.status];

                return (
                  <div
                    key={order.id}
                    className="rounded-xl border border-line bg-white p-4 shadow-2xs transition-colors"
                  >
                    {/* Header Kartu */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-ink">
                            {order.order_number}
                          </span>
                          <Badge
                            tone={
                              order.status === 'COMPLETED'
                                ? 'ok'
                                : order.status === 'CANCELLED'
                                  ? 'danger'
                                  : order.status === 'PENDING_PAYMENT'
                                    ? 'warn'
                                    : 'forest'
                            }
                          >
                            {statusBadgeLabel}
                          </Badge>
                          <Badge tone="neutral">
                            {formatCourierProviderLabel(order.courier_provider)}
                          </Badge>
                          {payMethodLabel && <Badge tone="neutral">{payMethodLabel}</Badge>}
                          {order.invoice_number && (
                            <Badge tone="ok">
                              <ReceiptText className="mr-1 h-3 w-3" aria-hidden="true" />
                              Faktur #{order.invoice_number}
                            </Badge>
                          )}
                        </div>

                        <p className="mt-1.5 text-sm font-medium text-ink">
                          {order.customer_name}{' '}
                          <span className="font-mono text-xs font-normal text-ink-soft">
                            · {order.customer_phone}
                          </span>
                        </p>

                        {!isPickup && order.shipping_address && (
                          <div className="mt-1 text-xs text-ink-soft">
                            <TapInfoPopover
                              label="Alamat Pengiriman"
                              text={order.shipping_address}
                              clampLines={2}
                            />
                          </div>
                        )}

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-mute">
                          <span>Dibuat {formatDateTime(order.created_at)}</span>
                          {!isPickup && order.tracking_number && (
                            <span className="inline-flex items-center gap-1.5">
                              <span>Resi:</span>
                              <strong className="font-mono text-ink">
                                {order.tracking_number}
                              </strong>
                              <button
                                type="button"
                                onClick={() => copyTrackingNumber(order.id, order.tracking_number!)}
                                className="inline-flex items-center gap-0.5 rounded border border-line bg-paper/60 px-1.5 py-0.5 text-[10px] font-medium text-ink-soft hover:bg-paper-deep hover:text-ink"
                              >
                                {copiedResiId === order.id ? (
                                  <>
                                    <Check className="h-2.5 w-2.5 text-ok-600" aria-hidden="true" />
                                    <span>Disalin</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-2.5 w-2.5" aria-hidden="true" />
                                    <span>Salin</span>
                                  </>
                                )}
                              </button>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right">
                        <p className="font-mono text-base font-bold text-ink">
                          {formatMoney(order.total_amount)}
                        </p>
                        {order.voucher_code && Number(order.discount_amount ?? 0) > 0 && (
                          <p className="font-mono text-[11px] font-semibold text-forest-700">
                            Promo {order.voucher_code} (-{formatMoney(order.discount_amount ?? '0')})
                          </p>
                        )}
                        <p className="text-xs text-ink-mute">
                          {isPickup
                            ? 'Ambil di toko (Gratis)'
                            : `Ongkir ${formatMoney(order.shipping_fee)}`}{' '}
                          · {order.items.length} item
                        </p>
                      </div>
                    </div>

                    {/* Rincian Produk Dipesan */}
                    {order.items.length > 0 && (
                      <div className="mt-3 rounded-lg border border-line/80 bg-paper/45 px-3 py-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <ShoppingBag
                            className="h-3.5 w-3.5 shrink-0 text-forest-700"
                            aria-hidden="true"
                          />
                          {order.items.map((item) => (
                            <span
                              key={item.id}
                              className="inline-flex items-center gap-1 rounded-md border border-line bg-white px-2 py-0.5 text-xs text-ink"
                            >
                              <strong className="font-mono text-forest-800">
                                {Number(item.quantity)}×
                              </strong>
                              <span className="max-w-[220px] truncate">{item.product_name}</span>
                              <span className="font-mono text-[11px] text-ink-mute">
                                ({formatMoney(item.line_total)})
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Progress Stepper 4 Tahap (Otomatis menyesuaikan QRIS vs Bayar di Lokasi) */}
                    <OrderProgressStepper order={order} />

                    {/* Panel Bukti Pembayaran QRIS Statis (Arsip amber jika dibatalkan) */}
                    {hasProof && order.payment_instruction?.payment_proof_url && (
                      <EcommerceOrderPaymentProofPanel
                        orderNumber={order.order_number}
                        proofUrl={order.payment_instruction.payment_proof_url}
                        uploadedAt={order.payment_instruction.payment_proof_uploaded_at}
                        note={order.payment_instruction.payment_proof_note}
                        isCancelled={order.status === 'CANCELLED'}
                        canVerifyPaid={
                          canManage && !isPayOnDelivery && order.status === 'PENDING_PAYMENT'
                        }
                        verifying={isThisBusy}
                        onConfirmPaid={() => setPendingVerifyPaidOrder(order)}
                      />
                    )}

                    {/* Bar Aksi Langkah Berikutnya (Guided 1-Way Actions) */}
                    {canManage && !isTerminal && (
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-line pt-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {/* TAHAP 1: PENDING_PAYMENT */}
                          {order.status === 'PENDING_PAYMENT' &&
                            (isPayOnDelivery ? (
                              <Button
                                size="sm"
                                loading={isThisBusy}
                                iconLeft={<Package className="h-3.5 w-3.5" />}
                                onClick={() =>
                                  advanceMutation.mutate({
                                    orderId: order.id,
                                    status: 'PACKING',
                                  })
                                }
                              >
                                Mulai Kemas
                              </Button>
                            ) : !hasProof ? (
                              <Button
                                size="sm"
                                loading={isThisBusy}
                                iconLeft={<CheckCircle2 className="h-3.5 w-3.5" />}
                                onClick={() => setPendingVerifyPaidOrder(order)}
                              >
                                Konfirmasi Lunas
                              </Button>
                            ) : null)}

                          {/* TAHAP 2: PAID -> PACKING */}
                          {order.status === 'PAID' && (
                            <Button
                              size="sm"
                              loading={isThisBusy}
                              iconLeft={<Package className="h-3.5 w-3.5" />}
                              onClick={() =>
                                advanceMutation.mutate({ orderId: order.id, status: 'PACKING' })
                              }
                            >
                              Mulai Kemas Pesanan
                            </Button>
                          )}

                          {/* TAHAP 3A: PACKING + PICKUP -> READY_FOR_PICKUP (TANPA INPUT RESI) */}
                          {order.status === 'PACKING' && isPickup && (
                            <Button
                              size="sm"
                              loading={isThisBusy}
                              iconLeft={<PackageCheck className="h-3.5 w-3.5" />}
                              onClick={() =>
                                advanceMutation.mutate({
                                  orderId: order.id,
                                  status: 'READY_FOR_PICKUP',
                                })
                              }
                            >
                              Tandai Siap Diambil di Toko
                            </Button>
                          )}

                          {/* TAHAP 3B: PACKING + COURIER -> SHIPPED */}
                          {order.status === 'PACKING' && !isPickup && (
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                size="sm"
                                loading={isThisBusy}
                                iconLeft={<Truck className="h-3.5 w-3.5" />}
                                onClick={() => dispatchMutation.mutate(order.id)}
                              >
                                {order.delivery_method === 'BRANCH_COURIER'
                                  ? 'Kirim via Kurir Cabang'
                                  : 'Pesan Kurir & Kirim'}
                              </Button>
                              <button
                                type="button"
                                onClick={() =>
                                  setShowManualResi((prev) => ({
                                    ...prev,
                                    [order.id]: !prev[order.id],
                                  }))
                                }
                                className="text-xs font-medium text-forest-700 hover:underline"
                              >
                                {manualResiOpen ? 'Tutup input resi' : 'Atau input resi manual'}
                              </button>
                            </div>
                          )}

                          {/* TAHAP 4A: READY_FOR_PICKUP -> COMPLETED */}
                          {order.status === 'READY_FOR_PICKUP' &&
                            (isPayOnDelivery ? (
                              <Button
                                size="sm"
                                loading={isThisBusy}
                                iconLeft={<Wallet className="h-3.5 w-3.5" />}
                                onClick={() => setSettlementOrder(order)}
                              >
                                Terima Pembayaran &amp; Serahkan (Selesai)
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                loading={isThisBusy}
                                iconLeft={<CheckCircle2 className="h-3.5 w-3.5" />}
                                onClick={() =>
                                  advanceMutation.mutate({
                                    orderId: order.id,
                                    status: 'COMPLETED',
                                  })
                                }
                              >
                                Konfirmasi Sudah Diambil (Selesai)
                              </Button>
                            ))}

                          {/* TAHAP 4B: SHIPPED -> COMPLETED */}
                          {order.status === 'SHIPPED' && (
                            <Button
                              size="sm"
                              loading={isThisBusy}
                              iconLeft={<CheckCircle2 className="h-3.5 w-3.5" />}
                              onClick={() =>
                                advanceMutation.mutate({
                                  orderId: order.id,
                                  status: 'COMPLETED',
                                })
                              }
                            >
                              Tandai Pesanan Selesai
                            </Button>
                          )}
                        </div>

                        {/* Aksi Batalkan (tidak tersedia setelah paket dikirim kurir) */}
                        {order.status !== 'SHIPPED' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={isThisBusy}
                            iconLeft={<XCircle className="h-3.5 w-3.5 text-danger-600" />}
                            onClick={() => setPendingCancelOrder(order)}
                          >
                            <span className="text-danger-600">Batalkan</span>
                          </Button>
                        )}
                      </div>
                    )}

                    {/* Input Resi Manual Khusus Pengiriman Kurir (saat Sedang Dikemas) */}
                    {canManage && order.status === 'PACKING' && !isPickup && manualResiOpen && (
                      <div className="mt-3 flex flex-col gap-2 rounded-lg border border-line bg-paper/45 p-3 sm:flex-row">
                        <Input
                          placeholder="Masukkan nomor resi kurir manual…"
                          value={trackingNo[order.id] ?? order.tracking_number ?? ''}
                          onChange={(e) =>
                            setTrackingNo((prev) => ({ ...prev, [order.id]: e.target.value }))
                          }
                        />
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={isThisBusy}
                          disabled={!(trackingNo[order.id] ?? order.tracking_number ?? '').trim()}
                          iconLeft={<Truck className="h-3.5 w-3.5" />}
                          onClick={() =>
                            advanceMutation.mutate({
                              orderId: order.id,
                              status: 'SHIPPED',
                              trackingNumber: trackingNo[order.id] ?? order.tracking_number ?? '',
                            })
                          }
                        >
                          Simpan Resi &amp; Kirim
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                currentPage={meta.currentPage}
                totalPages={meta.totalPages}
                totalItems={meta.totalItems}
                pageSize={meta.pageSize}
                pageSizeOptions={[5, 10, 20]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
                mobileInfinite={{
                  enabled: true,
                  loadedCount: orders.length,
                  isLoadingMore: ordersQuery.isFetching && pagination.page > 1,
                  onLoadMore: () => pagination.setPage(pagination.page + 1),
                }}
              />
            </div>
          </div>
        )}
      </Panel>

      {/* Drawer Pelunasan Khusus Bayar di Lokasi (Ambil Sendiri di Toko) */}
      <EcommercePickupSettlementDrawer
        order={settlementOrder}
        submitting={advanceMutation.isPending}
        onClose={() => setSettlementOrder(null)}
        onConfirmSettlement={({ orderId, settlementPaymentMethod, settlementNote }) =>
          advanceMutation.mutate({
            orderId,
            status: 'COMPLETED',
            settlementPaymentMethod,
            settlementNote,
          })
        }
      />

      {/* Konfirmasi Verifikasi Pembayaran QRIS Lunas */}
      <ConfirmDialog
        open={Boolean(pendingVerifyPaidOrder)}
        tone="primary"
        title="Konfirmasi pembayaran pesanan telah lunas?"
        description={
          pendingVerifyPaidOrder ? (
            <>
              Pastikan mutasi masuk sebesar{' '}
              <strong className="font-mono">
                {formatMoney(pendingVerifyPaidOrder.total_amount)}
              </strong>{' '}
              untuk pesanan{' '}
              <strong className="font-mono">{pendingVerifyPaidOrder.order_number}</strong> sudah
              diterima. Sistem akan otomatis menerbitkan Faktur Keuangan resmi.
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Ya, konfirmasi lunas"
        loading={advanceMutation.isPending}
        onCancel={() => setPendingVerifyPaidOrder(null)}
        onConfirm={() => {
          if (pendingVerifyPaidOrder) {
            advanceMutation.mutate({ orderId: pendingVerifyPaidOrder.id, status: 'PAID' });
          }
        }}
      />

      {/* Konfirmasi Batalkan Pesanan */}
      <ConfirmDialog
        open={Boolean(pendingCancelOrder)}
        tone="danger"
        title="Batalkan pesanan ini?"
        description={
          pendingCancelOrder ? (
            <>
              Pesanan <strong className="font-mono">{pendingCancelOrder.order_number}</strong> atas
              nama <strong>{pendingCancelOrder.customer_name}</strong> akan dibatalkan. Reservasi
              atau stok produk yang sudah dipotong serta kuota promo (bila ada) akan otomatis
              dikembalikan ke gudang cabang.
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Ya, batalkan pesanan"
        loading={advanceMutation.isPending}
        onCancel={() => setPendingCancelOrder(null)}
        onConfirm={() => {
          if (pendingCancelOrder) {
            advanceMutation.mutate({ orderId: pendingCancelOrder.id, status: 'CANCELLED' });
          }
        }}
      />
    </>
  );
}
