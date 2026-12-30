'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, PackageCheck, Pencil, Syringe } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { ProductItem, WarehouseItem } from '@/components/inventory/inventory.types';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { usePetCombobox } from '@/hooks/use-entity-comboboxes';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { MAR_ROUTE_OPTIONS } from './pharmacy.constants';
import {
  MAR_EDIT_INITIAL,
  MAR_ROUTE_VALUES,
  marEditSchema,
  type MarEditValues,
} from './pharmacy.schemas';
import type {
  DrugBatchFefoItem,
  MarStockBalanceEntry,
  PharmacyMarCreateDrawerProps,
  PharmacyMarEditDrawerProps,
} from './pharmacy.types';

function isBatchExpired(expiresAt: string | null): boolean {
  if (!expiresAt) return false;
  const todayIso = new Date().toISOString().slice(0, 10);
  return expiresAt < todayIso;
}

export function PharmacyMarCreateDrawer({
  open,
  orgId,
  orgSlug,
  branchId,
  onClose,
  onCreated,
}: PharmacyMarCreateDrawerProps) {
  const qc = useQueryClient();
  const [petId, setPetId] = useState('');
  const [variantId, setVariantId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [doseQty, setDoseQty] = useState('1');
  const [doseUnit, setDoseUnit] = useState('mL');
  const [route, setRoute] = useState('ORAL');
  const [notes, setNotes] = useState('');
  const [apiError, setApiError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPetId('');
    setVariantId('');
    setWarehouseId('');
    setBatchId('');
    setDoseQty('1');
    setDoseUnit('mL');
    setRoute('ORAL');
    setNotes('');
    setApiError(null);
  }, [open]);

  const petCombo = usePetCombobox(orgId, { enabled: open });

  const productsQuery = useQuery({
    queryKey: ['products', orgId, 'mar-lookup'],
    enabled: open,
    queryFn: async () =>
      extractList<ProductItem>(
        (
          await apiRequest<unknown>('/products?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const warehousesQuery = useQuery({
    queryKey: ['inventory', orgId, 'warehouses', 'mar-lookup'],
    enabled: open,
    queryFn: async () =>
      extractList<WarehouseItem>(
        (
          await apiRequest<unknown>('/warehouses?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  // Backend mewajibkan gudang MAR milik cabang aktif (wh.branch_id === branchId)
  const branchWarehouses = useMemo(() => {
    const all = warehousesQuery.data ?? [];
    if (!branchId) return [];
    return all.filter((w) => w.branch_id === branchId && w.is_active !== false);
  }, [warehousesQuery.data, branchId]);

  useEffect(() => {
    if (warehouseId && !branchWarehouses.some((w) => w.id === warehouseId)) {
      setWarehouseId('');
    }
  }, [branchWarehouses, warehouseId]);

  const variantMetaList = useMemo(
    () =>
      (productsQuery.data ?? []).flatMap((p) =>
        p.variants.map((v) => ({
          value: v.id,
          label: `${v.sku} — ${p.name} (${v.name})`,
          baseUnit: v.base_unit,
          trackBatch: Boolean(p.track_batch),
          trackExpiry: Boolean(p.track_expiry),
        })),
      ),
    [productsQuery.data],
  );

  const selectedVariantMeta = useMemo(
    () => variantMetaList.find((v) => v.value === variantId) ?? null,
    [variantMetaList, variantId],
  );

  const requiresBatch = Boolean(
    selectedVariantMeta?.trackBatch || selectedVariantMeta?.trackExpiry,
  );
  const shouldFetchBatches = Boolean(
    open && branchId && variantId && (Boolean(warehouseId) || requiresBatch),
  );

  const batchesQuery = useQuery({
    queryKey: ['pharmacy', orgId, branchId, 'drug-batches', variantId, warehouseId],
    enabled: shouldFetchBatches,
    queryFn: async () => {
      const qs = new URLSearchParams({
        product_variant_id: variantId,
        page: '1',
        page_size: '50',
      });
      if (warehouseId) qs.set('warehouse_id', warehouseId);
      return extractList<DrugBatchFefoItem>(
        (
          await apiRequest<unknown>(`/drug-batches?${qs.toString()}`, {
            organizationId: orgId,
            branchId,
          })
        ).data,
      );
    },
  });

  // Query stok tersedia live ketika gudang cabang dan varian obat sama-sama dipilih
  const stockBalancesQuery = useQuery({
    queryKey: ['inventory', orgId, 'balances', 'mar-live', warehouseId, variantId],
    enabled: Boolean(open && warehouseId && variantId),
    queryFn: async () => {
      const qs = new URLSearchParams({
        warehouse_id: warehouseId,
        product_variant_id: variantId,
        page: '1',
        page_size: '50',
      });
      return extractList<MarStockBalanceEntry>(
        (
          await apiRequest<unknown>(`/inventory/balances?${qs.toString()}`, {
            organizationId: orgId,
          })
        ).data,
      );
    },
  });

  const usableBatches = useMemo(
    () =>
      (batchesQuery.data ?? []).filter(
        (b) => !b.is_recalled && !isBatchExpired(b.expires_at) && Number(b.quantity_on_hand) > 0,
      ),
    [batchesQuery.data],
  );

  // Otomatis pre-select batch FEFO terdekat yang layak pakai
  useEffect(() => {
    if (!shouldFetchBatches) {
      setBatchId('');
      return;
    }
    const validIds = usableBatches.map((b) => b.batch_id || b.id);
    if (validIds.length === 0) {
      setBatchId('');
      return;
    }
    if (!batchId || !validIds.includes(batchId)) {
      setBatchId(validIds[0] ?? '');
    }
  }, [shouldFetchBatches, usableBatches, batchId]);

  const batchOptions = useMemo(
    () =>
      usableBatches.map((b) => {
        const id = b.batch_id || b.id;
        return {
          value: id,
          label: `${b.batch_number} · Exp: ${b.expires_at ?? 'Tanpa Exp'} · Sisa: ${Number(b.quantity_on_hand)} (${b.warehouse_name})`,
        };
      }),
    [usableBatches],
  );

  const liveStockInfo = useMemo(() => {
    if (!warehouseId || !variantId) return null;
    if (stockBalancesQuery.isLoading || stockBalancesQuery.isFetching) {
      return { status: 'loading' as const };
    }
    if (stockBalancesQuery.isError) {
      return { status: 'error' as const };
    }
    const rows = stockBalancesQuery.data ?? [];
    const computeAvail = (row: MarStockBalanceEntry) =>
      Math.max(0, Number(row.quantity_on_hand) - Number(row.quantity_reserved ?? 0));

    const totalWarehouseAvail = rows.reduce((sum, r) => sum + computeAvail(r), 0);
    const matchingRow = rows.find((r) => (batchId ? r.batch_id === batchId : r.batch_id === null));
    const available = matchingRow ? computeAvail(matchingRow) : 0;
    const baseUnit = matchingRow?.base_unit ?? rows[0]?.base_unit ?? selectedVariantMeta?.baseUnit ?? 'unit';
    const requested = Number(doseQty) || 0;

    return {
      status: 'ready' as const,
      available,
      totalWarehouseAvail,
      baseUnit,
      isBatchTargeted: Boolean(batchId),
      isInsufficient: requested > 0 && available < requested,
    };
  }, [
    warehouseId,
    variantId,
    batchId,
    doseQty,
    stockBalancesQuery.isLoading,
    stockBalancesQuery.isFetching,
    stockBalancesQuery.isError,
    stockBalancesQuery.data,
    selectedVariantMeta,
  ]);

  const missingRequiredBatch =
    requiresBatch &&
    !batchesQuery.isLoading &&
    !batchesQuery.isFetching &&
    usableBatches.length === 0;

  const recordMut = useMutation({
    mutationFn: () =>
      apiRequest('/medication-administrations', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        idempotencyKey: `mar-${branchId}-${petId}-${Date.now()}`,
        body: {
          pet_id: petId,
          product_variant_id: variantId,
          product_batch_id: batchId || undefined,
          source_warehouse_id: warehouseId || undefined,
          dose_quantity: doseQty,
          dose_unit: doseUnit.trim(),
          route,
          notes: notes.trim() || undefined,
        },
      }),
    onSuccess: () => {
      toast.success('Pemberian obat (MAR) berhasil dicatat.');
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, branchId, 'mar'] });
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, branchId, 'drug-batches'] });
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, branchId, 'fefo'] });
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, branchId, 'controlled'] });
      void qc.invalidateQueries({ queryKey: ['inventory', orgId, 'balances'] });
      onCreated();
    },
    onError: (e) => {
      const msg = describeApiError(e, 'Gagal mencatat pemberian obat.');
      setApiError(msg);
      toast.error(msg);
    },
  });

  const isSubmitDisabled =
    recordMut.isPending ||
    !branchId ||
    !petId ||
    !variantId ||
    !doseQty ||
    Number(doseQty) <= 0 ||
    !doseUnit.trim() ||
    (requiresBatch && !batchId);

  return (
    <Drawer
      open={open}
      onClose={() => {
        if (!recordMut.isPending) onClose();
      }}
      title="Catat Pemberian Obat Pasien (MAR)"
      description="Rekam dosis obat yang diberikan oleh dokter/perawat. Pilih gudang cabang bila ingin memotong stok otomatis."
      size="lg"
      footer={
        <>
          <Button type="button" variant="ghost" disabled={recordMut.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button
            type="submit"
            form="mar-create-drawer-form"
            loading={recordMut.isPending}
            disabled={isSubmitDisabled}
            iconLeft={<Syringe className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Simpan Catatan MAR
          </Button>
        </>
      }
    >
      <form
        id="mar-create-drawer-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (isSubmitDisabled) return;
          setApiError(null);
          recordMut.mutate();
        }}
        className="space-y-4"
      >
        {apiError && <Alert tone="danger">{apiError}</Alert>}

        <Field label="Pasien Hewan" htmlFor="mar-pet" required>
          <Select
            id="mar-pet"
            value={petId}
            {...petCombo.selectProps}
            placeholder="Pilih pasien…"
            onChange={(e) => setPetId(e.target.value)}
          />
        </Field>

        <Field label="Obat / Varian" htmlFor="mar-var" required>
          <Select
            id="mar-var"
            value={variantId}
            disabled={productsQuery.isLoading}
            options={variantMetaList.map((v) => ({ value: v.value, label: v.label }))}
            placeholder={productsQuery.isLoading ? 'Memuat daftar obat…' : 'Pilih obat…'}
            onChange={(e) => setVariantId(e.target.value)}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Rute Pemberian" htmlFor="mar-route" required>
            <Select
              id="mar-route"
              value={route}
              options={MAR_ROUTE_OPTIONS}
              placeholder="Pilih rute…"
              onChange={(e) => setRoute(e.target.value)}
            />
          </Field>
          <Field label="Dosis & Satuan" htmlFor="mar-dose" required>
            <div className="flex gap-2">
              <Input
                id="mar-dose"
                type="number"
                min="0.1"
                step="0.1"
                value={doseQty}
                placeholder="1"
                onChange={(e) => setDoseQty(e.target.value)}
              />
              <Input
                value={doseUnit}
                placeholder="mL / tab"
                onChange={(e) => setDoseUnit(e.target.value)}
                aria-label="Satuan dosis"
              />
            </div>
          </Field>
        </div>

        <Field
          label="Potong Stok Gudang Cabang (Opsional)"
          htmlFor="mar-wh"
          hint="Hanya gudang milik cabang aktif yang ditampilkan agar terhindar dari selisih cabang."
        >
          <Select
            id="mar-wh"
            value={warehouseId}
            disabled={warehousesQuery.isLoading}
            options={[
              { value: '', label: 'Tanpa potong stok (obat pasien sendiri)' },
              ...branchWarehouses.map((w) => ({
                value: w.id,
                label: `${w.name} (${w.code})`,
              })),
            ]}
            placeholder="Pilih gudang cabang…"
            onChange={(e) => setWarehouseId(e.target.value)}
          />
        </Field>

        {shouldFetchBatches && (
          <div className="space-y-3">
            <Field
              label="Batch Obat (FEFO)"
              htmlFor="mar-batch"
              required={requiresBatch}
              hint={
                requiresBatch
                  ? 'Obat ini mewajibkan pelacakan batch/kedaluwarsa. Batch FEFO terdekat dipilih otomatis.'
                  : 'Opsional: pilih batch FEFO bila tersedia di gudang cabang.'
              }
            >
              <Select
                id="mar-batch"
                value={batchId}
                options={batchOptions}
                disabled={batchesQuery.isLoading || batchOptions.length === 0}
                placeholder={
                  batchesQuery.isLoading
                    ? 'Memuat daftar batch FEFO…'
                    : batchOptions.length === 0
                      ? 'Belum ada batch aktif tersedia'
                      : 'Pilih batch obat (FEFO)…'
                }
                onChange={(e) => setBatchId(e.target.value)}
              />
            </Field>

            {missingRequiredBatch && (
              <Alert tone="warn">
                <p className="font-semibold">
                  Obat ini mewajibkan batch/kedaluwarsa, namun belum ada batch aktif di gudang
                  cabang.
                </p>
                <p className="mt-1 text-xs leading-relaxed">
                  Untuk mendaftarkan nomor batch dan tanggal kedaluwarsa, buat{' '}
                  <strong>Purchase Order (PO)</strong> lalu lakukan{' '}
                  <strong>Terima Barang (GRN)</strong> ke gudang cabang ini dengan mengisi nomor
                  batch &amp; tanggal kedaluwarsa.
                </p>
                <div className="mt-2">
                  <Link
                    href={`/org/${orgSlug}/inventory/purchase-orders`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-forest-800 underline underline-offset-2 hover:text-forest-900"
                  >
                    Buka Purchase Order (PO) &amp; Terima Barang
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </Alert>
            )}
          </div>
        )}

        {/* Indikator Stok Tersedia Live saat Gudang Cabang & Varian Dipilih */}
        {liveStockInfo && (
          <div>
            {liveStockInfo.status === 'loading' ? (
              <div className="rounded-xl border border-line bg-paper/50 px-3.5 py-2.5 text-xs text-ink-soft">
                Memeriksa ketersediaan stok pada gudang cabang…
              </div>
            ) : liveStockInfo.status === 'error' ? (
              <div className="rounded-xl border border-line bg-paper/50 px-3.5 py-2.5 text-xs text-ink-mute">
                Info stok gudang tidak dapat dimuat saat ini; validasi stok tetap dijalankan oleh
                server saat menyimpan.
              </div>
            ) : liveStockInfo.isInsufficient || liveStockInfo.available <= 0 ? (
              <Alert tone="warn">
                <p className="font-semibold">
                  Stok tersedia {liveStockInfo.isBatchTargeted ? 'pada batch ini' : 'di gudang ini'}
                  : {liveStockInfo.available} {liveStockInfo.baseUnit}
                </p>
                <p className="mt-1 text-xs leading-relaxed">
                  {liveStockInfo.available <= 0 &&
                  !liveStockInfo.isBatchTargeted &&
                  liveStockInfo.totalWarehouseAvail > 0
                    ? `Total stok obat ini di gudang adalah ${liveStockInfo.totalWarehouseAvail} ${liveStockInfo.baseUnit} dalam bentuk batch. Pilih batch FEFO di atas agar pemotongan stok berhasil.`
                    : `Dosis yang diminta (${Number(doseQty) || 0}) melebihi stok siap pakai. Tambah stok gudang atau kosongkan pilihan gudang bila menggunakan obat milik pasien.`}
                </p>
              </Alert>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-forest-600/25 bg-forest-50/70 px-3.5 py-2.5 text-xs">
                <span className="inline-flex items-center gap-2 font-medium text-forest-900">
                  <PackageCheck className="h-4 w-4 text-forest-700" aria-hidden="true" />
                  Stok tersedia {liveStockInfo.isBatchTargeted ? 'batch terpilih' : 'gudang cabang'}
                </span>
                <span className="font-mono font-semibold text-forest-900">
                  {liveStockInfo.available} {liveStockInfo.baseUnit}
                </span>
              </div>
            )}
          </div>
        )}

        <Field label="Catatan Klinis (Opsional)" htmlFor="mar-note">
          <Textarea
            id="mar-note"
            rows={3}
            value={notes}
            placeholder="Contoh: Respon pasien baik, tidak muntah, obat diminum tuntas…"
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
      </form>
    </Drawer>
  );
}

