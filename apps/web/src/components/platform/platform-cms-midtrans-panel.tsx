'use client';

import { CreditCard, Info, Save, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CheckboxField } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { MIDTRANS_CHANNEL_CATEGORY_META } from './platform-console.constants';
import type { PlatformCmsMidtransPanelProps } from './platform-console.types';

export function PlatformCmsMidtransPanel({
  settings,
  enabledCodes,
  saving,
  onToggle,
  onSetCodes,
  onSave,
}: PlatformCmsMidtransPanelProps) {
  const [confirmDisableOpen, setConfirmDisableOpen] = useState(false);

  const originalEnabledCodes = useMemo(
    () => settings.midtrans_enabled_methods.map((m) => m.code),
    [settings.midtrans_enabled_methods],
  );

  const disabledChannels = useMemo(() => {
    const enabledSet = new Set(enabledCodes);
    return settings.midtrans_catalog.filter(
      (ch) => originalEnabledCodes.includes(ch.code) && !enabledSet.has(ch.code),
    );
  }, [enabledCodes, originalEnabledCodes, settings.midtrans_catalog]);

  const isDirty = useMemo(() => {
    const a = [...originalEnabledCodes].sort().join(',');
    const b = [...enabledCodes].sort().join(',');
    return a !== b;
  }, [originalEnabledCodes, enabledCodes]);

  // Cek `configured` SEBELUM `isProduction`: jika belum dikonfigurasi selalu "Mode Simulasi"
  const runtimeBadge = !settings.midtrans_runtime.configured
    ? { tone: 'warn' as const, label: 'Mode Simulasi' }
    : settings.midtrans_runtime.isProduction
      ? { tone: 'ok' as const, label: 'Midtrans Produksi' }
      : { tone: 'forest' as const, label: 'Midtrans Sandbox Live' };

  const groupedCategories = useMemo(() => {
    return MIDTRANS_CHANNEL_CATEGORY_META.map((cat) => {
      const items = settings.midtrans_catalog.filter((ch) => ch.group === cat.groupKey);
      const selectedInGroup = items.filter((ch) => enabledCodes.includes(ch.code)).length;
      return {
        ...cat,
        items,
        selectedInGroup,
        allSelected: items.length > 0 && selectedInGroup === items.length,
      };
    }).filter((cat) => cat.items.length > 0);
  }, [settings.midtrans_catalog, enabledCodes]);

  function toggleCategoryAll(groupCodes: string[], allSelected: boolean) {
    if (allSelected) {
      const groupSet = new Set(groupCodes);
      onSetCodes(enabledCodes.filter((code) => !groupSet.has(code)));
      return;
    }
    const merged = Array.from(new Set([...enabledCodes, ...groupCodes]));
    onSetCodes(merged);
  }

  function handleRequestSave() {
    if (disabledChannels.length > 0) {
      setConfirmDisableOpen(true);
      return;
    }
    onSave();
  }

  return (
    <div className="space-y-5">
      <Panel
        title="Channel Pembayaran Midtrans (Checkout Langganan SaaS)"
        description="Pilih channel yang aktif pada akun Midtrans Pawsnora Anda. Pilihan ini otomatis mengontrol daftar opsi di Checkout Langganan & badge pembayaran di Beranda."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isDirty && <Badge tone="warn">Belum disimpan</Badge>}
            <Badge tone={runtimeBadge.tone}>
              <CreditCard className="mr-1 inline h-3 w-3" aria-hidden="true" />
              {runtimeBadge.label}
            </Badge>
          </div>
        }
      >
        <div className="space-y-4">
          {groupedCategories.map((cat) => (
            <div
              key={cat.groupKey}
              className="rounded-xl border border-line bg-paper/35 p-4"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-ink">{cat.title}</h3>
                    <Badge tone={cat.selectedInGroup > 0 ? 'forest' : 'neutral'}>
                      {cat.selectedInGroup}/{cat.items.length} aktif
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-mute">{cat.description}</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    toggleCategoryAll(
                      cat.items.map((i) => i.code),
                      cat.allSelected,
                    )
                  }
                >
                  {cat.allSelected ? 'Batalkan Kategori' : 'Pilih Semua'}
                </Button>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {cat.items.map((ch) => (
                  <div
                    key={ch.code}
                    className="rounded-lg border border-line bg-white p-3"
                  >
                    <CheckboxField
                      name={`midtrans-${ch.code}`}
                      label={ch.label}
                      description={ch.description}
                      checked={enabledCodes.includes(ch.code)}
                      onChange={() => onToggle(ch.code)}
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          {enabledCodes.length === 0 ? (
            <p className="text-xs font-medium text-danger-600">
              Minimal 1 channel pembayaran Midtrans harus diaktifkan.
            </p>
          ) : (
            <p className="text-xs text-ink-mute">
              {enabledCodes.length} dari {settings.midtrans_catalog.length} channel dipilih.
            </p>
          )}
          <div className="flex items-center gap-2">
            {isDirty && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={saving}
                onClick={() => onSetCodes(originalEnabledCodes)}
              >
                Reset
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              iconLeft={<Save className="h-3.5 w-3.5" />}
              disabled={enabledCodes.length === 0}
              loading={saving}
              onClick={handleRequestSave}
            >
              Simpan Channel Midtrans ({enabledCodes.length} aktif)
            </Button>
          </div>
        </div>
      </Panel>

      {/* Kartu Informasi Read-Only Status Xendit */}
      <Panel
        title="Status Gateway Cadangan: Xendit (Read-Only)"
        description="Konfigurasi Xendit dikelola melalui variabel lingkungan server untuk pembayaran cadangan & tenant."
        actions={
          <Badge tone={settings.xendit_configured ? 'ok' : 'neutral'}>
            <ShieldCheck className="mr-1 inline h-3 w-3" aria-hidden="true" />
            {settings.xendit_configured ? 'Xendit Terkonfigurasi' : 'Belum Dikonfigurasi'}
          </Badge>
        }
      >
        <div className="flex items-start gap-2.5 rounded-xl border border-line bg-paper/40 p-3.5 text-xs text-ink-soft">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
          <p className="leading-relaxed">
            {settings.xendit_configured
              ? 'Variabel XENDIT_SECRET_KEY aktif di lingkungan API. Gateway Xendit siap melayani transaksi QRIS & Virtual Account bila dipilih oleh sistem atau tenant.'
              : 'Variabel XENDIT_SECRET_KEY belum disetel di server API. Pembayaran langganan saat ini diprioritaskan melalui Midtrans Core API sesuai channel aktif di atas.'}
          </p>
        </div>
      </Panel>

      <ConfirmDialog
        open={confirmDisableOpen}
        tone="danger"
        title="Nonaktifkan channel pembayaran aktif?"
        description={
          <div className="space-y-2">
            <p>
              Anda akan menonaktifkan {disabledChannels.length} channel pembayaran yang saat ini
              tersedia untuk tenant di Checkout Langganan &amp; Beranda:
            </p>
            <ul className="list-disc space-y-1 pl-5 text-xs font-medium text-ink">
              {disabledChannels.map((ch) => (
                <li key={ch.code}>{ch.label}</li>
              ))}
            </ul>
            <p className="text-xs text-ink-mute">
              Transaksi yang sudah terbit sebelumnya tetap diproses, namun checkout baru tidak akan
              menampilkan metode ini.
            </p>
          </div>
        }
        confirmLabel="Ya, simpan perubahan"
        loading={saving}
        onCancel={() => setConfirmDisableOpen(false)}
        onConfirm={() => {
          setConfirmDisableOpen(false);
          onSave();
        }}
      />
    </div>
  );
}
