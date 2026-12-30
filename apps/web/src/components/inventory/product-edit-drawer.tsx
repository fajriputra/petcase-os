'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  ProductCategoryRow,
  TaxRateRow,
  UnitOfMeasureRow,
} from '@/components/catalogs/catalogs.types';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatMoney } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { PRODUCT_KIND_OPTIONS } from './inventory.constants';
import { updateProductSchema, type UpdateProductValues } from './inventory.schemas';
import type { ProductItem, ProductVariantItem } from './inventory.types';
import { ProductImageField } from './product-image-field';

const DEC_MONEY = /^\d+(\.\d{1,4})?$/;

const EMPTY_PRODUCT_VALUES: UpdateProductValues = {
  sku: '',
  name: '',
  kind: 'RETAIL',
  category_id: '',
  description: '',
  image_url: '',
  track_batch: false,
  track_expiry: false,
  is_active: true,
};

interface VariantDraftState {
  sku: string;
  name: string;
  unit_of_measure_id: string;
  base_unit: string;
  tax_rate_id: string;
  sell_price: string;
  barcode: string;
  is_active: boolean;
}

const EMPTY_VARIANT_DRAFT: VariantDraftState = {
  sku: '',
  name: '',
  unit_of_measure_id: '',
  base_unit: 'PCS',
  tax_rate_id: '',
  sell_price: '0',
  barcode: '',
  is_active: true,
};

