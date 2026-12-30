'use client';

import { CheckCircle2, Printer, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/ui/panel';
import { formatDateTime, formatEnumLabel, formatMoney } from '@/lib/format';
import { printThermalPosReceipt } from '@/lib/print-document';
import type { CompletedSaleReceipt } from './finance.types';

export interface PosReceiptPanelExtendedProps {
  receipt: CompletedSaleReceipt;
  onNewSale?: () => void;
  embedded?: boolean;
}

export function PosReceiptPanel({
  receipt,
  onNewSale,
  embedded = false,
}: PosReceiptPanelExtendedProps) {
  const storeTitle = receipt.org_name?.trim() || receipt.branch_name?.trim() || 'Struk Penjualan';
  const branchSubtitle =
    receipt.branch_name && receipt.branch_name.trim() !== storeTitle
      ? `${receipt.branch_name}${receipt.branch_code ? ` (${receipt.branch_code})` : ''}`
      : receipt.branch_code
        ? `Cabang ${receipt.branch_code}`
        : null;

  const hasCashReceived =
    receipt.cash_received !== null &&
    receipt.cash_received !== undefined &&
    receipt.cash_received !== '' &&
    Number(receipt.cash_received) > 0;
  const hasChange =
    hasCashReceived &&
    receipt.change_amount !== null &&
    receipt.change_amount !== undefined &&
    receipt.change_amount !== '';
  const taxNum = Number(receipt.tax_total ?? 0);

  const body = (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-xl border border-forest-600/25 bg-forest-50/70 p-3.5">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-forest-700" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-forest-900">Transaksi Berhasil Diselesaikan</p>
          <p className="font-mono text-xs text-forest-800">
            {receipt.sale_number} · {formatDateTime(receipt.completed_at)}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-dashed border-line-strong bg-paper/40 p-4 text-xs">
        <div className="border-b border-dashed border-line-strong pb-3 text-center">
          <p className="font-mono text-sm font-bold tracking-wide text-ink">{storeTitle}</p>
          {branchSubtitle && (
            <p className="mt-0.5 text-xs font-semibold text-forest-800">{branchSubtitle}</p>
          )}
          {receipt.branch_address && (
            <p className="mt-0.5 text-[11px] text-ink-soft">{receipt.branch_address}</p>
          )}
          {receipt.branch_phone && (
            <p className="text-[11px] text-ink-mute">Telp: {receipt.branch_phone}</p>
          )}
          <p className="mt-1.5 font-mono text-[11px] font-medium text-ink-soft">
            {receipt.sale_number} · {formatDateTime(receipt.completed_at)}
          </p>
        </div>

        <div className="space-y-1 py-2.5 text-xs">
          {receipt.cashier_name && (
            <div className="flex justify-between gap-2">
              <span className="text-ink-mute">Kasir</span>
              <span className="font-medium text-ink">{receipt.cashier_name}</span>
            </div>
          )}
          <div className="flex justify-between gap-2">
            <span className="text-ink-mute">Pelanggan</span>
            <span className="font-medium text-ink">
              {receipt.customer_name || 'Pelanggan Walk-In'}
            </span>
          </div>
          {receipt.payment_method && (
            <div className="flex justify-between gap-2">
              <span className="text-ink-mute">Metode Bayar</span>
              <span className="font-medium text-ink">
                {formatEnumLabel(receipt.payment_method)}
              </span>
            </div>
          )}
        </div>

        <ul className="space-y-2 border-y border-dashed border-line-strong py-3 text-xs">
          {receipt.lines.map((l) => (
            <li key={l.id} className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium text-ink">{l.description}</p>
                <p className="font-mono text-[11px] text-ink-mute">
                  {Number(l.quantity)} × {formatMoney(l.unit_price)}
                </p>
              </div>
              <span className="shrink-0 font-mono font-semibold text-ink">
                {formatMoney(l.line_total)}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-3 space-y-1.5 text-xs">
          <div className="flex justify-between text-ink-soft">
            <span>Subtotal</span>
            <span className="font-mono">{formatMoney(receipt.subtotal)}</span>
          </div>
          {Number(receipt.discount_total) > 0 && (
            <div className="flex justify-between text-forest-700">
              <span>
                Diskon{receipt.voucher_code ? ` (${receipt.voucher_code})` : ''}
              </span>
              <span className="font-mono">-{formatMoney(receipt.discount_total)}</span>
            </div>
          )}
          {taxNum > 0 && (
            <div className="flex justify-between text-ink-soft">
              <span>PPN / Pajak</span>
              <span className="font-mono">{formatMoney(String(taxNum))}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-dashed border-line-strong pt-2 text-base font-bold text-ink">
            <span>Total Dibayar</span>
            <span className="font-mono text-forest-800">{formatMoney(receipt.grand_total)}</span>
          </div>
          {hasCashReceived && (
            <div className="flex justify-between pt-1 text-ink-soft">
              <span>Tunai Diterima</span>
              <span className="font-mono">{formatMoney(receipt.cash_received!)}</span>
            </div>
          )}
          {hasChange && (
            <div className="flex justify-between font-semibold text-emerald-700">
              <span>Kembalian</span>
              <span className="font-mono">{formatMoney(receipt.change_amount!)}</span>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 print:hidden">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            iconLeft={<Printer className="h-3.5 w-3.5" />}
            onClick={() => printThermalPosReceipt({ ...receipt, width: '58' })}
          >
            Termal 58mm
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            iconLeft={<Printer className="h-3.5 w-3.5" />}
            onClick={() => printThermalPosReceipt({ ...receipt, width: '80' })}
          >
            Termal 80mm
          </Button>
        </div>
        {onNewSale && (
          <Button
            type="button"
            size="sm"
            iconLeft={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={onNewSale}
          >
            Transaksi Baru
          </Button>
        )}
      </div>
    </div>
  );

  if (embedded) {
    return body;
  }

  return (
    <Panel
      title={`Struk ${receipt.sale_number}`}
      description={formatDateTime(receipt.completed_at)}
    >
      {body}
    </Panel>
  );
}
