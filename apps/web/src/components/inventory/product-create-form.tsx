'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { Field, Input, Select } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { PRODUCT_CREATE_INITIAL, PRODUCT_KIND_OPTIONS } from './inventory.constants';
import { createProductSchema, type CreateProductValues } from './inventory.schemas';
import { ProductImageField } from './product-image-field';

export function ProductCreateForm({ orgId, orgSlug }: { orgId: string; orgSlug: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/inventory`;
  const form = useZodForm(createProductSchema, PRODUCT_CREATE_INITIAL);

  const mutation = useMutation({
    mutationFn: (v: CreateProductValues) =>
      apiRequest('/products', {
        method: 'POST',
        organizationId: orgId,
        body: {
          sku: v.sku.trim().toUpperCase(),
          name: v.name.trim(),
          kind: v.kind,
          image_url: v.image_url?.trim() || undefined,
          track_batch: v.track_batch,
          track_expiry: v.track_expiry,
          variants: [
            {
              sku: `${v.sku.trim().toUpperCase()}-STD`,
              name: v.name.trim(),
              base_unit: v.base_unit.trim().toUpperCase(),
              sell_price: v.sell_price.trim(),
            },
          ],
        },
      }),
    onSuccess: () => {
      toast.success('Produk baru berhasil ditambahkan.');
      void queryClient.invalidateQueries({ queryKey: ['products', orgId] });
      router.push(backHref);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menambahkan produk.')),
  });

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke inventaris"
      title="Tambah produk & varian"
      description="Tambahkan produk ritel, obat hewan, atau bahan habis pakai ke katalog inventaris."
    >
      <form
        noValidate
        onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
        className="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="SKU" htmlFor="p-sku" required error={form.errors.sku}>
            <Input
              id="p-sku"
              placeholder="RC-HAIR-400"
              invalid={Boolean(form.errors.sku)}
              value={form.values.sku}
              onChange={(e) => form.setValue('sku', e.target.value)}
            />
          </Field>
          <Field label="Jenis produk" htmlFor="p-kind">
            <Select
              placeholder="Pilih jenis produk…"
              id="p-kind"
              value={form.values.kind}
              onChange={(e) => form.setValue('kind', e.target.value as CreateProductValues['kind'])}
              options={PRODUCT_KIND_OPTIONS}
            />
          </Field>
        </div>

        <Field label="Nama produk" htmlFor="p-name" required error={form.errors.name}>
          <Input
            id="p-name"
            placeholder="Contoh: Royal Canin Hair & Skin 400g"
            invalid={Boolean(form.errors.name)}
            value={form.values.name}
            onChange={(e) => form.setValue('name', e.target.value)}
          />
        </Field>

        <ProductImageField
          orgId={orgId}
          value={form.values.image_url ?? ''}
          productName={form.values.name}
          error={form.errors.image_url}
          onChange={(nextUrl) => form.setValue('image_url', nextUrl)}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Satuan dasar" htmlFor="p-unit" required error={form.errors.base_unit}>
            <Input
              id="p-unit"
              placeholder="PCS / TAB / ML / BOX"
              invalid={Boolean(form.errors.base_unit)}
              value={form.values.base_unit}
              onChange={(e) => form.setValue('base_unit', e.target.value)}
            />
          </Field>
          <Field label="Harga jual (Rp)" htmlFor="p-price" required error={form.errors.sell_price}>
            <Input
              id="p-price"
              placeholder="85000"
              invalid={Boolean(form.errors.sell_price)}
              value={form.values.sell_price}
              onChange={(e) => form.setValue('sell_price', e.target.value)}
            />
          </Field>
        </div>

        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={form.values.track_batch}
              onChange={(e) => form.setValue('track_batch', e.target.checked)}
              className="h-4 w-4 rounded border-line text-forest-700"
            />
            Lacak nomor batch / lot
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={form.values.track_expiry}
              onChange={(e) => form.setValue('track_expiry', e.target.checked)}
              className="h-4 w-4 rounded border-line text-forest-700"
            />
            Lacak tanggal kedaluwarsa
          </label>
        </div>

        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan produk"
          loading={mutation.isPending}
        />
      </form>
    </FormPageLayout>
  );
}
