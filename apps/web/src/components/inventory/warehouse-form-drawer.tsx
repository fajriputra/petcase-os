'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { Drawer } from '@/components/ui/drawer';
import { CodeInput, Field, Input, Select } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { BLIND_OPNAME_OVERRIDE_OPTIONS, WAREHOUSE_TYPE_OPTIONS } from './inventory.constants';
import { createWarehouseSchema, type CreateWarehouseValues } from './inventory.schemas';
import type { WarehouseItem } from './inventory.types';

const WAREHOUSE_INITIAL: CreateWarehouseValues = {
  code: '',
  name: '',
  warehouse_type: 'GENERAL',
  is_active: true,
  blind_stock_opname: 'DEFAULT',
};

function toFormValues(item: WarehouseItem | null): CreateWarehouseValues {
  if (!item) return WAREHOUSE_INITIAL;
  return {
    code: item.code,
    name: item.name,
    warehouse_type: (item.warehouse_type as CreateWarehouseValues['warehouse_type']) || 'GENERAL',
    is_active: item.is_active,
    blind_stock_opname:
      item.blind_stock_opname === true
        ? 'ENABLED'
        : item.blind_stock_opname === false
          ? 'DISABLED'
          : 'DEFAULT',
  };
}

function toBlindOverridePayload(mode: CreateWarehouseValues['blind_stock_opname']): boolean | null {
  if (mode === 'ENABLED') return true;
  if (mode === 'DISABLED') return false;
  return null;
}

export function WarehouseFormDrawer({
  open,
  orgId,
  branchId,
  editingWarehouse,
  onClose,
}: {
  open: boolean;
  orgId: string;
  branchId: string | undefined;
  editingWarehouse: WarehouseItem | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const isEdit = Boolean(editingWarehouse);
  const [apiError, setApiError] = useState<string | null>(null);
  const form = useZodForm(createWarehouseSchema, WAREHOUSE_INITIAL);

  useEffect(() => {
    if (!open) return;
    setApiError(null);
    form.reset(toFormValues(editingWarehouse));
  }, [open, editingWarehouse, form.reset]);

  const mutation = useMutation({
    mutationFn: (v: CreateWarehouseValues) => {
      const trimmedCode = v.code.trim().toUpperCase();
      const blindOverride = toBlindOverridePayload(v.blind_stock_opname);

      if (editingWarehouse) {
        return apiRequest(`/warehouses/${editingWarehouse.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          branchId,
          body: {
            code: trimmedCode || undefined,
            name: v.name.trim(),
            warehouse_type: v.warehouse_type,
            is_active: v.is_active,
            blind_stock_opname: blindOverride,
          },
        });
      }

      return apiRequest('/warehouses', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          code: trimmedCode || undefined,
          name: v.name.trim(),
          warehouse_type: v.warehouse_type,
          branch_id: v.warehouse_type === 'CENTRAL' ? null : (branchId ?? null),
          blind_stock_opname: blindOverride === null ? undefined : blindOverride,
        },
      });
    },
    onSuccess: () => {
      toast.success(isEdit ? 'Data gudang berhasil diperbarui.' : 'Gudang baru berhasil ditambahkan.');
      setApiError(null);
      void qc.invalidateQueries({ queryKey: ['inventory', orgId] });
      onClose();
    },
    onError: (e) => {
      const msg = describeApiError(e, isEdit ? 'Gagal memperbarui gudang.' : 'Gagal menambah gudang.');
      setApiError(msg);
      toast.error(msg);
    },
  });

  function handleClose() {
    if (mutation.isPending) return;
    setApiError(null);
    onClose();
  }

  return (
    <Drawer
      open={open}
      onClose={handleClose}
      size="md"
      title={isEdit ? `Ubah Gudang — ${editingWarehouse?.name}` : 'Tambah Gudang Baru'}
      description={
        isEdit
          ? 'Perbarui kode, nama, tipe, status aktif, atau kebijakan blind opname gudang ini.'
          : 'Buat gudang cabang, farmasi, stok bangsal, atau gudang pusat multi-cabang.'
      }
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={mutation.isPending}
            onClick={handleClose}
          >
            Batal
          </Button>
          <Button
            type="submit"
            form="warehouse-form"
            loading={mutation.isPending}
            iconLeft={isEdit ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          >
            {isEdit ? 'Simpan Perubahan' : 'Simpan Gudang'}
          </Button>
        </>
      }
    >
      <form
        id="warehouse-form"
        noValidate
        onSubmit={form.handleSubmit((v) => {
          setApiError(null);
          mutation.mutate(v);
        })}
        className="space-y-4"
      >
        {apiError && <Alert tone="danger">{apiError}</Alert>}

        <Field
          label={isEdit ? 'Kode Gudang' : 'Kode Gudang (Opsional)'}
          htmlFor="wh-code"
          error={form.errors.code}
          hint={
            isEdit
              ? 'Kode unik gudang pada organisasi (contoh: WH-FRM-APOTEK).'
              : 'Kosongkan agar sistem membuat kode otomatis berformat WH-<TIPE>-<NAMA>.'
          }
        >
          <CodeInput
            id="wh-code"
            mode="upper"
            value={form.values.code}
            invalid={Boolean(form.errors.code)}
            placeholder="Otomatis dari tipe & nama gudang"
            onValueChange={(v) => form.setValue('code', v)}
            onBlur={() => form.blur('code')}
          />
        </Field>

        <Field label="Nama Gudang" htmlFor="wh-name" required error={form.errors.name}>
          <Input
            id="wh-name"
            value={form.values.name}
            invalid={Boolean(form.errors.name)}
            placeholder="Gudang Farmasi Lt.1"
            onChange={(e) => form.setValue('name', e.target.value)}
            onBlur={() => form.blur('name')}
          />
        </Field>

        <Field
          label="Tipe Gudang"
          htmlFor="wh-type"
          required
          error={form.errors.warehouse_type}
        >
          <Select
            id="wh-type"
            value={form.values.warehouse_type}
            invalid={Boolean(form.errors.warehouse_type)}
            options={WAREHOUSE_TYPE_OPTIONS}
            placeholder="Pilih tipe gudang…"
            onChange={(e) =>
              form.setValue(
                'warehouse_type',
                e.target.value as CreateWarehouseValues['warehouse_type'],
              )
            }
          />
        </Field>

        <Field
          label="Kebijakan Blind Stock Opname"
          htmlFor="wh-blind"
          hint="Menentukan apakah stok sistem disembunyikan otomatis saat memulai opname di gudang ini."
        >
          <Select
            id="wh-blind"
            value={form.values.blind_stock_opname}
            options={BLIND_OPNAME_OVERRIDE_OPTIONS}
            onChange={(e) =>
              form.setValue(
                'blind_stock_opname',
                e.target.value as CreateWarehouseValues['blind_stock_opname'],
              )
            }
          />
        </Field>

        {isEdit && (
          <CheckboxField
            name="wh_is_active"
            label="Gudang Aktif"
            description="Nonaktifkan gudang jika tidak lagi dipakai namun masih memiliki riwayat transaksi."
            checked={form.values.is_active}
            onChange={(e) => form.setValue('is_active', e.target.checked)}
          />
        )}

        <p className="text-xs text-ink-mute">
          {form.values.warehouse_type === 'CENTRAL'
            ? 'Gudang Pusat bersifat lintas-cabang (tanpa terikat satu cabang tertentu).'
            : 'Gudang ini ditautkan ke cabang aktif yang sedang dipilih.'}
        </p>
      </form>
    </Drawer>
  );
}