export function PharmacyMarEditDrawer({
  record,
  orgId,
  branchId,
  onClose,
  onUpdated,
}: PharmacyMarEditDrawerProps) {
  const qc = useQueryClient();
  const [apiError, setApiError] = useState<string | null>(null);
  const form = useZodForm(marEditSchema, MAR_EDIT_INITIAL);

  const hasStockDeducted = Boolean(record?.source_warehouse_id);

  useEffect(() => {
    if (!record) return;
    setApiError(null);
    const validRoute = MAR_ROUTE_VALUES.includes(record.route as MarEditValues['route'])
      ? (record.route as MarEditValues['route'])
      : 'ORAL';

    form.reset({
      dose_quantity: String(Number(record.dose_quantity)),
      dose_unit: record.dose_unit,
      route: validRoute,
      notes: record.notes ?? '',
    });
  }, [record]);

  const updateMut = useMutation({
    mutationFn: (v: MarEditValues) => {
      if (!record) throw new Error('Catatan MAR tidak dipilih.');
      const body: Record<string, unknown> = {
        dose_unit: v.dose_unit.trim(),
        route: v.route,
        notes: v.notes.trim() || null,
      };
      if (!record.source_warehouse_id) {
        body.dose_quantity = v.dose_quantity.trim();
      }
      return apiRequest(`/medication-administrations/${record.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body,
      });
    },
    onSuccess: () => {
      toast.success('Perubahan catatan MAR berhasil disimpan.');
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, branchId, 'mar'] });
      onUpdated();
    },
    onError: (e) => {
      const msg = describeApiError(e, 'Gagal menyimpan perubahan catatan MAR.');
      setApiError(msg);
      toast.error(msg);
    },
  });

  return (
    <Drawer
      open={Boolean(record)}
      onClose={() => {
        if (!updateMut.isPending) onClose();
      }}
      title="Ubah Catatan Pemberian Obat (MAR)"
      description={
        record ? `Perbarui rincian pemberian obat untuk pasien ${record.pet_name}.` : undefined
      }
      size="lg"
      footer={
        <>
          <Button type="button" variant="ghost" disabled={updateMut.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button
            type="submit"
            form="mar-edit-drawer-form"
            loading={updateMut.isPending}
            disabled={updateMut.isPending || !branchId}
            iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Simpan Perubahan
          </Button>
        </>
      }
    >
      <form
        id="mar-edit-drawer-form"
        noValidate
        onSubmit={form.handleSubmit((v) => {
          setApiError(null);
          updateMut.mutate(v);
        })}
        className="space-y-4"
      >
        {apiError && <Alert tone="danger">{apiError}</Alert>}

        {record && (
          <div className="rounded-xl border border-line bg-paper/50 p-3.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-ink">
                {record.pet_name} — {record.variant_name}
              </span>
              {hasStockDeducted ? (
                <Badge tone="ochre">
                  Potong Stok{record.warehouse_name ? ` · ${record.warehouse_name}` : ''}
                </Badge>
              ) : (
                <Badge tone="neutral">Obat Pasien Sendiri</Badge>
              )}
            </div>
            <p className="mt-1 text-ink-mute">
              Waktu pemberian: {formatDateTime(record.administered_at)} · Petugas:{' '}
              {record.administered_by_name}
            </p>
          </div>
        )}

        {hasStockDeducted && (
          <Alert tone="info">
            Catatan MAR ini sudah memotong stok gudang sehingga <strong>jumlah dosis</strong> tidak
            dapat diubah langsung. Bila jumlah dosis keliru, gunakan tombol <strong>Hapus</strong>{' '}
            (stok gudang akan otomatis dikembalikan) lalu catat ulang dosis yang benar. Rute,
            satuan, dan catatan klinis tetap dapat diperbarui di sini.
          </Alert>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Rute Pemberian"
            htmlFor="mar-edit-route"
            required
            error={form.errors.route}
          >
            <Select
              id="mar-edit-route"
              value={form.values.route}
              invalid={Boolean(form.errors.route)}
              options={MAR_ROUTE_OPTIONS}
              placeholder="Pilih rute…"
              onChange={(e) =>
                form.setValue('route', e.target.value as MarEditValues['route'])
              }
            />
          </Field>

          <Field
            label="Dosis & Satuan"
            htmlFor="mar-edit-dose"
            required
            error={form.errors.dose_quantity ?? form.errors.dose_unit}
          >
            <div className="flex gap-2">
              <Input
                id="mar-edit-dose"
                type="number"
                min="0.1"
                step="any"
                disabled={hasStockDeducted}
                value={form.values.dose_quantity}
                invalid={Boolean(form.errors.dose_quantity)}
                onChange={(e) => form.setValue('dose_quantity', e.target.value)}
                onBlur={() => form.blur('dose_quantity')}
              />
              <Input
                value={form.values.dose_unit}
                invalid={Boolean(form.errors.dose_unit)}
                placeholder="mL / tab"
                onChange={(e) => form.setValue('dose_unit', e.target.value)}
                onBlur={() => form.blur('dose_unit')}
                aria-label="Satuan dosis"
              />
            </div>
          </Field>
        </div>

        <Field label="Catatan Klinis (Opsional)" htmlFor="mar-edit-notes" error={form.errors.notes}>
          <Textarea
            id="mar-edit-notes"
            rows={3}
            value={form.values.notes}
            invalid={Boolean(form.errors.notes)}
            onChange={(e) => form.setValue('notes', e.target.value)}
            placeholder="Contoh: Respon pasien baik, tidak muntah, obat diminum tuntas…"
          />
        </Field>
      </form>
    </Drawer>
  );
}
