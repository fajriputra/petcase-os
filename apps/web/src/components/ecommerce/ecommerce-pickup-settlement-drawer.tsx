'use client';

import {
  Banknote,
  Check,
  CheckCircle2,
  CreditCard,
  Info,
  Landmark,
  QrCode,
  Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { STOREFRONT_SETTLEMENT_METHOD_OPTIONS } from '@/components/public/public.constants';
import type {
  StorefrontOrder,
  StorefrontSettlementPaymentMethod,
} from '@/components/public/public.types';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field, Input } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';

interface EcommercePickupSettlementDrawerProps {
  order: StorefrontOrder | null;
  submitting: boolean;
  onClose: () => void;
  onConfirmSettlement: (payload: {
    orderId: string;
    settlementPaymentMethod: StorefrontSettlementPaymentMethod;
    settlementNote: string;
  }) => void;
}

const METHOD_ICONS: Record<StorefrontSettlementPaymentMethod, typeof Banknote> = {
  CASH: Banknote,
  QRIS: QrCode,
  CARD: CreditCard,
  BANK_TRANSFER: Landmark,
  EWALLET: Wallet,
};

export function EcommercePickupSettlementDrawer({
  order,
  submitting,
  onClose,
  onConfirmSettlement,
}: EcommercePickupSettlementDrawerProps) {
  const [method, setMethod] = useState<StorefrontSettlementPaymentMethod>('CASH');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!order) return;
    setMethod('CASH');
    setNote('');
  }, [order]);

  return (
    <Drawer
      open={Boolean(order)}
      title="Terima Pembayaran & Serahkan Pesanan"
      description="Catat metode pelunasan di kasir saat pelanggan mengambil pesanan. Faktur resmi & catatan pembayaran akan diterbitkan otomatis."
      onClose={onClose}
      size="sm"
      footer={
        <>
          <Button type="button" variant="secondary" disabled={submitting} onClick={onClose}>
            Batal
          </Button>
          <Button
            type="button"
            loading={submitting}
            iconLeft={<CheckCircle2 className="h-4 w-4" />}
            onClick={() => {
              if (!order) return;
              onConfirmSettlement({
                orderId: order.id,
                settlementPaymentMethod: method,
                settlementNote: note.trim(),
              });
            }}
          >
            Terima Bayar &amp; Selesaikan
          </Button>
        </>
      }
    >
      {order && (
        <div className="space-y-5">
          {/* Ringkasan Pesanan */}
          <div className="space-y-2 rounded-xl border border-line bg-paper/50 p-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-sm font-bold text-ink">{order.order_number}</span>
              <span className="font-mono text-base font-bold text-forest-800">
                {formatMoney(order.total_amount)}
              </span>
            </div>
            <p className="text-ink-soft">
              {order.customer_name} · <span className="font-mono">{order.customer_phone}</span>
            </p>
            {order.items.length > 0 && (
              <ul className="space-y-1 border-t border-line pt-2 text-[11.5px] text-ink-soft">
                {order.items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2">
                    <span className="truncate">
                      {Number(item.quantity)}× {item.product_name}
                    </span>
                    <span className="shrink-0 font-mono text-ink">
                      {formatMoney(item.line_total)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Pilihan Metode Pelunasan */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-ink">Metode Pembayaran Diterima di Kasir</p>
            <div className="space-y-2">
              {STOREFRONT_SETTLEMENT_METHOD_OPTIONS.map((opt) => {
                const Icon = METHOD_ICONS[opt.value];
                const selected = method === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setMethod(opt.value)}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all',
                      selected
                        ? 'border-forest-600 bg-forest-50/55 ring-1 ring-forest-600/25'
                        : 'border-line bg-white hover:bg-paper/50',
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={cn(
                          'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                          selected
                            ? 'bg-forest-700 text-white'
                            : 'bg-paper text-ink-soft ring-1 ring-line',
                        )}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-ink">{opt.label}</p>
                        <p className="text-[11px] text-ink-soft">{opt.desc}</p>
                      </div>
                    </div>
                    <span
                      className={cn(
                        'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
                        selected
                          ? 'border-forest-700 bg-forest-700 text-white'
                          : 'border-line-strong bg-white text-transparent',
                      )}
                      aria-hidden="true"
                    >
                      <Check className="h-3 w-3" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {method === 'CASH' && (
            <div className="flex items-start gap-2 rounded-xl border border-forest-200 bg-forest-50/50 px-3.5 py-2.5 text-xs text-ink-soft">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
              <span>
                Pembayaran <strong>Tunai</strong> memerlukan sesi laci kasir yang sedang{' '}
                <strong>OPEN</strong> di menu Keuangan dan otomatis mencatat pemasukan kas.
              </span>
            </div>
          )}

          <Field label="Catatan pelunasan / nomor referensi (opsional)" htmlFor="pod-settle-note">
            <Input
              id="pod-settle-note"
              maxLength={300}
              placeholder="Contoh: Uang pas / EDC BCA ref 4021 / diambil oleh pemilik"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
        </div>
      )}
    </Drawer>
  );
}
