'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { Alert } from '@/components/ui/feedback';
import {
  CheckboxField,
  CodeInput,
  CurrencyInput,
  DecimalUnitInput,
  FieldShell,
  SelectField,
  TextField,
} from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import {
  CATALOG_EDIT_POLICY_NOTICE,
  SERVICE_CATEGORY_OPTIONS,
  formatDecimalForEdit,
} from './catalogs.constants';
import { serviceCreateSchema } from './catalogs.schemas';
import type { ServiceCatalogRow, TaxRateRow } from './catalogs.types';

type ServiceCategoryValue = (typeof SERVICE_CATEGORY_OPTIONS)[number]['value'];

function toServiceCategory(raw?: string): ServiceCategoryValue {
  const valid = SERVICE_CATEGORY_OPTIONS.some((o) => o.value === raw);
  return (valid ? raw : 'CONSULTATION') as ServiceCategoryValue;
}

export function ServiceCreateForm({
  orgId,
  orgSlug,
  currencyCode,
  initialData,
  formId,
  embedded = false,
  onSuccess,
  onCancel,
  onPendingChange,
}: {
  orgId: string;
  orgSlug: string;
  currencyCode: string;
  initialData?: ServiceCatalogRow | null;
  formId?: string;
  embedded?: boolean;
  onSuccess?: () => void;
  onCancel?: () => void;
  onPendingChange?: (pending: boolean) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/catalogs/services`;
  const isEdit = Boolean(initialData);
  const displayCurrency = initialData?.currency_code || currencyCode;

  const form = useZodForm(serviceCreateSchema, {
    code: initialData?.code ?? '',
    name: initialData?.name ?? '',
    category: toServiceCategory(initialData?.category),
    durationMinutes: initialData?.duration_minutes ?? 30,
    defaultPrice: initialData ? formatDecimalForEdit(initialData.default_price) : '',
    taxRateId: initialData?.tax_rate_id ?? '',
    isActive: initialData?.is_active ?? true,
  });
  const [durationDraft, setDurationDraft] = useState(String(initialData?.duration_minutes ?? 30));

  const taxRatesQuery = useQuery({
    queryKey: [...tenantQueryKey(orgId, null, 'catalog-tax-rates'), 'service-form-options'],
    queryFn: async () => {
      const res = await apiRequest<TaxRateRow[]>('/catalogs/tax-rates?page=1&page_size=100', {
        organizationId: orgId,
      });
      return extractList<TaxRateRow>(res.data);
    },
    retry: false,
  });

  const taxRateOptions = useMemo(() => {
    const currentTaxRateId = initialData?.tax_rate_id ?? null;
    const visibleRates = (taxRatesQuery.data ?? []).filter(
      (t) => t.is_active || (Boolean(currentTaxRateId) && t.id === currentTaxRateId),
    );
    const options = [
      { value: '', label: 'Tanpa pajak (Bebas pajak)' },
      ...visibleRates.map((t) => ({
        value: t.id,
        label: `${t.code} — ${t.name} (${Number(t.rate_percent)}% ${t.is_inclusive ? 'Inklusif' : 'Eksklusif'})${t.is_active ? '' : ' [Nonaktif]'}`,
      })),
    ];
    if (
      !taxRatesQuery.isLoading &&
      currentTaxRateId &&
      !visibleRates.some((t) => t.id === currentTaxRateId)
    ) {
      const fallbackLabel = initialData?.tax_rate_code
        ? `${initialData.tax_rate_code}${initialData.tax_rate_name ? ` — ${initialData.tax_rate_name}` : ''}${initialData.tax_rate_percent ? ` (${Number(initialData.tax_rate_percent)}%)` : ''} [Nonaktif]`
        : 'Tarif pajak terhubung saat ini [Nonaktif]';
      options.push({ value: currentTaxRateId, label: fallbackLabel });
    }
    return options;
  }, [
    taxRatesQuery.data,
    taxRatesQuery.isLoading,
    initialData?.tax_rate_id,
    initialData?.tax_rate_code,
    initialData?.tax_rate_name,
    initialData?.tax_rate_percent,
  ]);

  const submitMutation = useMutation({
    mutationFn: (v: {
      code: string;
      name: string;
      category: string;
      durationMinutes: number;
      defaultPrice: string;
      taxRateId: string;
      isActive: boolean;
    }) => {
      const trimmedCode = v.code.trim();
      if (initialData) {
        return apiRequest(`/catalogs/services/${initialData.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          body: {
            ...(trimmedCode ? { code: trimmedCode } : {}),
            name: v.name,
            category: v.category,
            duration_minutes: v.durationMinutes,
            default_price: v.defaultPrice,
            tax_rate_id: v.taxRateId || null,
            is_active: v.isActive,
          },
        });
      }
      return apiRequest('/catalogs/services', {
        method: 'POST',
        organizationId: orgId,
        body: {
          ...(trimmedCode ? { code: trimmedCode } : {}),
          name: v.name,
          category: v.category,
          duration_minutes: v.durationMinutes,
          default_price: v.defaultPrice,
          currency_code: currencyCode,
          tax_rate_id: v.taxRateId || undefined,
        },
      });
    },
    onSuccess: () => {
      toast.success(
        isEdit ? 'Perubahan layanan berhasil disimpan.' : 'Layanan baru ditambahkan ke katalog.',
      );
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-services'),
      });
      if (onSuccess) {
        onSuccess();
      } else {
        router.push(backHref);
      }
    },
    onError: (err) =>
      toast.error(
        describeApiError(err, isEdit ? 'Gagal memperbarui layanan.' : 'Gagal menambahkan layanan.'),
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
        id="code"
        label="Kode layanan"
        optional={!isEdit}
        error={form.errors.code}
        hint={
          isEdit
            ? undefined
            : 'Kosongkan untuk membuat kode otomatis berformat LYN-XXX-001 dari nama layanan.'
        }
      >
        {(aria) => (
          <CodeInput
            mode="upper"
            id="code"
            name="code"
            placeholder={isEdit ? 'LYN-KNS-001' : 'Otomatis (mis. LYN-KNS-001)'}
            value={form.values.code}
            invalid={Boolean(form.errors.code)}
            onValueChange={(v) => form.setValue('code', v)}
            onBlur={() => form.blur('code')}
            {...aria}
          />
        )}
      </FieldShell>
      <TextField
        name="name"
        label="Nama layanan"
        placeholder="Konsultasi Dokter Hewan Umum"
        value={form.values.name}
        error={form.errors.name}
        onChange={(e) => form.setValue('name', e.target.value)}
        onBlur={() => form.blur('name')}
      />
      <SelectField
        placeholder="Pilih kategori…"
        name="category"
        label="Kategori"
        value={form.values.category}
        error={form.errors.category}
        onChange={(e) => form.setValue('category', toServiceCategory(e.target.value))}
        options={SERVICE_CATEGORY_OPTIONS}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <FieldShell
          id="durationMinutes"
          label="Durasi standar (menit)"
          error={form.errors.durationMinutes}
        >
          {(aria) => (
            <DecimalUnitInput
              id="durationMinutes"
              name="durationMinutes"
              unit="mnt"
              maxDecimals={0}
              placeholder="Masukkan durasi standar (menit)"
              value={durationDraft}
              invalid={Boolean(form.errors.durationMinutes)}
              onValueChange={(v) => {
                setDurationDraft(v);
                form.setValue('durationMinutes', v === '' ? 0 : Number(v));
              }}
              onBlur={() => form.blur('durationMinutes')}
              {...aria}
            />
          )}
        </FieldShell>
        <FieldShell
          id="defaultPrice"
          label={`Tarif standar (${displayCurrency})`}
          error={form.errors.defaultPrice}
        >
          {(aria) => (
            <CurrencyInput
              id="defaultPrice"
              name="defaultPrice"
              currencyPrefix={displayCurrency === 'IDR' ? 'Rp' : displayCurrency}
              placeholder="100000"
              value={form.values.defaultPrice}
              invalid={Boolean(form.errors.defaultPrice)}
              onValueChange={(v) => form.setValue('defaultPrice', v)}
              onBlur={() => form.blur('defaultPrice')}
              {...aria}
            />
          )}
        </FieldShell>
      </div>
      <SelectField
        name="taxRateId"
        label="Tarif pajak"
        optional
        placeholder="Tanpa pajak (Bebas pajak)"
        value={form.values.taxRateId}
        error={form.errors.taxRateId}
        options={taxRateOptions}
        loading={taxRatesQuery.isLoading}
        onChange={(e) => form.setValue('taxRateId', e.target.value)}
      />
      {isEdit && (
        <CheckboxField
          name="serviceActive"
          label="Layanan aktif"
          description="Nonaktifkan layanan jika tidak lagi ditawarkan tanpa menghapus riwayat transaksi."
          checked={form.values.isActive}
          onChange={(e) => form.setValue('isActive', e.target.checked)}
        />
      )}
      {!formId && (
        <FormPageActions
          cancelHref={backHref}
          onCancel={onCancel}
          submitLabel={isEdit ? 'Simpan perubahan' : 'Simpan layanan'}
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
      title={isEdit ? 'Ubah layanan' : 'Tambah layanan baru'}
      description="Tambahkan layanan baru beserta durasi, tarif standar, dan pajaknya."
    >
      {formBody}
    </FormPageLayout>
  );
}
