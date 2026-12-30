'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo } from 'react';
import type {
  ProductCategoryRow,
  TaxRateRow,
  UnitOfMeasureRow,
} from '@/components/catalogs/catalogs.types';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { CodeInput, CurrencyInput, Field, Input, Select } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { PRODUCT_CREATE_INITIAL, PRODUCT_KIND_OPTIONS } from './inventory.constants';
import { createProductSchema, type CreateProductValues } from './inventory.schemas';
import { ProductImageField } from './product-image-field';

export function ProductCreateForm({
  orgId,
  orgSlug,
  embedded = false,
  formId,
  hideFooter = false,
  onSubmittingChange,
  onSuccess,
  onCancel,
}: {
  orgId: string;
  orgSlug: string;
  embedded?: boolean;
  formId?: string;
  hideFooter?: boolean;
  onSubmittingChange?: (submitting: boolean) => void;
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/inventory/products`;
  const form = useZodForm(createProductSchema, PRODUCT_CREATE_INITIAL);

  const categoriesQuery = useQuery({
    queryKey: [...tenantQueryKey(orgId, null, 'catalog-categories'), 'product-form-options'],
    staleTime: 60_000,
    retry: false,
    queryFn: async () =>
      extractList<ProductCategoryRow>(
        (
          await apiRequest<ProductCategoryRow[]>(
            '/catalogs/product-categories?page=1&page_size=100',
            { organizationId: orgId },
          )
        ).data,
      ),
  });

  const uomQuery = useQuery({
    queryKey: [...tenantQueryKey(orgId, null, 'catalog-uoms'), 'product-form-options'],
    staleTime: 60_000,
    retry: false,
    queryFn: async () =>
      extractList<UnitOfMeasureRow>(
        (
          await apiRequest<UnitOfMeasureRow[]>('/catalogs/units-of-measure?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const taxRatesQuery = useQuery({
    queryKey: [...tenantQueryKey(orgId, null, 'catalog-tax-rates'), 'product-form-options'],
    staleTime: 60_000,
    retry: false,
    queryFn: async () =>
      extractList<TaxRateRow>(
        (
          await apiRequest<TaxRateRow[]>('/catalogs/tax-rates?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const categoryOptions = useMemo(
    () => [
      { value: '', label: 'Tanpa kategori' },
      ...(categoriesQuery.data ?? [])
        .filter((c) => c.is_active)
        .map((c) => ({
          value: c.id,
          label: `${c.code} — ${c.name}`,
        })),
    ],
    [categoriesQuery.data],
  );

  const uomItems = useMemo(() => uomQuery.data ?? [], [uomQuery.data]);

  const uomOptions = useMemo(
    () => [
      { value: '', label: 'Input satuan manual' },
      ...uomItems.map((u) => ({
        value: u.id,
        label: `${u.code} — ${u.name}`,
      })),
    ],
    [uomItems],
  );

  const taxRateOptions = useMemo(
    () => [
      { value: '', label: 'Tanpa pajak (Bebas pajak)' },
      ...(taxRatesQuery.data ?? [])
        .filter((t) => t.is_active)
        .map((t) => ({
          value: t.id,
          label: `${t.code} — ${t.name} (${Number(t.rate_percent)}% ${t.is_inclusive ? 'Inklusif' : 'Eksklusif'})`,
        })),
    ],
    [taxRatesQuery.data],
  );

  const mutation = useMutation({
    mutationFn: (v: CreateProductValues) => {
      const manualSku = v.sku.trim().toUpperCase();
      const variantSku = manualSku ? `${manualSku.slice(0, 60)}-STD` : undefined;
      return apiRequest('/products', {
        method: 'POST',
        organizationId: orgId,
        body: {
          category_id: v.category_id?.trim() || undefined,
          sku: manualSku || undefined,
          name: v.name.trim(),
          kind: v.kind,
          image_url: v.image_url?.trim() || undefined,
          track_batch: v.track_batch,
          track_expiry: v.track_expiry,
          variants: [
            {
              sku: variantSku,
              name: v.name.trim(),
              base_unit: v.base_unit.trim().toUpperCase(),
              unit_of_measure_id: v.unit_of_measure_id?.trim() || undefined,
              tax_rate_id: v.tax_rate_id?.trim() || undefined,
              sell_price: v.sell_price.trim(),
            },
          ],
        },
      });
    },
    onSuccess: () => {
      toast.success('Produk baru berhasil ditambahkan.');
      void queryClient.invalidateQueries({ queryKey: ['products', orgId] });
      if (onSuccess) {
        onSuccess();
      } else {
        router.push(backHref);
      }
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menambahkan produk.')),
  });

  useEffect(() => {
    onSubmittingChange?.(mutation.isPending);
    return () => onSubmittingChange?.(false);
  }, [mutation.isPending, onSubmittingChange]);

  const formBody = (
    <form
      id={formId}
      noValidate
      onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
      className="space-y-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="SKU (Opsional)"
          htmlFor="sku"
          error={form.errors.sku}
          hint="Kosongkan agar sistem membuat SKU otomatis dari jenis & nama produk."
        >
          <CodeInput
            id="sku"
            mode="upper"
            placeholder="Otomatis dari jenis & nama produk"
            invalid={Boolean(form.errors.sku)}
            value={form.values.sku}
            onValueChange={(v) => form.setValue('sku', v)}
            onBlur={() => form.blur('sku')}
          />
        </Field>
        <Field label="Jenis produk" htmlFor="kind">
          <Select
            placeholder="Pilih jenis produk…"
            id="kind"
            value={form.values.kind}
            onChange={(e) => form.setValue('kind', e.target.value as CreateProductValues['kind'])}
            options={PRODUCT_KIND_OPTIONS}
          />
        </Field>
      </div>

      <Field label="Nama produk" htmlFor="name" required error={form.errors.name}>
        <Input
          id="name"
          placeholder="Contoh: Royal Canin Hair & Skin 400g"
          invalid={Boolean(form.errors.name)}
          value={form.values.name}
          onChange={(e) => form.setValue('name', e.target.value)}
          onBlur={() => form.blur('name')}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Kategori produk (Opsional)" htmlFor="category_id">
          <Select
            id="category_id"
            placeholder="Tanpa kategori"
            value={form.values.category_id ?? ''}
            options={categoryOptions}
            loading={categoriesQuery.isLoading}
            onChange={(e) => form.setValue('category_id', e.target.value)}
          />
        </Field>
        <Field label="Tarif pajak (Opsional)" htmlFor="tax_rate_id">
          <Select
            id="tax_rate_id"
            placeholder="Tanpa pajak (Bebas pajak)"
            value={form.values.tax_rate_id ?? ''}
            options={taxRateOptions}
            loading={taxRatesQuery.isLoading}
            onChange={(e) => form.setValue('tax_rate_id', e.target.value)}
          />
        </Field>
      </div>

      <ProductImageField
        orgId={orgId}
        value={form.values.image_url ?? ''}
        productName={form.values.name}
        error={form.errors.image_url}
        onChange={(nextUrl) => form.setValue('image_url', nextUrl)}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Satuan ukuran (Katalog)" htmlFor="unit_of_measure_id">
          <Select
            id="unit_of_measure_id"
            placeholder="Pilih dari katalog satuan…"
            value={form.values.unit_of_measure_id ?? ''}
            options={uomOptions}
            loading={uomQuery.isLoading}
            onChange={(e) => {
              const selectedId = e.target.value;
              form.setValue('unit_of_measure_id', selectedId);
              const matched = uomItems.find((u) => u.id === selectedId);
              if (matched) {
                form.setValue('base_unit', matched.code);
              }
            }}
          />
        </Field>
        <Field label="Kode satuan dasar" htmlFor="base_unit" required error={form.errors.base_unit}>
          <Input
            id="base_unit"
            placeholder="PCS / TAB / ML / BOX"
            invalid={Boolean(form.errors.base_unit)}
            value={form.values.base_unit}
            onChange={(e) => {
              form.setValue('base_unit', e.target.value);
              const upper = e.target.value.trim().toUpperCase();
              const matched = uomItems.find((u) => u.code.toUpperCase() === upper);
              form.setValue('unit_of_measure_id', matched?.id ?? '');
            }}
            onBlur={() => form.blur('base_unit')}
          />
        </Field>
        <Field label="Harga jual (Rp)" htmlFor="sell_price" required error={form.errors.sell_price}>
          <CurrencyInput
            id="sell_price"
            placeholder="85000"
            invalid={Boolean(form.errors.sell_price)}
            value={form.values.sell_price}
            onValueChange={(v) => form.setValue('sell_price', v)}
            onBlur={() => form.blur('sell_price')}
          />
        </Field>
      </div>

      <div className="space-y-3 pt-1">
        <CheckboxField
          name="track_batch"
          label="Lacak nomor batch / lot"
          description="Wajibkan nomor batch saat penerimaan barang, dispensing obat, dan MAR."
          checked={form.values.track_batch}
          onChange={(e) => form.setValue('track_batch', e.target.checked)}
        />
        <CheckboxField
          name="track_expiry"
          label="Lacak tanggal kedaluwarsa"
          description="Aktifkan antrean prioritas FEFO dan blokir otomatis batch kedaluwarsa."
          checked={form.values.track_expiry}
          onChange={(e) => form.setValue('track_expiry', e.target.checked)}
        />
      </div>

      {!hideFooter && (
        <FormPageActions
          cancelHref={backHref}
          onCancel={onCancel}
          submitLabel="Simpan produk"
          loading={mutation.isPending}
        />
      )}
    </form>
  );

  if (embedded) return formBody;

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke Produk & Varian"
      title="Tambah produk & varian"
      description="Tambahkan produk ritel, obat hewan, atau bahan habis pakai ke katalog inventaris."
    >
      {formBody}
    </FormPageLayout>
  );
}
