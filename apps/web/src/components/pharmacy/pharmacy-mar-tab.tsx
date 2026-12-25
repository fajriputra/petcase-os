'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Syringe } from 'lucide-react';
import { useState } from 'react';
import type { ProductItem, WarehouseItem } from '@/components/inventory/inventory.types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Field, Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { usePetCombobox } from '@/hooks/use-entity-comboboxes';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { MAR_ROUTE_OPTIONS } from './pharmacy.constants';
import type { MedAdminItem, PharmacyMarTabProps } from './pharmacy.types';

export function PharmacyMarTab({ orgId, branchId }: PharmacyMarTabProps) {
  const qc = useQueryClient();
  const [petId, setPetId] = useState('');
  const [variantId, setVariantId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [doseQty, setDoseQty] = useState('1');
  const [doseUnit, setDoseUnit] = useState('mL');
  const [route, setRoute] = useState('ORAL');
  const [notes, setNotes] = useState('');

  const marPagination = useServerPagination(10);

  const marQuery = useQuery({
    queryKey: ['pharmacy', orgId, branchId, 'mar', marPagination.page, marPagination.pageSize],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(marPagination.page),
        page_size: String(marPagination.pageSize),
      });
      return apiRequest<{ items: MedAdminItem[] }>(`/medication-administrations?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const marItems = marQuery.data?.data.items ?? [];
  const marMeta = marPagination.resolveMeta(marQuery.data?.meta, marItems.length);

  const petCombo = usePetCombobox(orgId);

  const productsQuery = useQuery({
    queryKey: ['products', orgId],
    queryFn: async () =>
      (await apiRequest<{ items: ProductItem[] }>('/products', { organizationId: orgId })).data
        .items,
  });

  const warehousesQuery = useQuery({
    queryKey: ['inventory', orgId, 'warehouses'],
    queryFn: async () =>
      (await apiRequest<{ items: WarehouseItem[] }>('/warehouses', { organizationId: orgId })).data
        .items,
  });

  const variants = (productsQuery.data ?? []).flatMap((p) =>
    p.variants.map((v) => ({ value: v.id, label: `${v.sku} — ${p.name} (${v.name})` })),
  );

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
          source_warehouse_id: warehouseId || undefined,
          dose_quantity: doseQty,
          dose_unit: doseUnit.trim(),
          route,
          notes: notes.trim() || undefined,
        },
      }),
    onSuccess: () => {
      toast.success('Pemberian obat (MAR) berhasil dicatat.');
      setNotes('');
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, branchId, 'mar'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal mencatat pemberian obat.')),
  });

  return (
    <div className="space-y-6">
      <Panel
        title="Catat Pemberian Obat Pasien (MAR)"
        description="Rekam dosis obat yang diberikan oleh dokter/perawat. Pilih gudang bangsal bila ingin memotong stok otomatis."
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
              options={variants}
              placeholder="Pilih obat…"
              onChange={(e) => setVariantId(e.target.value)}
            />
          </Field>
          <Field label="Rute Pemberian" htmlFor="mar-route">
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
              />
            </div>
          </Field>
          <Field label="Potong Stok Gudang (Opsional)" htmlFor="mar-wh">
            <Select
              id="mar-wh"
              value={warehouseId}
              options={[
                { value: '', label: 'Tanpa potong stok (obat pasien sendiri)' },
                ...(warehousesQuery.data ?? []).map((w) => ({ value: w.id, label: w.name })),
              ]}
              placeholder="Pilih gudang…"
              onChange={(e) => setWarehouseId(e.target.value)}
            />
          </Field>
          <Field label="Catatan Klinis" htmlFor="mar-note">
            <Input
              id="mar-note"
              value={notes}
              placeholder="Respon pasien baik, tidak muntah"
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
        </div>
        <div className="mt-4">
          <Button
            type="button"
            size="sm"
            loading={recordMut.isPending}
            disabled={!branchId || !petId || !variantId}
            iconLeft={<Plus className="h-3.5 w-3.5" />}
            onClick={() => recordMut.mutate()}
          >
            Simpan Catatan MAR
          </Button>
        </div>
      </Panel>

      <Panel title={`Riwayat Pemberian Obat MAR (${marMeta.totalItems})`}>
        {marItems.length === 0 ? (
          <EmptyState
            compact
            icon={<Syringe className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada catatan MAR"
            description="Rekaman pemberian obat kepada pasien di cabang ini akan muncul di sini."
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5">
              {marItems.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white p-3.5 text-sm"
                >
                  <div>
                    <p className="font-semibold text-ink">
                      {m.pet_name} — {m.variant_name}
                    </p>
                    <p className="text-xs text-ink-soft">
                      Dosis:{' '}
                      <strong>
                        {Number(m.dose_quantity)} {m.dose_unit}
                      </strong>{' '}
                      · Petugas: {m.administered_by_name}
                      {m.notes ? ` · ${m.notes}` : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <Badge tone="forest">{m.route}</Badge>
                    <p className="mt-1 text-[11px] text-ink-mute">
                      {formatDateTime(m.administered_at)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                {...marMeta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={marPagination.setPage}
                onPageSizeChange={marPagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
