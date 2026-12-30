'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { DecimalUnitInput, Field, Input, Select } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { STOCK_ADJUSTMENT_INITIAL, STOCK_MOVEMENT_TYPE_OPTIONS } from './inventory.constants';
import { stockAdjustmentSchema, type StockAdjustmentValues } from './inventory.schemas';
import type {
  ProductItem,
  StockAdjustmentPreset,
  StockBalanceItem,
  WarehouseItem,
} from './inventory.types';
import { computeVariantStockSummary } from './inventory.utils';

function buildInitialAdjustmentValues(
  preset?: StockAdjustmentPreset | null,
): StockAdjustmentValues {
  const hasRowTarget = Boolean(preset?.warehouseId && preset?.productVariantId);
  return {
    ...STOCK_ADJUSTMENT_INITIAL,
    warehouse_id: preset?.warehouseId ?? '',
    product_variant_id: preset?.productVariantId ?? '',
    batch_id: preset?.batchId ?? '',
    movement_type: hasRowTarget ? 'ADJUSTMENT' : 'OPENING',
  };
}

export function StockAdjustmentForm({
  orgId,
  orgSlug,
  branchId,
  initialPreset,
  embedded = false,
  formId,
  hideFooter = false,
  onSubmittingChange,
  onSuccess,
  onCancel,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  initialPreset?: StockAdjustmentPreset | null;
  embedded?: boolean;
  formId?: string;
  hideFooter?: boolean;
  onSubmittingChange?: (submitting: boolean) => void;
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/inventory/stock`;
  const form = useZodForm(stockAdjustmentSchema, buildInitialAdjustmentValues(initialPreset));
  const [ruleError, setRuleError] = useState<string | null>(null);

  useEffect(() => {
    setRuleError(null);
    form.reset(buildInitialAdjustmentValues(initialPreset));
  }, [
    initialPreset?.warehouseId,
    initialPreset?.productVariantId,
    initialPreset?.batchId,
    form.reset,
  ]);

  const warehousesQuery = useQuery({
    queryKey: ['inventory', orgId, 'warehouses', 'adj-lookup', branchId ?? 'all'],
    queryFn: async () =>
      extractList<WarehouseItem>(
        (
          await apiRequest<unknown>(
            branchId
              ? '/warehouses?branch_id=ACTIVE&page=1&page_size=100'
              : '/warehouses?page=1&page_size=100',
            {
              organizationId: orgId,
              branchId,
            },
          )
        ).data,
      ),
  });

  const branchWarehouses = useMemo(() => {
    const all = warehousesQuery.data ?? [];
    if (!branchId) return all.filter((w) => w.is_active !== false);
    return all.filter((w) => (!w.branch_id || w.branch_id === branchId) && w.is_active !== false);
  }, [warehousesQuery.data, branchId]);

  const productsQuery = useQuery({
    queryKey: ['products', orgId, 'adj-lookup'],
    queryFn: async () =>
      extractList<ProductItem>(
        (
          await apiRequest<unknown>('/products?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const selectedProductMeta = useMemo(() => {
    for (const p of productsQuery.data ?? []) {
      const found = p.variants.find((v) => v.id === form.values.product_variant_id);
      if (found) {
        return {
          productName: p.name,
          variantName: found.name,
          baseUnit: found.base_unit,
          trackBatch: p.track_batch,
          trackExpiry: p.track_expiry,
        };
      }
    }
    return null;
  }, [productsQuery.data, form.values.product_variant_id]);

  const liveBalanceQuery = useQuery({
    queryKey: [
      'inventory',
      orgId,
      'balances',
      'adj-live',
      form.values.warehouse_id,
      form.values.product_variant_id,
    ],
    enabled: Boolean(form.values.warehouse_id && form.values.product_variant_id),
    queryFn: async () =>
      extractList<StockBalanceItem>(
        (
          await apiRequest<unknown>(
            `/inventory/balances?warehouse_id=${form.values.warehouse_id}&product_variant_id=${form.values.product_variant_id}&page=1&page_size=100`,
            { organizationId: orgId },
          )
        ).data,
      ),
  });

  const stockSummary = useMemo(
    () =>
      computeVariantStockSummary(
        liveBalanceQuery.data ?? [],
        form.values.warehouse_id,
        form.values.product_variant_id,
        form.values.batch_id || null,
      ),
    [
      liveBalanceQuery.data,
      form.values.warehouse_id,
      form.values.product_variant_id,
      form.values.batch_id,
    ],
  );

  const requiresBatch = Boolean(
    selectedProductMeta && (selectedProductMeta.trackBatch || selectedProductMeta.trackExpiry),
  );

  const mutation = useMutation({
    mutationFn: (v: StockAdjustmentValues) =>
      apiRequest('/inventory/adjustments', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        idempotencyKey: `adj-${v.warehouse_id}-${v.product_variant_id}-${Date.now()}`,
        body: {
          warehouse_id: v.warehouse_id,
          product_variant_id: v.product_variant_id,
          batch_id: v.batch_id || undefined,
          movement_type: v.movement_type,
          quantity_delta: v.quantity_delta.trim(),
          reason: v.reason.trim(),
        },
      }),
    onSuccess: () => {
      toast.success('Perubahan stok berhasil dicatat.');
      setRuleError(null);
      form.reset(STOCK_ADJUSTMENT_INITIAL);
      void queryClient.invalidateQueries({ queryKey: ['inventory', orgId] });
      if (onSuccess) {
        onSuccess();
      } else {
        router.push(backHref);
      }
    },
    onError: (err) => {
      const msg = describeApiError(err, 'Gagal mencatat penyesuaian stok.');
      setRuleError(msg);
      toast.error(msg);
    },
  });

  useEffect(() => {
    onSubmittingChange?.(mutation.isPending);
    return () => onSubmittingChange?.(false);
  }, [mutation.isPending, onSubmittingChange]);

  const allVariants = useMemo(
    () =>
      (productsQuery.data ?? []).flatMap((p) =>
        p.variants.map((v) => ({
          id: v.id,
          label: `${p.name} — ${v.name} (${v.sku})`,
        })),
      ),
    [productsQuery.data],
  );

  const deltaNum = Number(form.values.quantity_delta);
  const openingNegativeWarning =
    form.values.movement_type === 'OPENING' &&
    form.values.quantity_delta.trim() !== '' &&
    Number.isFinite(deltaNum) &&
    deltaNum <= 0;
  const wastagePositiveWarning =
    form.values.movement_type === 'WASTAGE' &&
    form.values.quantity_delta.trim() !== '' &&
    Number.isFinite(deltaNum) &&
    deltaNum >= 0;
  const negativeExceedsStock =
    Boolean(form.values.warehouse_id && form.values.product_variant_id) &&
    !liveBalanceQuery.isLoading &&
    Number.isFinite(deltaNum) &&
    deltaNum < 0 &&
    Math.abs(deltaNum) > stockSummary.available;

  function onValidatedSubmit(v: StockAdjustmentValues) {
    setRuleError(null);
    const num = Number(v.quantity_delta);
    if (v.movement_type === 'OPENING' && num <= 0) {
      setRuleError('Saldo awal harus bernilai positif lebih dari 0.');
      return;
    }
    if (v.movement_type === 'WASTAGE' && num >= 0) {
      setRuleError('Mutasi kehilangan/rusak (WASTAGE) wajib menggunakan angka negatif.');
      return;
    }
    if (requiresBatch && !v.batch_id) {
      setRuleError(
        `Produk "${selectedProductMeta?.productName}" melacak nomor batch/kedaluwarsa. Pilih nomor batch terlebih dahulu.`,
      );
      return;
    }
    if (!liveBalanceQuery.isLoading && num < 0 && Math.abs(num) > stockSummary.available) {
      setRuleError(
        `Pengurangan (${Math.abs(num)}) melebihi stok tersedia saat ini (${stockSummary.available}).`,
      );
      return;
    }
    mutation.mutate(v);
  }

  const formBody = (
    <form
      id={formId}
      noValidate
      onSubmit={form.handleSubmit(onValidatedSubmit)}
      className="space-y-4"
    >
      {ruleError && <Alert tone="danger">{ruleError}</Alert>}

      {!warehousesQuery.isLoading && branchWarehouses.length === 0 && (
        <Alert tone="warn">
          Belum ada gudang aktif pada cabang ini atau gudang pusat. Tambahkan gudang terlebih
          dahulu pada menu Daftar Gudang sebelum mencatat penyesuaian stok.
        </Alert>
      )}

      <Field label="Gudang" htmlFor="warehouse_id" required error={form.errors.warehouse_id}>
        <Select
          placeholder="Pilih gudang..."
          id="warehouse_id"
          invalid={Boolean(form.errors.warehouse_id)}
          value={form.values.warehouse_id}
          onChange={(e) => {
            setRuleError(null);
            form.setValue('warehouse_id', e.target.value);
            form.setValue('batch_id', '');
          }}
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
        htmlFor="product_variant_id"
        required
        error={form.errors.product_variant_id}
      >
        <Select
          placeholder="Pilih varian produk..."
          id="product_variant_id"
          invalid={Boolean(form.errors.product_variant_id)}
          value={form.values.product_variant_id}
          onChange={(e) => {
            setRuleError(null);
            form.setValue('product_variant_id', e.target.value);
            form.setValue('batch_id', '');
          }}
        >
          <option value="">Pilih varian produk...</option>
          {allVariants.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
            </option>
          ))}
        </Select>
      </Field>

      {form.values.warehouse_id && form.values.product_variant_id && (
        <div className="space-y-3 rounded-xl border border-line bg-paper/45 p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-ink">Saldo Stok Saat Ini</p>
              <p className="text-[11px] text-ink-mute">
                {form.values.batch_id
                  ? 'Saldo khusus pada nomor batch terpilih'
                  : 'Saldo non-batch pada gudang terpilih'}
              </p>
            </div>
            {liveBalanceQuery.isLoading ? (
              <span className="text-ink-mute">Memuat saldo…</span>
            ) : (
              <div className="flex items-center gap-2">
                <Badge tone={stockSummary.available > 0 ? 'forest' : 'neutral'}>
                  Tersedia: {stockSummary.available}{' '}
                  {stockSummary.baseUnit || selectedProductMeta?.baseUnit || ''}
                </Badge>
                {stockSummary.reserved > 0 && (
                  <Badge tone="ochre">Direservasi: {stockSummary.reserved}</Badge>
                )}
              </div>
            )}
          </div>

          {(requiresBatch || stockSummary.batches.length > 0) && (
            <Field
              label={requiresBatch ? 'Nomor Batch / Lot' : 'Nomor Batch (Opsional)'}
              htmlFor="adj-batch"
              required={requiresBatch}
              hint={
                requiresBatch && stockSummary.batches.length === 0
                  ? 'Belum ada batch terdaftar di gudang ini. Terima barang melalui Purchase Order (GRN) terlebih dahulu untuk mendaftarkan batch & tanggal kedaluwarsa.'
                  : undefined
              }
            >
              <Select
                id="adj-batch"
                value={form.values.batch_id}
                options={[
                  ...(requiresBatch ? [] : [{ value: '', label: 'Stok non-batch' }]),
                  ...stockSummary.batches.map((b) => ({
                    value: b.batchId,
                    label: `${b.batchNumber}${b.expiresAt ? ` (Exp: ${b.expiresAt})` : ''} — Tersedia: ${b.available}`,
                  })),
                ]}
                placeholder={
                  stockSummary.batches.length === 0
                    ? 'Belum ada batch pada gudang ini'
                    : 'Pilih nomor batch…'
                }
                onChange={(e) => {
                  setRuleError(null);
                  form.setValue('batch_id', e.target.value);
                }}
              />
            </Field>
          )}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Jenis pergerakan" htmlFor="movement_type">
          <Select
            placeholder="Pilih jenis pergerakan…"
            id="movement_type"
            value={form.values.movement_type}
            onChange={(e) => {
              setRuleError(null);
              form.setValue(
                'movement_type',
                e.target.value as StockAdjustmentValues['movement_type'],
              );
            }}
            options={STOCK_MOVEMENT_TYPE_OPTIONS}
          />
        </Field>
        <Field
          label="Selisih jumlah (+/-)"
          htmlFor="quantity_delta"
          required
          error={
            form.errors.quantity_delta ??
            (openingNegativeWarning
              ? 'Saldo awal harus positif (> 0).'
              : wastagePositiveWarning
                ? 'Mutasi rusak/susut (WASTAGE) wajib negatif (< 0).'
                : negativeExceedsStock
                  ? `Pengurangan melebihi stok tersedia (${stockSummary.available}).`
                  : undefined)
          }
          hint={
            form.values.movement_type === 'OPENING'
              ? 'Saldo awal hanya dapat dicatat sekali dengan angka positif.'
              : form.values.movement_type === 'WASTAGE'
                ? 'Mutasi rusak/susut wajib menggunakan angka negatif (mis. -2).'
                : 'Gunakan angka positif untuk menambah dan negatif (mis. -2) untuk mengurangi.'
          }
        >
          <DecimalUnitInput
            id="quantity_delta"
            allowNegative
            maxDecimals={4}
            unit={stockSummary.baseUnit || selectedProductMeta?.baseUnit || undefined}
            placeholder={
              form.values.movement_type === 'OPENING'
                ? 'Contoh: 25'
                : form.values.movement_type === 'WASTAGE'
                  ? 'Contoh: -2'
                  : 'Contoh: 10 atau -2'
            }
            invalid={
              Boolean(form.errors.quantity_delta) ||
              openingNegativeWarning ||
              wastagePositiveWarning ||
              negativeExceedsStock
            }
            value={form.values.quantity_delta}
            onValueChange={(v) => {
              setRuleError(null);
              form.setValue('quantity_delta', v);
            }}
            onBlur={() => form.blur('quantity_delta')}
          />
        </Field>
      </div>

      <Field label="Alasan" htmlFor="reason" required error={form.errors.reason}>
        <Input
          id="reason"
          placeholder="Contoh: Input stok awal rak apotek"
          invalid={Boolean(form.errors.reason)}
          value={form.values.reason}
          onChange={(e) => form.setValue('reason', e.target.value)}
          onBlur={() => form.blur('reason')}
        />
      </Field>

      {!hideFooter && (
        <FormPageActions
          cancelHref={backHref}
          onCancel={onCancel}
          submitLabel="Simpan penyesuaian"
          loading={mutation.isPending}
        />
      )}
    </form>
  );

  if (embedded) return formBody;

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke Saldo Stok"
      title="Penyesuaian / saldo awal stok"
      description="Setiap perubahan stok akan tercatat rapi dalam riwayat mutasi cabang."
    >
      {formBody}
    </FormPageLayout>
  );
}
