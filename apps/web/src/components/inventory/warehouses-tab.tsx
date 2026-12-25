'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Plus, Warehouse } from 'lucide-react';
import { useState } from 'react';
import type { WarehouseItem } from '@/components/inventory/inventory.types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Field, Input, Select } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';

interface WarehouseLocationItem {
  id: string;
  warehouse_id: string;
  code: string;
  name: string;
  is_active: boolean;
}

const WAREHOUSE_TYPE_OPTIONS = [
  { value: 'BRANCH_RETAIL', label: 'Gudang Ritel Cabang' },
  { value: 'BRANCH_PHARMACY', label: 'Gudang Farmasi Cabang' },
  { value: 'CENTRAL', label: 'Gudang Pusat (Multi-Cabang)' },
] as const;

export function WarehousesTab({
  orgId,
  branchId,
  canManage,
}: {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const [selectedWhId, setSelectedWhId] = useState('');
  const [whCode, setWhCode] = useState('');
  const [whName, setWhName] = useState('');
  const [whType, setWhType] = useState('BRANCH_RETAIL');
  const [locCode, setLocCode] = useState('');
  const [locName, setLocName] = useState('');

  const warehousesQuery = useQuery({
    queryKey: ['inventory', orgId, 'warehouses'],
    queryFn: async () =>
      (await apiRequest<{ items: WarehouseItem[] }>('/warehouses', { organizationId: orgId })).data
        .items,
  });

  const activeWhId = selectedWhId || warehousesQuery.data?.[0]?.id || '';

  const locationsQuery = useQuery({
    queryKey: ['inventory', orgId, 'warehouse-locations', activeWhId],
    enabled: Boolean(activeWhId),
    queryFn: async () =>
      (
        await apiRequest<{ items: WarehouseLocationItem[] }>(
          `/warehouses/${activeWhId}/locations`,
          { organizationId: orgId },
        )
      ).data.items,
  });

  const createWhMut = useMutation({
    mutationFn: () =>
      apiRequest('/warehouses', {
        method: 'POST',
        organizationId: orgId,
        body: {
          code: whCode.trim().toUpperCase(),
          name: whName.trim(),
          warehouse_type: whType,
          branch_id: whType === 'CENTRAL' ? undefined : branchId,
        },
      }),
    onSuccess: () => {
      toast.success('Gudang baru berhasil ditambahkan.');
      setWhCode('');
      setWhName('');
      void qc.invalidateQueries({ queryKey: ['inventory', orgId, 'warehouses'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menambah gudang.')),
  });

  const createLocMut = useMutation({
    mutationFn: () =>
      apiRequest(`/warehouses/${activeWhId}/locations`, {
        method: 'POST',
        organizationId: orgId,
        body: { code: locCode.trim().toUpperCase(), name: locName.trim() },
      }),
    onSuccess: () => {
      toast.success('Lokasi rak/bin penyimpanan berhasil ditambahkan.');
      setLocCode('');
      setLocName('');
      void qc.invalidateQueries({
        queryKey: ['inventory', orgId, 'warehouse-locations', activeWhId],
      });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menambah lokasi rak.')),
  });

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel
        title="Daftar Gudang Penyimpanan"
        description="Kelola gudang cabang, gudang farmasi, dan gudang pusat."
      >
        {canManage && (
          <div className="mb-4 space-y-3 rounded-xl border border-line bg-paper/45 p-3.5">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Kode" htmlFor="wh-code" required>
                <Input
                  id="wh-code"
                  value={whCode}
                  placeholder="GDG-UTAMA"
                  onChange={(e) => setWhCode(e.target.value)}
                />
              </Field>
              <Field label="Nama Gudang" htmlFor="wh-name" required>
                <Input
                  id="wh-name"
                  value={whName}
                  placeholder="Gudang Farmasi Lt.1"
                  onChange={(e) => setWhName(e.target.value)}
                />
              </Field>
              <Field label="Tipe Gudang" htmlFor="wh-type">
                <Select
                  id="wh-type"
                  value={whType}
                  options={WAREHOUSE_TYPE_OPTIONS}
                  placeholder="Pilih tipe…"
                  onChange={(e) => setWhType(e.target.value)}
                />
              </Field>
            </div>
            <Button
              size="sm"
              type="button"
              loading={createWhMut.isPending}
              disabled={!whCode.trim() || !whName.trim()}
              iconLeft={<Plus className="h-3.5 w-3.5" />}
              onClick={() => createWhMut.mutate()}
            >
              Tambah Gudang
            </Button>
          </div>
        )}

        {(warehousesQuery.data ?? []).length === 0 ? (
          <EmptyState
            compact
            icon={<Warehouse className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada gudang"
            description="Tambahkan gudang penyimpanan untuk mulai melacak saldo stok."
          />
        ) : (
          <div className="space-y-2">
            {(warehousesQuery.data ?? []).map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setSelectedWhId(w.id)}
                className={cn(
                  'flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-left transition-colors',
                  w.id === activeWhId
                    ? 'border-forest-700 bg-forest-50/60'
                    : 'border-line bg-white hover:bg-paper/45',
                )}
              >
                <div>
                  <p className="text-sm font-semibold text-ink">{w.name}</p>
                  <p className="font-mono text-xs text-ink-mute">{w.code}</p>
                </div>
                <Badge tone="neutral">{formatEnumLabel(w.warehouse_type)}</Badge>
              </button>
            ))}
          </div>
        )}
      </Panel>

      <Panel
        title="Lokasi Rak & Bin Penyimpanan"
        description="Atur nomor rak, lemari obat, atau pendingin vaksin pada gudang terpilih."
      >
        {canManage && activeWhId && (
          <div className="mb-4 flex flex-wrap items-end gap-2.5 rounded-xl border border-line bg-paper/45 p-3.5">
            <div className="w-32">
              <Field label="Kode Rak" htmlFor="loc-code" required>
                <Input
                  id="loc-code"
                  value={locCode}
                  placeholder="RAK-A1"
                  onChange={(e) => setLocCode(e.target.value)}
                />
              </Field>
            </div>
            <div className="min-w-[160px] flex-1">
              <Field label="Nama Lokasi" htmlFor="loc-name" required>
                <Input
                  id="loc-name"
                  value={locName}
                  placeholder="Chiller Vaksin 2–8°C"
                  onChange={(e) => setLocName(e.target.value)}
                />
              </Field>
            </div>
            <Button
              size="sm"
              type="button"
              loading={createLocMut.isPending}
              disabled={!locCode.trim() || !locName.trim()}
              iconLeft={<Plus className="h-3.5 w-3.5" />}
              onClick={() => createLocMut.mutate()}
            >
              Tambah Rak
            </Button>
          </div>
        )}

        {(locationsQuery.data ?? []).length === 0 ? (
          <EmptyState
            compact
            icon={<MapPin className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada lokasi rak pada gudang ini"
            description="Tambahkan kode rak atau lemari penyimpanan untuk memudahkan pengambilan barang."
          />
        ) : (
          <ul className="divide-y divide-line text-sm">
            {(locationsQuery.data ?? []).map((loc) => (
              <li key={loc.id} className="flex items-center justify-between py-2.5">
                <div>
                  <span className="font-mono text-xs font-semibold text-forest-800">
                    {loc.code}
                  </span>
                  <p className="text-sm text-ink">{loc.name}</p>
                </div>
                <Badge tone={loc.is_active ? 'forest' : 'neutral'}>
                  {loc.is_active ? 'Aktif' : 'Nonaktif'}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
