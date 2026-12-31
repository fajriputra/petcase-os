'use client';

import { Check, Copy, CreditCard, Info, Save, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CheckboxField } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { formatIdr } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { COOLPAY_CHANNEL_CATEGORY_META } from './platform-console.constants';
import type { PlatformCmsCoolpayPanelProps } from './platform-console.types';

const PLATFORM_COOLPAY_CALLBACK_PATH = '/api/v1/webhooks/payments/coolpay';

export function PlatformCmsCoolpayPanel({
  settings,
  enabledCodes,
  saving,
  onToggle,
  onSetCodes,
  onSave,
}: PlatformCmsCoolpayPanelProps) {
  const [confirmDisableOpen, setConfirmDisableOpen] = useState(false);
  const [copiedCallback, setCopiedCallback] = useState(false);

  const originalEnabledCodes = useMemo(
    () => settings.coolpay_enabled_methods.map((m) => m.code),
    [settings.coolpay_enabled_methods],
  );

  const disabledChannels = useMemo(() => {
    const enabledSet = new Set(enabledCodes);
    return settings.coolpay_catalog.filter(
      (ch) => originalEnabledCodes.includes(ch.code) && !enabledSet.has(ch.code),
    );
  }, [enabledCodes, originalEnabledCodes, settings.coolpay_catalog]);

  const isDirty = useMemo(() => {
    const a = [...originalEnabledCodes].sort().join(',');
    const b = [...enabledCodes].sort().join(',');
    return a !== b;
  }, [originalEnabledCodes, enabledCodes]);

  // Cek `configured` SEBELUM `isProduction`: jika belum dikonfigurasi selalu "Mode Simulasi"
  const runtimeBadge = !settings.coolpay_runtime.configured
    ? { tone: 'warn' as const, label: 'Mode Simulasi' }
    : settings.coolpay_runtime.isProduction
      ? { tone: 'ok' as const, label: 'CoolPay Produksi (Live)' }
      : { tone: 'forest' as const, label: 'CoolPay Sandbox Live' };

  const groupedCategories = useMemo(() => {
    const knownKeys = new Set<string>(COOLPAY_CHANNEL_CATEGORY_META.map((c) => c.groupKey));
    const baseGroups = COOLPAY_CHANNEL_CATEGORY_META.map((cat) => {
      const items = settings.coolpay_catalog.filter((ch) => ch.group === cat.groupKey);
      const selectedInGroup = items.filter((ch) => enabledCodes.includes(ch.code)).length;
      return {
        ...cat,
        items,
        selectedInGroup,
        allSelected: items.length > 0 && selectedInGroup === items.length,
      };
    });

    const extraGroupKeys = Array.from(
      new Set(
        settings.coolpay_catalog.map((ch) => ch.group).filter((g) => !knownKeys.has(g)),
      ),
    );
    const extraGroups = extraGroupKeys.map((groupKey) => {
      const items = settings.coolpay_catalog.filter((ch) => ch.group === groupKey);
      const selectedInGroup = items.filter((ch) => enabledCodes.includes(ch.code)).length;
      return {
        groupKey,
        title: groupKey,
        description: 'Channel pembayaran tambahan CoolPay.',
        items,
        selectedInGroup,
        allSelected: items.length > 0 && selectedInGroup === items.length,
      };
    });

    return [...baseGroups, ...extraGroups].filter((cat) => cat.items.length > 0);
  }, [settings.coolpay_catalog, enabledCodes]);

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

  async function handleCopyCallbackPath() {
    try {
      await navigator.clipboard.writeText(PLATFORM_COOLPAY_CALLBACK_PATH);
      setCopiedCallback(true);
      toast.success('Path Callback CoolPay berhasil disalin.');
      window.setTimeout(() => setCopiedCallback(false), 2000);
    } catch {
      toast.error('Gagal menyalin otomatis. Silakan salin path secara manual.');
    }
  }

  return (
    <div className="space-y-5">
      <Panel
        title="Channel Pembayaran CoolPay (Checkout Langganan SaaS)"
        description="Pilih channel yang aktif pada akun CoolPay Pawsnora Anda. Pilihan ini otomatis mengontrol daftar opsi di Checkout Langganan & badge pembayaran di Beranda."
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
            <div key={cat.groupKey} className="rounded-xl border border-line bg-paper/35 p-4">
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
                {cat.items.map((ch) => {
                  const metaParts = [
                    ch.fee_label ? ch.fee_label : null,
                    typeof ch.max_amount === 'number' && ch.max_amount > 0
                      ? `Maks. ${formatIdr(ch.max_amount)}`
                      : null,
                  ].filter(Boolean);

                  return (
                    <div key={ch.code} className="rounded-lg border border-line bg-white p-3">
                      <CheckboxField
                        name={`coolpay-${ch.code}`}
                        label={ch.label}
                        description={ch.description}
                        checked={enabledCodes.includes(ch.code)}
                        onChange={() => onToggle(ch.code)}
                      />
                      {metaParts.length > 0 && (
                        <p className="mt-1.5 pl-6 text-[11px] font-medium text-ink-mute">
                          {metaParts.join(' · ')}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          {enabledCodes.length === 0 ? (
            <p className="text-xs font-medium text-danger-600">
              Minimal 1 channel pembayaran CoolPay harus diaktifkan.
            </p>
          ) : (
            <p className="text-xs text-ink-mute">
              {enabledCodes.length} dari {settings.coolpay_catalog.length} channel dipilih.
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
              Simpan Channel CoolPay ({enabledCodes.length} aktif)
            </Button>
          </div>
        </div>
      </Panel>

      {/* Kartu Informasi Read-Only Konfigurasi Callback CoolPay */}
      <Panel
        title="Konfigurasi Callback CoolPay (Read-Only)"
        description="Konfigurasi API Key & Rahasia Callback CoolPay dikelola melalui variabel lingkungan server untuk pelunasan langganan otomatis."
        actions={
          <Badge tone={runtimeBadge.tone}>
            <ShieldCheck className="mr-1 inline h-3 w-3" aria-hidden="true" />
            {runtimeBadge.label}
          </Badge>
        }
      >
        <div className="space-y-3 rounded-xl border border-line bg-paper/40 p-3.5 text-xs text-ink-soft">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
            <div className="space-y-1.5 leading-relaxed">
              <p>
                Daftarkan endpoint callback berikut pada{' '}
                <strong className="text-ink">Dashboard CoolPay › Integrasi › Callback</strong>{' '}
                (tambahkan domain API Pawsnora Anda di depan path) agar status Settlement, Expired,
                dan Cancelled tersinkronisasi real-time.
              </p>
              <p className="text-ink-mute">
                {settings.coolpay_runtime.configured
                  ? `Variabel COOLPAY_API_KEY aktif dalam mode ${settings.coolpay_runtime.isProduction ? 'Produksi (Live)' : 'Sandbox'}.`
                  : 'Variabel COOLPAY_API_KEY belum disetel di server API. Checkout langganan berjalan pada Mode Simulasi hingga kunci CoolPay dikonfigurasi.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-white px-3 py-2">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-ink-mute">Path Callback Platform</p>
              <code className="mt-0.5 block break-all font-mono text-xs font-semibold text-ink select-all">
                {PLATFORM_COOLPAY_CALLBACK_PATH}
              </code>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              iconLeft={
                copiedCallback ? (
                  <Check className="h-3.5 w-3.5 text-forest-700" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )
              }
              onClick={() => void handleCopyCallbackPath()}
            >
              {copiedCallback ? 'Tersalin' : 'Salin Path'}
            </Button>
          </div>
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
