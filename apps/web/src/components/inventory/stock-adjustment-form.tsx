'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { Field, Input, Select } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { STOCK_ADJUSTMENT_INITIAL, STOCK_MOVEMENT_TYPE_OPTIONS } from './inventory.constants';
import { stockAdjustmentSchema, type StockAdjustmentValues } from './inventory.schemas';
import type { ProductItem, WarehouseItem } from './inventory.types';

export function StockAdjustmentForm({
  orgId,
  orgSlug,
  branchId,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/inventory`;
  const form = useZodForm(stockAdjustmentSchema, STOCK_ADJUSTMENT_INITIAL);

  const warehousesQuery = useQuery({
    queryKey: ['inventory', orgId, branchId ?? 'all', 'warehouses'],
    queryFn: async () =>
      (await apiRequest<{ items: WarehouseItem[] }>('/warehouses', { organizationId: orgId })).data
        .items,
  });

  const branchWarehouses = (() => {
    const all = warehousesQuery.data ?? [];
    if (!branchId) return all;
    const matched = all.filter((w) => !w.branch_id || w.branch_id === branchId);
    return matched.length > 0 ? matched : all;
  })();

  const productsQuery = useQuery({
    queryKey: ['products', orgId],
    queryFn: async () =>
      (await apiRequest<{ items: ProductItem[] }>('/products', { organizationId: orgId })).data
        .items,
  });

  const mutation = useMutation({
    mutationFn: (v: StockAdjustmentValues) =>
      apiRequest('/inventory/adjustments', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        idempotencyKey: `adj-${v.warehouse_id}-${v.product_variant_id}-${Date.now()}`,
        body: v,
      }),
    onSuccess: () => {
      toast.success('Perubahan stok berhasil dicatat.');
      void queryClient.invalidateQueries({ queryKey: ['inventory', orgId] });
      router.push(backHref);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mencatat penyesuaian stok.')),
  });

  const allVariants = (productsQuery.data ?? []).flatMap((p) =>
    p.variants.map((v) => ({ id: v.id, label: `${p.name} — ${v.name} (${v.sku})` })),
  );

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke inventaris"
      title="Penyesuaian / saldo awal stok"
      description="Setiap perubahan stok akan tercatat rapi dalam riwayat mutasi cabang."
    >
      <form
        noValidate
        onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
        className="space-y-4"
      >
        <Field label="Gudang" htmlFor="adj-wh" required error={form.errors.warehouse_id}>
          <Select
            placeholder="Pilih gudang..."
            id="adj-wh"
            invalid={Boolean(form.errors.warehouse_id)}
            value={form.values.warehouse_id}
            onChange={(e) => form.setValue('warehouse_id', e.target.value)}
          >
            <option value="">Pilih gudang...</option>
            {branchWarehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.code})
              </option>
            ))}
          </Select>
        </Field>

        <Field
          label="Varian produk"
          htmlFor="adj-var"
          required
          error={form.errors.product_variant_id}
        >
          <Select
            placeholder="Pilih varian produk..."
            id="adj-var"
            invalid={Boolean(form.errors.product_variant_id)}
            value={form.values.product_variant_id}
            onChange={(e) => form.setValue('product_variant_id', e.target.value)}
          >
            <option value="">Pilih varian produk...</option>
            {allVariants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </Select>
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Jenis pergerakan" htmlFor="adj-type">
            <Select
              placeholder="Pilih jenis pergerakan…"
              id="adj-type"
              value={form.values.movement_type}
              onChange={(e) =>
                form.setValue(
                  'movement_type',
                  e.target.value as StockAdjustmentValues['movement_type'],
                )
              }
              options={STOCK_MOVEMENT_TYPE_OPTIONS}
            />
          </Field>
          <Field
            label="Selisih jumlah (+/-)"
            htmlFor="adj-qty"
            required
            error={form.errors.quantity_delta}
          >
            <Input
              id="adj-qty"
              placeholder="Contoh: 25 atau -2"
              invalid={Boolean(form.errors.quantity_delta)}
              value={form.values.quantity_delta}
              onChange={(e) => form.setValue('quantity_delta', e.target.value)}
            />
          </Field>
        </div>

        <Field label="Alasan" htmlFor="adj-reason" required error={form.errors.reason}>
          <Input
            id="adj-reason"
            placeholder="Contoh: Input stok awal rak apotek"
            invalid={Boolean(form.errors.reason)}
            value={form.values.reason}
            onChange={(e) => form.setValue('reason', e.target.value)}
          />
        </Field>

        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan penyesuaian"
          loading={mutation.isPending}
        />
      </form>
    </FormPageLayout>
  );
}
