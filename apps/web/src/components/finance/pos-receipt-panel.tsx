'use client';

import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/ui/panel';
import { formatDateTime, formatMoney } from '@/lib/format';
import { printThermalPosReceipt } from '@/lib/print-document';
import type { PosReceiptPanelProps } from './finance.types';

export function PosReceiptPanel({ receipt }: PosReceiptPanelProps) {
  return (
    <Panel
      title={`Struk ${receipt.sale_number}`}
      description={formatDateTime(receipt.completed_at)}
      actions={
        <div className="flex flex-wrap gap-1.5 print:hidden">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => printThermalPosReceipt({ ...receipt, width: '58' })}
          >
            <Printer className="h-3.5 w-3.5" />
            Termal 58mm
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => printThermalPosReceipt({ ...receipt, width: '80' })}
          >
            <Printer className="h-3.5 w-3.5" />
            Termal 80mm
          </Button>
        </div>
      }
    >
      <ul className="space-y-1 text-xs">
        {receipt.lines.map((l) => (
          <li key={l.id} className="flex justify-between">
            <span>
              {l.description} × {Number(l.quantity)}
            </span>
            <span className="font-mono">{formatMoney(l.line_total)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 space-y-1 border-t border-line pt-2 text-xs">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span className="font-mono">{formatMoney(receipt.subtotal)}</span>
        </div>
        <div className="flex justify-between text-forest-700">
          <span>Diskon</span>
          <span className="font-mono">-{formatMoney(receipt.discount_total)}</span>
        </div>
        <div className="flex justify-between text-sm font-semibold text-ink">
          <span>Total dibayar</span>
          <span className="font-mono">{formatMoney(receipt.grand_total)}</span>
        </div>
      </div>
    </Panel>
  );
}
