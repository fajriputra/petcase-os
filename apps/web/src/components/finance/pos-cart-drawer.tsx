'use client';

import { Minus, Plus, QrCode, ShoppingCart, Tag, Trash2, UserRound, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/empty-state';
import { CodeInput, Field, Input } from '@/components/ui/field';
import { useCustomerCombobox } from '@/hooks/use-entity-comboboxes';
import { formatMoney } from '@/lib/format';
import type {
  AppliedVoucherInfo,
  CartRow,
  MemberQrLookup,
  PosPaymentOption,
} from './finance.types';
import { PosPaymentPanel } from './pos-payment-panel';

export interface PosCartDrawerProps {
  open: boolean;
  onClose: () => void;
  orgId: string;
  canUseLoyalty: boolean;
  cart: CartRow[];
  totalUnits: number;
  subtotalEstimate: number;
  voucherDiscountEstimate: number;
  memberDiscountEstimate: number;
  taxEstimate?: number;
  grandTotalEstimate: number;
  onClearCart: () => void;
  onRemoveItem: (variantId: string) => void;
  onDecrementItem: (variantId: string) => void;
  onIncrementItem: (item: CartRow) => void;
  onSetItemQty: (item: CartRow, qty: number) => void;
  activeMember: MemberQrLookup | null;
  selectedCustomerLabel: string | null;
  onSelectCustomerId: (customerId: string, displayLabel: string) => void;
  onClearCustomer: () => void;
  memberQrInput: string;
  onMemberQrInputChange: (val: string) => void;
  onLookupMemberQr: (token: string) => void;
  memberLookupPending: boolean;
  voucherInput: string;
  onVoucherInputChange: (val: string) => void;
  appliedVoucher: AppliedVoucherInfo | null;
  voucherError: string | null;
  voucherValidating: boolean;
  onApplyVoucher: () => void;
  onClearVoucher: () => void;
  paymentOptions: PosPaymentOption[];
  activePaymentOption: PosPaymentOption;
  onSelectPaymentCode: (code: string) => void;
  showQrisHint: boolean;
  cashReceivedInput: string;
  onCashReceivedChange: (val: string) => void;
  isCashInsufficient: boolean;
  canCheckout: boolean;
  checkoutPending: boolean;
  onCheckout: () => void;
}

function PosCartRowQtyInput({
  item,
  onSetQty,
}: {
  item: CartRow;
  onSetQty: (item: CartRow, qty: number) => void;
}) {
  const [draft, setDraft] = useState(String(item.qty));

  useEffect(() => {
    setDraft(String(item.qty));
  }, [item.qty]);

  const maxStock =
    item.maxStock !== null && item.maxStock !== undefined ? item.maxStock : null;

  function handleChange(rawValue: string) {
    const digits = rawValue.replace(/[^\d]/g, '');
    if (digits === '') {
      setDraft('');
      return;
    }
    const parsed = Number.parseInt(digits, 10);
    if (Number.isNaN(parsed)) {
      setDraft('');
      return;
    }
    if (parsed === 0) {
      setDraft('0');
      return;
    }
    if (maxStock !== null && parsed > maxStock) {
      setDraft(String(maxStock));
      onSetQty(item, parsed);
      return;
    }
    setDraft(String(parsed));
    onSetQty(item, parsed);
  }

  function commitDraft() {
    const trimmed = draft.trim();
    if (trimmed === '') {
      setDraft(String(item.qty));
      return;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (Number.isNaN(parsed)) {
      setDraft(String(item.qty));
      return;
    }
    if (parsed <= 0) {
      onSetQty(item, 0);
      return;
    }
    if (maxStock !== null && parsed > maxStock) {
      setDraft(String(maxStock));
      onSetQty(item, parsed);
      return;
    }
    setDraft(String(parsed));
    if (parsed !== item.qty) {
      onSetQty(item, parsed);
    }
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      aria-label={`Jumlah ${item.name}`}
      value={draft}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => handleChange(e.target.value)}
      onBlur={commitDraft}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          setDraft(String(item.qty));
          e.currentTarget.blur();
        }
      }}
      className="h-8 w-11 border-x border-line bg-white text-center font-mono text-sm font-semibold text-ink focus:outline-none focus:ring-1 focus:ring-inset focus:ring-forest-600"
    />
  );
}

