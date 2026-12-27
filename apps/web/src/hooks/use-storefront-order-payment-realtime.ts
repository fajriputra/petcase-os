'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { getWebEnv } from '@/lib/env';
import { toast } from '@/stores/toast.store';

interface PaymentStreamEventPayload {
  order_number: string;
  order_status: string;
  payment_status: string;
  message?: string | null;
}

/**
 * Langganan realtime SSE untuk status pembayaran pesanan toko online publik (QRIS Dinamis/Statis).
 * Menutup koneksi segera setelah status mencapai kondisi terminal (PAID / CANCELLED)
 * dan mencegah duplikasi toast notifikasi.
 */
export function useStorefrontOrderPaymentRealtime(orderNumber?: string | null, enabled = false) {
  const queryClient = useQueryClient();
  const terminalToastRef = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled || !orderNumber || typeof EventSource === 'undefined') {
      return;
    }

    const baseUrl = getWebEnv().NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, '');
    const url = `${baseUrl}/public/storefront/orders/${encodeURIComponent(orderNumber)}/payment-stream`;
    const es = new EventSource(url);

    const onPaymentStatus = (evt: MessageEvent<string>) => {
      try {
        const parsed = JSON.parse(evt.data) as PaymentStreamEventPayload;
        void queryClient.invalidateQueries({
          queryKey: ['public', 'storefront', 'payment-status', orderNumber],
        });
        const terminalKey = `${orderNumber}:${parsed.order_status}`;
        if (parsed.order_status === 'PAID' && terminalToastRef.current !== terminalKey) {
          terminalToastRef.current = terminalKey;
          toast.success(
            parsed.message || `Pembayaran pesanan ${orderNumber} terverifikasi LUNAS!`,
          );
          es.close();
        } else if (parsed.order_status === 'CANCELLED' && terminalToastRef.current !== terminalKey) {
          terminalToastRef.current = terminalKey;
          toast.error(
            parsed.message || `Pembayaran pesanan ${orderNumber} dibatalkan/kedaluwarsa.`,
          );
          es.close();
        } else if (parsed.order_status !== 'PENDING_PAYMENT') {
          es.close();
        }
      } catch {
        // abaikan heartbeat / payload malformed
      }
    };

    es.addEventListener('payment_status', onPaymentStatus as EventListener);
    return () => {
      es.removeEventListener('payment_status', onPaymentStatus as EventListener);
      es.close();
    };
  }, [orderNumber, enabled, queryClient]);
}
