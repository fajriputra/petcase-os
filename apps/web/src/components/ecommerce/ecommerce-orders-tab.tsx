'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Store, Truck } from 'lucide-react';
import { useState } from 'react';
import {
  COURIER_LABELS,
  STOREFRONT_ORDER_STATUS_LABELS,
  STOREFRONT_ORDER_STATUS_OPTIONS,
} from '@/components/public/public.constants';
import type { StorefrontOrder, StorefrontOrderStatus } from '@/components/public/public.types';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime, formatMoney } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { EcommerceOrderPaymentProofPanel } from './ecommerce-order-payment-proof-panel';
import type { EcommerceOrdersTabProps } from './ecommerce.types';

export function EcommerceOrdersTab({ orgId, branchId, canManage }: EcommerceOrdersTabProps) {
  const queryClient = useQueryClient();
  const [selectedStatus, setSelectedStatus] = useState<Record<string, StorefrontOrderStatus>>({});
  const [trackingNo, setTrackingNo] = useState<Record<string, string>>({});

  const ordersQuery = useQuery({
    queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-orders'),
    enabled: Boolean(branchId),
    queryFn: async () =>
      (
        await apiRequest<StorefrontOrder[]>('/ecommerce/orders', {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  const advanceMutation = useMutation({
    mutationFn: ({
      orderId,
      status,
      trackingNumber,
    }: {
      orderId: string;
      status: StorefrontOrderStatus;
      trackingNumber?: string;
    }) =>
      apiRequest<StorefrontOrder>(`/ecommerce/orders/${orderId}/advance-status`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          status,
          tracking_number: trackingNumber?.trim() || undefined,
          description: `Status diperbarui ke ${STOREFRONT_ORDER_STATUS_LABELS[status]}.`,
        },
      }),
    onSuccess: () => {
      toast.success('Status pesanan toko online berhasil diperbarui.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-orders'),
      });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memperbarui status pesanan.')),
  });

  const dispatchMutation = useMutation({
    mutationFn: (orderId: string) =>
      apiRequest<StorefrontOrder>(`/ecommerce/orders/${orderId}/dispatch-courier`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { tracking_number: trackingNo[orderId]?.trim() || undefined },
      }),
    onSuccess: (res) => {
      toast.success(`Pickup kurir berhasil dipesan! No. Resi: ${res.data.tracking_number ?? '—'}`);
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-orders'),
      });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memesan pickup kurir.')),
  });

  if (ordersQuery.isLoading) return <Skeleton className="h-56 w-full" />;
  if (ordersQuery.isError) {
    return <ErrorState error={ordersQuery.error} onRetry={() => void ordersQuery.refetch()} />;
  }

  const orders = ordersQuery.data ?? [];

  return (
    <Panel
      title={`Pesanan Toko Online & Kurir (${orders.length})`}
      description="Kelola pemrosesan pesanan, cetak/input nomor resi kurir, dan pelepasan reservasi stok."
    >
      {orders.length === 0 ? (
        <EmptyState
          icon={<Store className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada pesanan toko online"
          description="Pesanan pelanggan dari etalase publik cabang Anda akan muncul di sini secara otomatis."
        />
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const isTerminal = order.status === 'COMPLETED' || order.status === 'CANCELLED';
            const nextStatus = selectedStatus[order.id] ?? 'PACKING';
            return (
              <div key={order.id} className="rounded-xl border border-line bg-paper/30 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-ink">
                        {order.order_number}
                      </span>
                      <Badge
                        tone={
                          order.status === 'COMPLETED'
                            ? 'ok'
                            : order.status === 'CANCELLED'
                              ? 'danger'
                              : 'forest'
                        }
                      >
                        {STOREFRONT_ORDER_STATUS_LABELS[order.status]}
                      </Badge>
                      <Badge tone="neutral">{COURIER_LABELS[order.courier_provider]}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-ink">
                      {order.customer_name} ·{' '}
                      <span className="font-mono text-xs">{order.customer_phone}</span>
                    </p>
                    {order.shipping_address && (
                      <p className="mt-0.5 text-xs text-ink-soft">
                        Alamat: {order.shipping_address}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-ink-mute">
                      Dibuat {formatDateTime(order.created_at)} · No. Resi:{' '}
                      <span className="font-mono text-ink">{order.tracking_number ?? '—'}</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-base font-semibold text-ink">
                      {formatMoney(order.total_amount)}
                    </p>
                    <p className="text-xs text-ink-mute">
                      Ongkir {formatMoney(order.shipping_fee)} · {order.items.length} produk
                    </p>
                  </div>
                </div>

                {order.payment_instruction?.payment_proof_url && (
                  <EcommerceOrderPaymentProofPanel
                    orderNumber={order.order_number}
                    proofUrl={order.payment_instruction.payment_proof_url}
                    uploadedAt={order.payment_instruction.payment_proof_uploaded_at}
                    note={order.payment_instruction.payment_proof_note}
                    canVerifyPaid={canManage && order.status === 'PENDING_PAYMENT'}
                    verifying={advanceMutation.isPending}
                    onConfirmPaid={() =>
                      advanceMutation.mutate({ orderId: order.id, status: 'PAID' })
                    }
                  />
                )}

                {canManage && !isTerminal && (
                  <div className="mt-4 grid gap-2.5 border-t border-line pt-3 sm:grid-cols-[200px_minmax(0,1fr)_auto]">
                    <Select
                      placeholder="Pilih status baru…"
                      value={nextStatus}
                      options={STOREFRONT_ORDER_STATUS_OPTIONS}
                      onChange={(e) =>
                        setSelectedStatus((prev) => ({
                          ...prev,
                          [order.id]: e.target.value as StorefrontOrderStatus,
                        }))
                      }
                    />
                    <Input
                      placeholder="Masukkan nomor resi kurir (opsional)"
                      value={trackingNo[order.id] ?? order.tracking_number ?? ''}
                      onChange={(e) =>
                        setTrackingNo((prev) => ({ ...prev, [order.id]: e.target.value }))
                      }
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        loading={advanceMutation.isPending}
                        iconLeft={<Truck className="h-3.5 w-3.5" />}
                        onClick={() =>
                          advanceMutation.mutate({
                            orderId: order.id,
                            status: nextStatus,
                            trackingNumber: trackingNo[order.id],
                          })
                        }
                      >
                        Perbarui Status
                      </Button>
                      {order.delivery_method !== 'PICKUP' && order.status !== 'SHIPPED' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={dispatchMutation.isPending}
                          onClick={() => dispatchMutation.mutate(order.id)}
                        >
                          Pesan Kurir & Terbitkan Resi
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}