export function ProductEditDrawer({
  open,
  orgId,
  product,
  onClose,
}: {
  open: boolean;
  orgId: string;
  product: ProductItem | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [apiError, setApiError] = useState<string | null>(null);
  const [variants, setVariants] = useState<ProductVariantItem[]>([]);
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [variantDraft, setVariantDraft] = useState<VariantDraftState>(EMPTY_VARIANT_DRAFT);
  const [addingVariant, setAddingVariant] = useState(false);
  const [newVariantDraft, setNewVariantDraft] = useState<VariantDraftState>(EMPTY_VARIANT_DRAFT);
  const [variantError, setVariantError] = useState<string | null>(null);
  const [deletingVariant, setDeletingVariant] = useState<ProductVariantItem | null>(null);

  const form = useZodForm(updateProductSchema, EMPTY_PRODUCT_VALUES);
  const resetForm = form.reset;

  const categoriesQuery = useQuery({
    queryKey: [...tenantQueryKey(orgId, null, 'catalog-categories'), 'product-edit-options'],
    enabled: open,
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
    queryKey: [...tenantQueryKey(orgId, null, 'catalog-uoms'), 'product-edit-options'],
    enabled: open,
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
    queryKey: [...tenantQueryKey(orgId, null, 'catalog-tax-rates'), 'product-edit-options'],
    enabled: open,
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

  const uomItems = useMemo(() => uomQuery.data ?? [], [uomQuery.data]);

  const categoryOptions = useMemo(() => {
    const currentCatId = product?.category_id ?? null;
    const rows = (categoriesQuery.data ?? []).filter(
      (c) => c.is_active || (Boolean(currentCatId) && c.id === currentCatId),
    );
    return [
      { value: '', label: 'Tanpa kategori' },
      ...rows.map((c) => ({
        value: c.id,
        label: `${c.code} — ${c.name}${c.is_active ? '' : ' [Nonaktif]'}`,
      })),
    ];
  }, [categoriesQuery.data, product?.category_id]);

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

  useEffect(() => {
    if (!open || !product) return;
    setApiError(null);
    setVariantError(null);
    setEditingVariantId(null);
    setVariantDraft(EMPTY_VARIANT_DRAFT);
    setAddingVariant(false);
    setNewVariantDraft(EMPTY_VARIANT_DRAFT);
    setDeletingVariant(null);
    setVariants(product.variants ?? []);
    resetForm({
      sku: product.sku,
      name: product.name,
      kind: (product.kind as UpdateProductValues['kind']) || 'RETAIL',
      category_id: product.category_id ?? '',
      description: product.description ?? '',
      image_url: product.image_url ?? '',
      track_batch: product.track_batch,
      track_expiry: product.track_expiry,
      is_active: product.is_active,
    });
  }, [open, product, resetForm]);

  const updateProdMut = useMutation({
    mutationFn: (v: UpdateProductValues) =>
      apiRequest(`/products/${product!.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        body: {
          sku: v.sku.trim().toUpperCase(),
          name: v.name.trim(),
          kind: v.kind,
          category_id: v.category_id?.trim() || null,
          description: v.description.trim() || null,
          image_url: v.image_url?.trim() || null,
          track_batch: v.track_batch,
          track_expiry: v.track_expiry,
          is_active: v.is_active,
        },
      }),
    onSuccess: () => {
      toast.success('Data produk berhasil diperbarui.');
      setApiError(null);
      void qc.invalidateQueries({ queryKey: ['products', orgId] });
      onClose();
    },
    onError: (e) => {
      const msg = describeApiError(e, 'Gagal memperbarui data produk.');
      setApiError(msg);
      toast.error(msg);
    },
  });

  const updateVarMut = useMutation({
    mutationFn: ({ id, draft }: { id: string; draft: VariantDraftState }) =>
      apiRequest<ProductVariantItem>(`/product-variants/${id}`, {
        method: 'PATCH',
        organizationId: orgId,
        body: {
          sku: draft.sku.trim().toUpperCase(),
          name: draft.name.trim(),
          base_unit: draft.base_unit.trim().toUpperCase(),
          sell_price: draft.sell_price.trim(),
          barcode: draft.barcode.trim() || null,
          is_active: draft.is_active,
        },
      }),
    onSuccess: (res) => {
      toast.success('Varian produk berhasil diperbarui.');
      setVariantError(null);
      setEditingVariantId(null);
      if (res.data) {
        setVariants((prev) => prev.map((item) => (item.id === res.data.id ? res.data : item)));
      }
      void qc.invalidateQueries({ queryKey: ['products', orgId] });
    },
    onError: (e) => {
      const msg = describeApiError(e, 'Gagal memperbarui varian.');
      setVariantError(msg);
      toast.error(msg);
    },
  });

  const addVarMut = useMutation({
    mutationFn: (draft: VariantDraftState) =>
      apiRequest<ProductVariantItem>(`/products/${product!.id}/variants`, {
        method: 'POST',
        organizationId: orgId,
        body: {
          sku: draft.sku.trim().toUpperCase() || undefined,
          name: draft.name.trim(),
          base_unit: draft.base_unit.trim().toUpperCase(),
          unit_of_measure_id: draft.unit_of_measure_id.trim() || undefined,
          tax_rate_id: draft.tax_rate_id.trim() || undefined,
          sell_price: draft.sell_price.trim(),
          barcode: draft.barcode.trim() || undefined,
        },
      }),
    onSuccess: (res) => {
      toast.success('Varian baru berhasil ditambahkan.');
      setVariantError(null);
      setAddingVariant(false);
      setNewVariantDraft(EMPTY_VARIANT_DRAFT);
      if (res.data) {
        setVariants((prev) => [...prev, res.data]);
      }
      void qc.invalidateQueries({ queryKey: ['products', orgId] });
    },
    onError: (e) => {
      const msg = describeApiError(e, 'Gagal menambah varian.');
      setVariantError(msg);
      toast.error(msg);
    },
  });

  const deleteVarMut = useMutation({
    mutationFn: (variantId: string) =>
      apiRequest(`/product-variants/${variantId}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: (_, variantId) => {
      toast.success('Varian produk berhasil dihapus.');
      setDeletingVariant(null);
      setVariants((prev) => prev.filter((item) => item.id !== variantId));
      void qc.invalidateQueries({ queryKey: ['products', orgId] });
    },
    onError: (e) => {
      toast.error(describeApiError(e, 'Gagal menghapus varian produk.'));
      setDeletingVariant(null);
    },
  });

  function startEditVariant(v: ProductVariantItem) {
    setVariantError(null);
    setAddingVariant(false);
    setEditingVariantId(v.id);
    const matchedUom =
      v.unit_of_measure_id ??
      uomItems.find((u) => u.code.toUpperCase() === v.base_unit.toUpperCase())?.id ??
      '';
    setVariantDraft({
      sku: v.sku,
      name: v.name,
      unit_of_measure_id: matchedUom,
      base_unit: v.base_unit,
      tax_rate_id: v.tax_rate_id ?? '',
      sell_price: String(Number(v.sell_price)),
      barcode: v.barcode ?? '',
      is_active: v.is_active,
    });
  }

  function submitEditVariant(id: string) {
    setVariantError(null);
    if (variantDraft.sku.trim().length < 2) {
      setVariantError('SKU varian minimal 2 karakter.');
      return;
    }
    if (!variantDraft.name.trim()) {
      setVariantError('Nama varian wajib diisi.');
      return;
    }
    if (!variantDraft.base_unit.trim()) {
      setVariantError('Satuan dasar varian wajib diisi.');
      return;
    }
    if (!DEC_MONEY.test(variantDraft.sell_price.trim())) {
      setVariantError('Harga jual varian harus berupa angka desimal valid.');
      return;
    }
    updateVarMut.mutate({ id, draft: variantDraft });
  }

  function submitNewVariant() {
    setVariantError(null);
    if (newVariantDraft.sku.trim() && newVariantDraft.sku.trim().length < 2) {
      setVariantError('SKU varian minimal 2 karakter atau kosongkan agar otomatis.');
      return;
    }
    if (!newVariantDraft.name.trim()) {
      setVariantError('Nama varian wajib diisi.');
      return;
    }
    if (!newVariantDraft.base_unit.trim()) {
      setVariantError('Satuan dasar varian wajib diisi.');
      return;
    }
    if (!DEC_MONEY.test(newVariantDraft.sell_price.trim())) {
      setVariantError('Harga jual varian harus berupa angka desimal valid.');
      return;
    }
    addVarMut.mutate(newVariantDraft);
  }

  const busy =
    updateProdMut.isPending || updateVarMut.isPending || addVarMut.isPending || deleteVarMut.isPending;

  return (
    <>
      <Drawer
        open={open && Boolean(product)}
        onClose={() => !busy && onClose()}
        size="lg"
        title={product ? `Ubah Produk — ${product.name}` : 'Ubah Produk & Varian'}
        description="Perbarui informasi katalog produk, pelacakan batch/kedaluwarsa, serta kelola daftar variannya."
        footer={
          <>
            <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>
              Batal
            </Button>
            <Button
              type="submit"
              form="product-edit-form"
              loading={updateProdMut.isPending}
              iconLeft={<Save className="h-4 w-4" />}
            >
              Simpan Perubahan Produk
            </Button>
          </>
        }
      >
        <div className="space-y-6">
          <form
            id="product-edit-form"
            noValidate
            onSubmit={form.handleSubmit((v) => {
              setApiError(null);
              updateProdMut.mutate(v);
            })}
            className="space-y-4"
          >
            {apiError && <Alert tone="danger">{apiError}</Alert>}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="SKU Produk" htmlFor="edit-prod-sku" required error={form.errors.sku}>
                <Input
                  id="edit-prod-sku"
                  value={form.values.sku}
                  invalid={Boolean(form.errors.sku)}
                  onChange={(e) => form.setValue('sku', e.target.value)}
                  onBlur={() => form.blur('sku')}
                />
              </Field>
              <Field label="Jenis Produk" htmlFor="edit-prod-kind" required>
                <Select
                  id="edit-prod-kind"
                  value={form.values.kind}
                  options={PRODUCT_KIND_OPTIONS}
                  onChange={(e) =>
                    form.setValue('kind', e.target.value as UpdateProductValues['kind'])
                  }
                />
              </Field>
            </div>

            <Field label="Nama Produk" htmlFor="edit-prod-name" required error={form.errors.name}>
              <Input
                id="edit-prod-name"
                value={form.values.name}
                invalid={Boolean(form.errors.name)}
                onChange={(e) => form.setValue('name', e.target.value)}
                onBlur={() => form.blur('name')}
              />
            </Field>

            <Field label="Kategori Produk (Opsional)" htmlFor="edit-prod-cat">
              <Select
                id="edit-prod-cat"
                placeholder="Tanpa kategori"
                value={form.values.category_id ?? ''}
                options={categoryOptions}
                loading={categoriesQuery.isLoading}
                onChange={(e) => form.setValue('category_id', e.target.value)}
              />
            </Field>

            <Field label="Deskripsi (Opsional)" htmlFor="edit-prod-desc">
              <Textarea
                id="edit-prod-desc"
                rows={2}
                value={form.values.description}
                placeholder="Keterangan singkat produk atau indikasi pemakaian"
                onChange={(e) => form.setValue('description', e.target.value)}
              />
            </Field>

            <ProductImageField
              orgId={orgId}
              value={form.values.image_url ?? ''}
              productName={form.values.name}
              error={form.errors.image_url}
              onChange={(nextUrl) => form.setValue('image_url', nextUrl)}
            />

            <div className="space-y-2.5 pt-1">
              <CheckboxField
                name="edit_track_batch"
                label="Lacak nomor batch / lot"
                description="Wajibkan nomor batch saat penerimaan barang, dispensing obat, dan MAR."
                checked={form.values.track_batch}
                onChange={(e) => form.setValue('track_batch', e.target.checked)}
              />
              <CheckboxField
                name="edit_track_expiry"
                label="Lacak tanggal kedaluwarsa"
                description="Aktifkan prioritas FEFO dan blokir otomatis batch kedaluwarsa."
                checked={form.values.track_expiry}
                onChange={(e) => form.setValue('track_expiry', e.target.checked)}
              />
              <CheckboxField
                name="edit_is_active"
                label="Produk Aktif"
                description="Nonaktifkan produk agar tidak muncul di transaksi baru namun riwayat tetap terjaga."
                checked={form.values.is_active}
                onChange={(e) => form.setValue('is_active', e.target.checked)}
              />
            </div>
          </form>

          <div className="border-t border-line pt-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-ink">Daftar Varian ({variants.length})</p>
                <p className="text-xs text-ink-mute">
                  Ubah harga jual, SKU, barcode, atau tambahkan varian kemasan baru.
                </p>
              </div>
              {!addingVariant && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  iconLeft={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setVariantError(null);
                    setEditingVariantId(null);
                    setNewVariantDraft(EMPTY_VARIANT_DRAFT);
                    setAddingVariant(true);
                  }}
                >
                  Tambah Varian
                </Button>
              )}
            </div>

            {variantError && (
              <div className="mb-3">
                <Alert tone="danger">{variantError}</Alert>
              </div>
            )}

            {addingVariant && (
              <div className="mb-3 space-y-3 rounded-xl border border-forest-600/30 bg-forest-50/35 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-forest-800">Varian Baru</span>
                  <button
                    type="button"
                    onClick={() => setAddingVariant(false)}
                    className="text-ink-mute hover:text-ink"
                    aria-label="Tutup form varian baru"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="SKU Varian (Opsional)" htmlFor="new-var-sku">
                    <Input
                      id="new-var-sku"
                      placeholder="Otomatis dari SKU produk"
                      value={newVariantDraft.sku}
                      onChange={(e) =>
                        setNewVariantDraft((p) => ({ ...p, sku: e.target.value }))
                      }
                    />
                  </Field>
                  <Field label="Nama Varian" htmlFor="new-var-name" required>
                    <Input
                      id="new-var-name"
                      placeholder="Mis. Kemasan 1kg / Strip 10 Tab"
                      value={newVariantDraft.name}
                      onChange={(e) =>
                        setNewVariantDraft((p) => ({ ...p, name: e.target.value }))
                      }
                    />
                  </Field>
                  <Field label="Satuan Ukuran (Katalog)" htmlFor="new-var-uom">
                    <Select
                      id="new-var-uom"
                      placeholder="Pilih satuan katalog…"
                      value={newVariantDraft.unit_of_measure_id}
                      options={uomOptions}
                      loading={uomQuery.isLoading}
                      onChange={(e) => {
                        const selectedId = e.target.value;
                        const matched = uomItems.find((u) => u.id === selectedId);
                        setNewVariantDraft((p) => ({
                          ...p,
                          unit_of_measure_id: selectedId,
                          base_unit: matched ? matched.code : p.base_unit,
                        }));
                      }}
                    />
                  </Field>
                  <Field label="Kode Satuan Dasar" htmlFor="new-var-unit" required>
                    <Input
                      id="new-var-unit"
                      placeholder="PCS / TAB / ML"
                      value={newVariantDraft.base_unit}
                      onChange={(e) => {
                        const nextUnit = e.target.value;
                        const matched = uomItems.find(
                          (u) => u.code.toUpperCase() === nextUnit.trim().toUpperCase(),
                        );
                        setNewVariantDraft((p) => ({
                          ...p,
                          base_unit: nextUnit,
                          unit_of_measure_id: matched?.id ?? '',
                        }));
                      }}
                    />
                  </Field>
                  <Field label="Tarif Pajak (Opsional)" htmlFor="new-var-tax">
                    <Select
                      id="new-var-tax"
                      placeholder="Tanpa pajak (Bebas pajak)"
                      value={newVariantDraft.tax_rate_id}
                      options={taxRateOptions}
                      loading={taxRatesQuery.isLoading}
                      onChange={(e) =>
                        setNewVariantDraft((p) => ({ ...p, tax_rate_id: e.target.value }))
                      }
                    />
                  </Field>
                  <Field label="Harga Jual (Rp)" htmlFor="new-var-price" required>
                    <Input
                      id="new-var-price"
                      type="number"
                      min="0"
                      step="any"
                      value={newVariantDraft.sell_price}
                      onChange={(e) =>
                        setNewVariantDraft((p) => ({ ...p, sell_price: e.target.value }))
                      }
                    />
                  </Field>
                </div>
                <Field label="Barcode (Opsional)" htmlFor="new-var-barcode">
                  <Input
                    id="new-var-barcode"
                    placeholder="EAN / kode batang"
                    value={newVariantDraft.barcode}
                    onChange={(e) =>
                      setNewVariantDraft((p) => ({ ...p, barcode: e.target.value }))
                    }
                  />
                </Field>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setAddingVariant(false)}
                  >
                    Batal
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    loading={addVarMut.isPending}
                    onClick={submitNewVariant}
                  >
                    Simpan Varian
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              {variants.map((v) => {
                const isEditingThis = editingVariantId === v.id;
                if (isEditingThis) {
                  return (
                    <div
                      key={v.id}
                      className="space-y-3 rounded-xl border border-forest-600/30 bg-paper/45 p-3.5"
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="SKU Varian" htmlFor={`ev-sku-${v.id}`} required>
                          <Input
                            id={`ev-sku-${v.id}`}
                            value={variantDraft.sku}
                            onChange={(e) =>
                              setVariantDraft((p) => ({ ...p, sku: e.target.value }))
                            }
                          />
                        </Field>
                        <Field label="Nama Varian" htmlFor={`ev-name-${v.id}`} required>
                          <Input
                            id={`ev-name-${v.id}`}
                            value={variantDraft.name}
                            onChange={(e) =>
                              setVariantDraft((p) => ({ ...p, name: e.target.value }))
                            }
                          />
                        </Field>
                        <Field label="Satuan Ukuran (Katalog)" htmlFor={`ev-uom-${v.id}`}>
                          <Select
                            id={`ev-uom-${v.id}`}
                            placeholder="Pilih satuan katalog…"
                            value={variantDraft.unit_of_measure_id}
                            options={uomOptions}
                            loading={uomQuery.isLoading}
                            onChange={(e) => {
                              const selectedId = e.target.value;
                              const matched = uomItems.find((u) => u.id === selectedId);
                              setVariantDraft((p) => ({
                                ...p,
                                unit_of_measure_id: selectedId,
                                base_unit: matched ? matched.code : p.base_unit,
                              }));
                            }}
                          />
                        </Field>
                        <Field label="Kode Satuan Dasar" htmlFor={`ev-unit-${v.id}`} required>
                          <Input
                            id={`ev-unit-${v.id}`}
                            value={variantDraft.base_unit}
                            onChange={(e) => {
                              const nextUnit = e.target.value;
                              const matched = uomItems.find(
                                (u) => u.code.toUpperCase() === nextUnit.trim().toUpperCase(),
                              );
                              setVariantDraft((p) => ({
                                ...p,
                                base_unit: nextUnit,
                                unit_of_measure_id: matched?.id ?? '',
                              }));
                            }}
                          />
                        </Field>
                        <Field label="Harga Jual (Rp)" htmlFor={`ev-price-${v.id}`} required>
                          <Input
                            id={`ev-price-${v.id}`}
                            type="number"
                            min="0"
                            step="any"
                            value={variantDraft.sell_price}
                            onChange={(e) =>
                              setVariantDraft((p) => ({ ...p, sell_price: e.target.value }))
                            }
                          />
                        </Field>
                      </div>
                      <Field label="Barcode (Opsional)" htmlFor={`ev-bar-${v.id}`}>
                        <Input
                          id={`ev-bar-${v.id}`}
                          value={variantDraft.barcode}
                          onChange={(e) =>
                            setVariantDraft((p) => ({ ...p, barcode: e.target.value }))
                          }
                        />
                      </Field>
                      <CheckboxField
                        name={`ev_active_${v.id}`}
                        label="Varian Aktif"
                        checked={variantDraft.is_active}
                        onChange={(e) =>
                          setVariantDraft((p) => ({ ...p, is_active: e.target.checked }))
                        }
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => setEditingVariantId(null)}
                        >
                          Batal
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          loading={updateVarMut.isPending}
                          onClick={() => submitEditVariant(v.id)}
                        >
                          Simpan Varian
                        </Button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={v.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-forest-800">
                          {v.sku}
                        </span>
                        <span className="font-medium text-ink">{v.name}</span>
                        {!v.is_active && <Badge tone="neutral">Nonaktif</Badge>}
                      </div>
                      <p className="mt-0.5 text-xs text-ink-soft">
                        {formatMoney(v.sell_price, v.currency_code)} / {v.base_unit}
                        {v.barcode ? ` · Barcode: ${v.barcode}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        iconLeft={<Pencil className="h-3 w-3" />}
                        onClick={() => startEditVariant(v)}
                      >
                        Ubah
                      </Button>
                      {variants.length > 1 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={`Hapus varian ${v.name}`}
                          onClick={() => setDeletingVariant(v)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-danger-600" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Drawer>

      <ConfirmDialog
        open={Boolean(deletingVariant)}
        tone="danger"
        title="Hapus varian produk ini?"
        description={
          deletingVariant ? (
            <>
              Varian <strong>{deletingVariant.name}</strong> ({deletingVariant.sku}) akan dihapus
              permanen. Jika varian sudah terpakai di stok atau transaksi, gunakan opsi nonaktifkan.
            </>
          ) : null
        }
        confirmLabel="Ya, hapus varian"
        loading={deleteVarMut.isPending}
        onCancel={() => setDeletingVariant(null)}
        onConfirm={() => {
          if (deletingVariant) deleteVarMut.mutate(deletingVariant.id);
        }}
      />
    </>
  );
}