export function PosCartDrawer({
  open,
  onClose,
  orgId,
  canUseLoyalty,
  cart,
  totalUnits,
  subtotalEstimate,
  voucherDiscountEstimate,
  memberDiscountEstimate,
  taxEstimate = 0,
  grandTotalEstimate,
  onClearCart,
  onRemoveItem,
  onDecrementItem,
  onIncrementItem,
  onSetItemQty,
  activeMember,
  selectedCustomerLabel,
  onSelectCustomerId,
  onClearCustomer,
  memberQrInput,
  onMemberQrInputChange,
  onLookupMemberQr,
  memberLookupPending,
  voucherInput,
  onVoucherInputChange,
  appliedVoucher,
  voucherError,
  voucherValidating,
  onApplyVoucher,
  onClearVoucher,
  paymentOptions,
  activePaymentOption,
  onSelectPaymentCode,
  showQrisHint,
  cashReceivedInput,
  onCashReceivedChange,
  isCashInsufficient,
  canCheckout,
  checkoutPending,
  onCheckout,
}: PosCartDrawerProps) {
  const customerCombobox = useCustomerCombobox(orgId, {
    enabled: open && !activeMember,
    activeOnly: true,
  });

  const hasCustomer = Boolean(activeMember || selectedCustomerLabel);

  return (
    <Drawer
      open={open}
      size="md"
      title={`Keranjang & Pembayaran (${totalUnits})`}
      description={
        canUseLoyalty
          ? 'Periksa item belanja, pilih pelanggan atau pindai kartu member, terapkan voucher, dan selesaikan transaksi.'
          : 'Periksa item belanja, pilih pelanggan, dan selesaikan transaksi.'
      }
      onClose={() => !checkoutPending && onClose()}
      footer={
        cart.length > 0 ? (
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-left">
              <p className="text-[11px] text-ink-mute">Grand Total</p>
              <p className="font-mono text-lg font-bold text-forest-800">
                {formatMoney(String(grandTotalEstimate))}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={checkoutPending}
                onClick={onClose}
              >
                Tambah Produk
              </Button>
              <Button
                type="button"
                disabled={!canCheckout || isCashInsufficient}
                loading={checkoutPending}
                iconLeft={<ShoppingCart className="h-4 w-4" />}
                onClick={onCheckout}
              >
                Bayar &amp; Selesaikan
              </Button>
            </div>
          </div>
        ) : (
          <Button type="button" variant="secondary" onClick={onClose}>
            Kembali ke Katalog
          </Button>
        )
      }
    >
      {cart.length === 0 ? (
        <EmptyState
          compact
          icon={<ShoppingCart className="h-5 w-5" aria-hidden="true" />}
          title="Keranjang belanja masih kosong"
          description="Pilih produk dari katalog POS untuk mulai menambahkan item ke transaksi."
        />
      ) : (
        <div className="space-y-5">
          {/* Daftar Item Keranjang (bersih tanpa SKU mentah) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                Item Belanja ({cart.length} produk · {totalUnits} unit)
              </p>
              <button
                type="button"
                onClick={onClearCart}
                className="text-xs font-medium text-danger-600 hover:underline"
              >
                Kosongkan keranjang
              </button>
            </div>

            <ul className="divide-y divide-line rounded-xl border border-line bg-white">
              {cart.map((c) => {
                const lineTotal = Number(c.price) * c.qty;
                const atMax =
                  c.maxStock !== null && c.maxStock !== undefined && c.qty >= c.maxStock;
                return (
                  <li key={c.variantId} className="space-y-2 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold leading-snug text-ink">{c.name}</p>
                        <p className="font-mono text-xs text-ink-mute">
                          {formatMoney(c.price)} / unit
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Hapus ${c.name}`}
                        onClick={() => onRemoveItem(c.variantId)}
                        className="rounded-lg p-1.5 text-ink-mute transition-colors hover:bg-danger-50 hover:text-danger-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center rounded-lg border border-line bg-paper/40">
                        <button
                          type="button"
                          aria-label={`Kurangi jumlah ${c.name}`}
                          onClick={() => onDecrementItem(c.variantId)}
                          className="inline-flex h-8 w-8 items-center justify-center text-ink hover:bg-white"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <PosCartRowQtyInput item={c} onSetQty={onSetItemQty} />
                        <button
                          type="button"
                          aria-label={`Tambah jumlah ${c.name}`}
                          disabled={atMax}
                          onClick={() => onIncrementItem(c)}
                          className="inline-flex h-8 w-8 items-center justify-center text-ink hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="font-mono text-sm font-bold text-forest-800">
                        {formatMoney(String(lineTotal))}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Pelanggan & Kartu Member QR */}
          <div className="space-y-3 rounded-xl border border-line bg-paper/45 p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-mute">
              <UserRound className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
              {canUseLoyalty ? 'Pelanggan & Kartu Member' : 'Pelanggan (Opsional)'}
            </div>

            {hasCustomer ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-forest-200 bg-forest-50/70 px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-forest-900">
                      {activeMember?.full_name ?? selectedCustomerLabel}
                    </span>
                    {activeMember?.tier_name && (
                      <Badge tone="forest">{activeMember.tier_name}</Badge>
                    )}
                  </div>
                  {activeMember ? (
                    <p className="mt-0.5 text-forest-800">
                      {activeMember.loyalty_points_balance} poin
                      {activeMember.discount_percent > 0
                        ? ` · Diskon member otomatis ${activeMember.discount_percent}%`
                        : ''}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-ink-soft">Pelanggan terdaftar</p>
                  )}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label="Hapus pilihan pelanggan"
                  onClick={onClearCustomer}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <Field label="Cari Pelanggan Terdaftar (Opsional)" htmlFor="pos-customer-select">
                  <Combobox
                    id="pos-customer-select"
                    placeholder="Pelanggan Walk-In (atau pilih pelanggan)…"
                    value=""
                    {...customerCombobox.selectProps}
                    onValueChange={(nextId) => {
                      if (!nextId) return;
                      const opt = customerCombobox.options.find((o) => o.value === nextId);
                      onSelectCustomerId(nextId, opt?.label ?? 'Pelanggan');
                    }}
                  />
                </Field>

                {canUseLoyalty && (
                  <div className="flex gap-2">
                    <Input
                      placeholder="Atau pindai QR Member (PCO-MBR-XXXX)…"
                      value={memberQrInput}
                      onChange={(e) => onMemberQrInputChange(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && memberQrInput.trim()) {
                          e.preventDefault();
                          onLookupMemberQr(memberQrInput);
                        }
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={memberLookupPending}
                      disabled={!memberQrInput.trim()}
                      iconLeft={<QrCode className="h-3.5 w-3.5" />}
                      onClick={() => onLookupMemberQr(memberQrInput)}
                    >
                      Cek QR
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Voucher Promo Real-Time (Case-Sensitive) */}
          {canUseLoyalty && (
            <div className="space-y-2.5 rounded-xl border border-line bg-paper/45 p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-mute">
                <Tag className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                Voucher Promo (Opsional)
              </div>

              {appliedVoucher ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-600/25 bg-emerald-50 px-3.5 py-2.5 text-xs">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-bold text-emerald-900">
                        {appliedVoucher.code}
                      </span>
                      <Badge tone="ok">
                        -{formatMoney(appliedVoucher.discount_applied)}
                      </Badge>
                    </div>
                    {appliedVoucher.name && (
                      <p className="mt-0.5 text-emerald-800">{appliedVoucher.name}</p>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label="Hapus voucher"
                    onClick={onClearVoucher}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <CodeInput
                      id="pos-voucher"
                      mode="promo"
                      placeholder="Masukkan kode voucher (peka huruf besar/kecil)…"
                      value={voucherInput}
                      invalid={Boolean(voucherError)}
                      onValueChange={(v) => onVoucherInputChange(v)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && voucherInput.trim()) {
                          e.preventDefault();
                          onApplyVoucher();
                        }
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={voucherValidating}
                      disabled={!voucherInput.trim()}
                      onClick={onApplyVoucher}
                    >
                      Terapkan
                    </Button>
                  </div>
                  {voucherError && (
                    <p role="alert" className="text-xs font-medium text-danger-600">
                      {voucherError}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Metode Pembayaran, Ringkasan Total, & Kalkulator Tunai */}
          <PosPaymentPanel
            paymentOptions={paymentOptions}
            activePaymentOption={activePaymentOption}
            onSelectPaymentCode={onSelectPaymentCode}
            showQrisHint={showQrisHint}
            totalUnits={totalUnits}
            subtotalEstimate={subtotalEstimate}
            appliedVoucher={appliedVoucher}
            voucherDiscountEstimate={voucherDiscountEstimate}
            activeMember={activeMember}
            memberDiscountEstimate={memberDiscountEstimate}
            taxEstimate={taxEstimate}
            grandTotalEstimate={grandTotalEstimate}
            cashReceivedInput={cashReceivedInput}
            onCashReceivedChange={onCashReceivedChange}
          />
        </div>
      )}
    </Drawer>
  );
}
