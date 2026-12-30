'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Globe2, Lock, ReceiptText, ShieldCheck } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { OrgLogoCard } from '@/components/settings/org-logo-card';
import {
  CURRENCY_OPTIONS,
  LOCALE_OPTIONS,
  TIMEZONE_OPTIONS,
} from '@/components/settings/settings.constants';
import type { OrganizationDetail } from '@/components/settings/settings.types';
import { Button } from '@/components/ui/button';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { CheckboxField, SelectField, TextField } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { type OrgSettingsValues, orgSettingsSchema } from '@/lib/forms/schemas';
import { useUnsavedChangesWarning } from '@/lib/forms/use-unsaved-warning';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';

function formatNpwpDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  if (digits.length === 15) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}.${digits.slice(8, 9)}-${digits.slice(9, 12)}.${digits.slice(12, 15)}`;
  }
  if (digits.length === 16) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8, 12)} ${digits.slice(12, 16)}`;
  }
  return raw;
}

export function GeneralSettingsPageContent({
  orgId,
  entityLabel,
  canEdit,
}: {
  orgId: string;
  entityLabel: string;
  canEdit: boolean;
}) {
  const entityLower = entityLabel.toLowerCase();
  const queryClient = useQueryClient();
  const lastHydratedAt = useRef<number>(0);
  const [nowTick, setNowTick] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const form = useZodForm(orgSettingsSchema, {
    name: '',
    timezone: 'Asia/Jakarta',
    locale: 'id-ID',
    currencyCode: 'IDR',
    blindStockOpname: true,
    isTaxRegistered: false,
    taxRegistrationNo: '',
  });

  const orgQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'organization-current'),
    queryFn: async () =>
      (await apiRequest<OrganizationDetail>('/organizations/current', { organizationId: orgId }))
        .data,
    retry: false,
  });

  const resetForm = form.reset;
  useEffect(() => {
    if (orgQuery.data && orgQuery.dataUpdatedAt !== lastHydratedAt.current) {
      lastHydratedAt.current = orgQuery.dataUpdatedAt;
      resetForm({
        name: orgQuery.data.name,
        timezone: orgQuery.data.timezone || 'Asia/Jakarta',
        locale: orgQuery.data.locale || 'id-ID',
        currencyCode: orgQuery.data.currency_code || 'IDR',
        blindStockOpname: orgQuery.data.localization.blind_stock_opname,
        isTaxRegistered: orgQuery.data.localization.is_tax_registered,
        taxRegistrationNo: orgQuery.data.localization.tax_registration_no ?? '',
      });
    }
  }, [orgQuery.data, orgQuery.dataUpdatedAt, resetForm]);

  const updateMutation = useMutation({
    mutationFn: (v: OrgSettingsValues) =>
      apiRequest('/organizations/current', {
        method: 'PATCH',
        organizationId: orgId,
        body: {
          name: v.name,
          timezone: v.timezone,
          locale: v.locale,
          currency_code: v.currencyCode,
          blind_stock_opname: v.blindStockOpname,
          is_tax_registered: v.isTaxRegistered,
          tax_registration_no: v.isTaxRegistered ? v.taxRegistrationNo.trim() : null,
        },
      }),
    onSuccess: () => {
      toast.success(`Pengaturan ${entityLower} berhasil disimpan.`);
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'organization-current'),
      });
      void queryClient.invalidateQueries({ queryKey: ['me', 'organizations'] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, `Gagal menyimpan pengaturan ${entityLower}.`));
    },
  });

  const serverSnapshot = useMemo<OrgSettingsValues | null>(() => {
    if (!orgQuery.data) return null;
    return {
      name: orgQuery.data.name,
      timezone: orgQuery.data.timezone || 'Asia/Jakarta',
      locale: orgQuery.data.locale || 'id-ID',
      currencyCode: orgQuery.data.currency_code || 'IDR',
      blindStockOpname: orgQuery.data.localization.blind_stock_opname,
      isTaxRegistered: orgQuery.data.localization.is_tax_registered,
      taxRegistrationNo: orgQuery.data.localization.tax_registration_no ?? '',
    };
  }, [orgQuery.data]);

  const isDirty =
    serverSnapshot !== null &&
    (serverSnapshot.name !== form.values.name.trim() ||
      serverSnapshot.timezone !== form.values.timezone ||
      serverSnapshot.locale !== form.values.locale ||
      serverSnapshot.currencyCode !== form.values.currencyCode ||
      serverSnapshot.blindStockOpname !== form.values.blindStockOpname ||
      serverSnapshot.isTaxRegistered !== form.values.isTaxRegistered ||
      (form.values.isTaxRegistered &&
        serverSnapshot.taxRegistrationNo !== form.values.taxRegistrationNo.trim()));

  useUnsavedChangesWarning(isDirty);

  const liveClockPreview = useMemo(() => {
    const tz = form.values.timezone || 'Asia/Jakarta';
    const loc = form.values.locale || 'id-ID';
    try {
      const datePart = new Intl.DateTimeFormat(loc, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: tz,
      }).format(nowTick);
      const timePart = new Intl.DateTimeFormat(loc, {
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short',
        timeZone: tz,
      }).format(nowTick);
      return `${datePart} · ${timePart}`;
    } catch {
      return nowTick.toLocaleString('id-ID');
    }
  }, [form.values.timezone, form.values.locale, nowTick]);

  const timezoneSelectOptions = useMemo(() => {
    const currentTz = form.values.timezone;
    if (currentTz && !TIMEZONE_OPTIONS.some((o) => o.value === currentTz)) {
      return [{ value: currentTz, label: currentTz }, ...TIMEZONE_OPTIONS];
    }
    return [...TIMEZONE_OPTIONS];
  }, [form.values.timezone]);

  const npwpDigitCount = form.values.taxRegistrationNo.replace(/[\s.\-/]/g, '').length;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    const parsed = form.validate();
    if (parsed) {
      updateMutation.mutate(parsed);
    }
  }

  if (orgQuery.isLoading) {
    return (
      <div className="max-w-3xl space-y-5">
        <Panel>
          <div className="space-y-4">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </Panel>
        <Panel>
          <div className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </Panel>
      </div>
    );
  }

  if (orgQuery.isError || !orgQuery.data) {
    return (
      <Panel className="max-w-3xl">
        <ErrorState error={orgQuery.error} onRetry={() => void orgQuery.refetch()} />
      </Panel>
    );
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="max-w-3xl space-y-6">
      {/* Kartu 1: Identitas & Logo Bisnis */}
      <OrgLogoCard
        orgId={orgId}
        entityLabel={entityLabel}
        slug={orgQuery.data.slug}
        businessType={orgQuery.data.business_type}
        logoFileAssetId={orgQuery.data.logo_file_asset_id ?? null}
        nameValue={form.values.name}
        nameError={form.errors.name}
        canEdit={canEdit}
        onNameChange={(val) => form.setValue('name', val)}
        onNameBlur={() => form.blur('name')}
      />

      {/* Kartu 2: Lokalisasi & Regional */}
      <Panel
        title="Lokalisasi & Regional"
        description={`Standar zona waktu, bahasa tampilan tanggal, dan mata uang bawaan seluruh cabang ${entityLower}.`}
        actions={<Globe2 className="h-4 w-4 text-forest-700" aria-hidden="true" />}
      >
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              name="timezone"
              label="Zona Waktu"
              disabled={!canEdit}
              value={form.values.timezone ?? 'Asia/Jakarta'}
              error={form.errors.timezone}
              onChange={(e) => form.setValue('timezone', e.target.value)}
              options={timezoneSelectOptions}
            />
            <SelectField
              name="locale"
              label="Bahasa / Locale"
              disabled={!canEdit}
              value={form.values.locale ?? 'id-ID'}
              error={form.errors.locale}
              onChange={(e) => form.setValue('locale', e.target.value)}
              options={[...LOCALE_OPTIONS]}
            />
          </div>

          <div className="space-y-2">
            <SelectField
              name="currencyCode"
              label="Mata Uang Utama"
              disabled={!canEdit}
              value={form.values.currencyCode ?? 'IDR'}
              error={form.errors.currencyCode}
              onChange={(e) => form.setValue('currencyCode', e.target.value)}
              options={[...CURRENCY_OPTIONS]}
            />
            <p className="flex items-start gap-1.5 text-xs text-ink-mute">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-mute" aria-hidden="true" />
              <span>
                Mata uang otomatis terkunci dan tidak dapat diubah setelah faktur atau pembayaran
                pertama tercatat demi menjaga akurasi pembukuan.
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-forest-200/80 bg-forest-50/45 px-4 py-3 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-forest-900">
              <Clock className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
              Pratinjau Waktu &amp; Tanggal Saat Ini
            </span>
            <span className="font-mono text-xs font-medium text-forest-900">
              {liveClockPreview}
            </span>
          </div>
        </div>
      </Panel>

      {/* Kartu 3: Kebijakan Operasional & Perpajakan */}
      <Panel
        title="Kebijakan Operasional & Perpajakan"
        description="Atur standar kontrol stok fisik serta kepatuhan perpajakan faktur."
        actions={<ShieldCheck className="h-4 w-4 text-forest-700" aria-hidden="true" />}
      >
        <div className="space-y-4">
          <div
            className={cn(
              'rounded-xl border p-4 transition-colors',
              form.values.blindStockOpname
                ? 'border-forest-700/35 bg-forest-50/35'
                : 'border-line bg-paper/35',
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <CheckboxField
                name="blindStockOpname"
                label="Aktifkan Blind Stock Opname"
                description="Menyembunyikan saldo sistem di sisi server saat staf menghitung stok fisik hingga hasil opname diajukan."
                disabled={!canEdit}
                checked={form.values.blindStockOpname}
                onChange={(e) => form.setValue('blindStockOpname', e.target.checked)}
              />
              <Badge tone={form.values.blindStockOpname ? 'forest' : 'neutral'}>
                {form.values.blindStockOpname ? 'Aktif' : 'Nonaktif'}
              </Badge>
            </div>
          </div>

          <div
            className={cn(
              'space-y-4 rounded-xl border p-4 transition-colors',
              form.values.isTaxRegistered
                ? 'border-forest-700/35 bg-forest-50/35'
                : 'border-line bg-paper/35',
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <CheckboxField
                name="isTaxRegistered"
                label="Terdaftar Pengusaha Kena Pajak (PKP)"
                description="Menampilkan nomor NPWP / NIK pada dokumen faktur, penagihan, dan ekspor e-Faktur."
                disabled={!canEdit}
                checked={form.values.isTaxRegistered}
                onChange={(e) => form.setValue('isTaxRegistered', e.target.checked)}
              />
              <Badge tone={form.values.isTaxRegistered ? 'forest' : 'neutral'}>
                {form.values.isTaxRegistered ? 'PKP Aktif' : 'Non-PKP'}
              </Badge>
            </div>

            {form.values.isTaxRegistered && (
              <div className="border-t border-line/70 pt-4">
                <TextField
                  name="taxRegistrationNo"
                  label="NPWP / NIK (15–16 digit)"
                  placeholder="01.234.567.8-901.000 atau 16 digit NIK"
                  hint={`Masukkan 15 digit NPWP lama atau 16 digit NPWP baru / NIK (${npwpDigitCount}/15–16 digit angka).`}
                  className="font-mono text-sm"
                  disabled={!canEdit}
                  value={form.values.taxRegistrationNo}
                  error={form.errors.taxRegistrationNo}
                  onChange={(e) => form.setValue('taxRegistrationNo', e.target.value)}
                  onBlur={() => {
                    const formatted = formatNpwpDisplay(form.values.taxRegistrationNo);
                    if (formatted !== form.values.taxRegistrationNo) {
                      form.setValue('taxRegistrationNo', formatted);
                    }
                    form.blur('taxRegistrationNo');
                  }}
                />
                <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-ink-mute">
                  <ReceiptText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Tanda baca titik/strip diformat otomatis saat keluar kolom.</span>
                </p>
              </div>
            )}
          </div>
        </div>
      </Panel>

      {/* Bar aksi simpan */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-5 py-4">
        {canEdit ? (
          <>
            <span className="text-[13px] text-ink-mute">
              {isDirty
                ? 'Terdapat perubahan yang belum disimpan.'
                : 'Semua pengaturan sudah tersimpan.'}
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              {isDirty && serverSnapshot && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={updateMutation.isPending}
                  onClick={() => form.reset(serverSnapshot)}
                >
                  Batalkan perubahan
                </Button>
              )}
              <Button
                type="submit"
                disabled={!isDirty}
                loading={updateMutation.isPending}
                loadingText="Menyimpan…"
              >
                Simpan perubahan
              </Button>
            </div>
          </>
        ) : (
          <p className="text-[13px] text-ink-mute">
            Anda dapat melihat pengaturan ini, tetapi tidak memiliki izin untuk mengubahnya.
          </p>
        )}
      </div>
    </form>
  );
}
