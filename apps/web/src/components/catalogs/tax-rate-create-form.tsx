'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calculator } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useMemo, useRef } from 'react';
import { Alert } from '@/components/ui/feedback';
import {
  CheckboxField,
  CodeInput,
  FieldShell,
  PercentInput,
  TextField,
} from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { CATALOG_EDIT_POLICY_NOTICE, formatDecimalForEdit } from './catalogs.constants';
import { taxRateCreateSchema } from './catalogs.schemas';
import type { TaxRateRow } from './catalogs.types';

const SAMPLE_PRICE = 100_000;

function formatRupiah(val: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.round(val));
}

export function TaxRateCreateForm({
  orgId,
  orgSlug,
  countryCode: countryCodeProp,
  initialData,
  formId,
  embedded = false,
  onSuccess,
  onCancel,
  onPendingChange,
}: {
  orgId: string;
  orgSlug: string;
  countryCode?: string;
  initialData?: TaxRateRow | null;
  formId?: string;
  embedded?: boolean;
  onSuccess?: () => void;
  onCancel?: () => void;
  onPendingChange?: (pending: boolean) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/catalogs/tax-rates`;
  const isEdit = Boolean(initialData);
  const countryTouchedRef = useRef(false);

  const orgQuery = useQuery({
    queryKey: ['settings', orgId, 'org-country'],
    enabled: !isEdit && !countryCodeProp,
    staleTime: 300_000,
    retry: false,
    queryFn: async () =>
      (
        await apiRequest<{ country_code?: string }>('/organizations/current', {
          organizationId: orgId,
        })
      ).data,
  });

  const resolvedOrgCountry = (
    countryCodeProp ||
    orgQuery.data?.country_code ||
    'ID'
  )
    .trim()
    .toUpperCase();

  const form = useZodForm(taxRateCreateSchema, {
    code: initialData?.code ?? '',
    name: initialData?.name ?? '',
    countryCode: initialData?.country_code ?? resolvedOrgCountry,
    ratePercent: initialData ? formatDecimalForEdit(initialData.rate_percent) : '',
    effectiveFrom: initialData?.effective_from ?? new Date().toISOString().slice(0, 10),
    effectiveUntil: initialData?.effective_until ?? '',
    isInclusive: initialData?.is_inclusive ?? false,
    isActive: initialData?.is_active ?? true,
  });
  const setFormValue = form.setValue;

  useEffect(() => {
    if (isEdit || countryTouchedRef.current) return;
    const nextCountry = (countryCodeProp || orgQuery.data?.country_code || '').trim().toUpperCase();
    if (nextCountry && nextCountry !== form.values.countryCode) {
      setFormValue('countryCode', nextCountry);
    }
  }, [isEdit, countryCodeProp, orgQuery.data?.country_code, form.values.countryCode, setFormValue]);

  const simulation = useMemo(() => {
    const rawRate = Number(form.values.ratePercent);
    const rate = Number.isFinite(rawRate) && rawRate >= 0 && rawRate <= 100 ? rawRate : 0;
    const exclTax = (SAMPLE_PRICE * rate) / 100;
    const exclTotal = SAMPLE_PRICE + exclTax;
    const inclBase = rate > 0 ? SAMPLE_PRICE / (1 + rate / 100) : SAMPLE_PRICE;
    const inclTax = SAMPLE_PRICE - inclBase;
    return { rate, exclTax, exclTotal, inclBase, inclTax };
  }, [form.values.ratePercent]);

  const submitMutation = useMutation({
    mutationFn: (v: {
      code: string;
      name: string;
      countryCode: string;
      ratePercent: string;
      effectiveFrom: string;
      effectiveUntil: string;
      isInclusive: boolean;
      isActive: boolean;
    }) => {
      const trimmedCode = v.code.trim();
      const trimmedCountry = v.countryCode.trim().toUpperCase();
      if (initialData) {
        return apiRequest(`/catalogs/tax-rates/${initialData.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          body: {
            ...(trimmedCode ? { code: trimmedCode } : {}),
            name: v.name,
            ...(trimmedCountry ? { country_code: trimmedCountry } : {}),
            rate_percent: v.ratePercent,
            effective_from: v.effectiveFrom,
            effective_until: v.effectiveUntil || null,
            is_inclusive: v.isInclusive,
            is_active: v.isActive,
          },
        });
      }
      return apiRequest('/catalogs/tax-rates', {
        method: 'POST',
        organizationId: orgId,
        body: {
          ...(trimmedCode ? { code: trimmedCode } : {}),
          name: v.name,
          country_code: trimmedCountry || resolvedOrgCountry || 'ID',
          rate_percent: v.ratePercent,
          effective_from: v.effectiveFrom,
          effective_until: v.effectiveUntil || undefined,
          is_inclusive: v.isInclusive,
        },
      });
    },
    onSuccess: () => {
      toast.success(
        isEdit
          ? 'Perubahan tarif pajak disimpan.'
          : 'Tarif pajak bertanggal efektif ditambahkan.',
      );
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-tax-rates'),
      });
      if (onSuccess) {
        onSuccess();
      } else {
        router.push(backHref);
      }
    },
    onError: (err) =>
      toast.error(
        describeApiError(
          err,
          isEdit ? 'Gagal memperbarui tarif pajak.' : 'Gagal menambahkan tarif pajak.',
        ),
      ),
  });

  useEffect(() => {
    onPendingChange?.(submitMutation.isPending);
  }, [submitMutation.isPending, onPendingChange]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = form.validate();
    if (parsed) submitMutation.mutate(parsed);
  }

  const formBody = (
    <form id={formId} noValidate onSubmit={handleSubmit} className="space-y-4">
      {isEdit && <Alert tone="info">{CATALOG_EDIT_POLICY_NOTICE.pricing}</Alert>}
      <FieldShell
        id="taxCode"
        label="Kode pajak"
        optional={!isEdit}
        error={form.errors.code}
        hint={
          isEdit
            ? undefined
            : 'Kosongkan untuk kode otomatis berformat PJK-XXX-001 dari nama pajak.'
        }
      >
        {(aria) => (
          <CodeInput
            mode="upper"
            id="taxCode"
            name="taxCode"
            placeholder={isEdit ? 'PPN_11' : 'Otomatis (mis. PJK-PPN-001)'}
            value={form.values.code}
            invalid={Boolean(form.errors.code)}
            onValueChange={(v) => form.setValue('code', v)}
            onBlur={() => form.blur('code')}
            {...aria}
          />
        )}
      </FieldShell>
      <TextField
        name="taxName"
        label="Nama pajak"
        placeholder="PPN 11%"
        value={form.values.name}
        error={form.errors.name}
        onChange={(e) => form.setValue('name', e.target.value)}
        onBlur={() => form.blur('name')}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <FieldShell
          id="ratePercent"
          label="Persentase (%)"
          error={form.errors.ratePercent}
          hint="Nilai antara 0 hingga 100%."
        >
          {(aria) => (
            <PercentInput
              id="ratePercent"
              name="ratePercent"
              placeholder="11.00"
              value={form.values.ratePercent}
              invalid={Boolean(form.errors.ratePercent)}
              onValueChange={(v) => form.setValue('ratePercent', v)}
              onBlur={() => form.blur('ratePercent')}
              {...aria}
            />
          )}
        </FieldShell>
        <FieldShell
          id="countryCode"
          label="Kode negara"
          optional
          error={form.errors.countryCode}
        >
          {(aria) => (
            <CodeInput
              mode="upper"
              id="countryCode"
              name="countryCode"
              maxLength={8}
              placeholder="ID"
              value={form.values.countryCode}
              invalid={Boolean(form.errors.countryCode)}
              onValueChange={(v) => {
                countryTouchedRef.current = true;
                form.setValue('countryCode', v);
              }}
              onBlur={() => form.blur('countryCode')}
              {...aria}
            />
          )}
        </FieldShell>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          name="effectiveFrom"
          label="Berlaku mulai"
          type="date"
          value={form.values.effectiveFrom}
          error={form.errors.effectiveFrom}
          onChange={(e) => form.setValue('effectiveFrom', e.target.value)}
          onBlur={() => form.blur('effectiveFrom')}
        />
        <TextField
          name="effectiveUntil"
          label="Berlaku sampai"
          optional
          type="date"
          value={form.values.effectiveUntil}
          error={form.errors.effectiveUntil}
          onChange={(e) => form.setValue('effectiveUntil', e.target.value)}
          onBlur={() => form.blur('effectiveUntil')}
        />
      </div>
      <CheckboxField
        name="taxInclusive"
        label="Harga layanan/produk sudah termasuk pajak (inklusif)"
        checked={form.values.isInclusive}
        onChange={(e) => form.setValue('isInclusive', e.target.checked)}
      />

      <div className="rounded-xl border border-line bg-paper/60 p-3.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-forest-800">
          <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Simulasi Perhitungan Pajak (Harga Katalog {formatRupiah(SAMPLE_PRICE)})</span>
        </div>
        <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
          <div
            className={`rounded-lg border p-2.5 text-xs transition-colors ${
              !form.values.isInclusive
                ? 'border-forest-700 bg-white shadow-xs ring-1 ring-forest-700/15'
                : 'border-line bg-white/60 text-ink-soft'
            }`}
          >
            <p className="font-semibold text-ink">
              Eksklusif {!form.values.isInclusive ? '(Dipilih)' : ''}
            </p>
            <div className="mt-1.5 space-y-0.5 tabular-nums">
              <div className="flex justify-between">
                <span>DPP:</span>
                <span className="font-mono">{formatRupiah(SAMPLE_PRICE)}</span>
              </div>
              <div className="flex justify-between">
                <span>Pajak ({simulation.rate}%):</span>
                <span className="font-mono">+ {formatRupiah(simulation.exclTax)}</span>
              </div>
              <div className="flex justify-between border-t border-line pt-1 font-semibold text-ink">
                <span>Total Bayar:</span>
                <span className="font-mono">{formatRupiah(simulation.exclTotal)}</span>
              </div>
            </div>
          </div>
          <div
            className={`rounded-lg border p-2.5 text-xs transition-colors ${
              form.values.isInclusive
                ? 'border-forest-700 bg-white shadow-xs ring-1 ring-forest-700/15'
                : 'border-line bg-white/60 text-ink-soft'
            }`}
          >
            <p className="font-semibold text-ink">
              Inklusif {form.values.isInclusive ? '(Dipilih)' : ''}
            </p>
            <div className="mt-1.5 space-y-0.5 tabular-nums">
              <div className="flex justify-between">
                <span>DPP:</span>
                <span className="font-mono">{formatRupiah(simulation.inclBase)}</span>
              </div>
              <div className="flex justify-between">
                <span>Pajak ({simulation.rate}%):</span>
                <span className="font-mono">{formatRupiah(simulation.inclTax)}</span>
              </div>
              <div className="flex justify-between border-t border-line pt-1 font-semibold text-ink">
                <span>Total Bayar:</span>
                <span className="font-mono">{formatRupiah(SAMPLE_PRICE)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {isEdit && (
        <CheckboxField
          name="taxActive"
          label="Tarif pajak aktif"
          description="Nonaktifkan tarif pajak lama agar tidak lagi dipilih untuk layanan atau produk baru."
          checked={form.values.isActive}
          onChange={(e) => form.setValue('isActive', e.target.checked)}
        />
      )}
      {!formId && (
        <FormPageActions
          cancelHref={backHref}
          onCancel={onCancel}
          submitLabel={isEdit ? 'Simpan perubahan' : 'Simpan tarif pajak'}
          loading={submitMutation.isPending}
        />
      )}
    </form>
  );

  if (embedded) return formBody;

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke katalog master"
      title={isEdit ? 'Ubah tarif pajak' : 'Tambah tarif pajak'}
      description="Tarif pajak lama tetap tersimpan agar riwayat faktur sebelumnya selalu akurat."
    >
      {formBody}
    </FormPageLayout>
  );
}
