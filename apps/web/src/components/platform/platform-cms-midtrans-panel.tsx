'use client';

import { CreditCard, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import type { PlatformCmsMidtransPanelProps } from './platform-console.types';

export function PlatformCmsMidtransPanel({
  settings,
  enabledCodes,
  saving,
  onToggle,
  onSave,
}: PlatformCmsMidtransPanelProps) {
  return (
    <Panel
      title="Channel Pembayaran Midtrans (Checkout Langganan SaaS)"
      description="Pilih channel yang aktif pada akun Midtrans Pawsnora Anda. Pilihan ini otomatis mengontrol daftar opsi di Checkout Langganan & badge pembayaran di Beranda."
      actions={
        <Badge tone={settings.midtrans_runtime.configured ? 'ok' : 'warn'}>
          <CreditCard className="mr-1 inline h-3 w-3" aria-hidden="true" />
          {settings.midtrans_runtime.isProduction
            ? 'Midtrans Produksi'
            : settings.midtrans_runtime.configured
              ? 'Midtrans Sandbox Live'
              : 'Mode Simulasi'}
        </Badge>
      }
    >
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {settings.midtrans_catalog.map((ch) => (
          <CheckboxField
            key={ch.code}
            name={`midtrans-${ch.code}`}
            label={ch.label}
            description={ch.group}
            checked={enabledCodes.includes(ch.code)}
            onChange={() => onToggle(ch.code)}
          />
        ))}
      </div>
      <div className="mt-4 flex justify-end">
        <Button
          size="sm"
          iconLeft={<Save className="h-3.5 w-3.5" />}
          disabled={enabledCodes.length === 0}
          loading={saving}
          onClick={onSave}
        >
          Simpan Channel Midtrans ({enabledCodes.length} aktif)
        </Button>
      </div>
    </Panel>
  );
}
