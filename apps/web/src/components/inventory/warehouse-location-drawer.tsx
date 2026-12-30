'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { Drawer } from '@/components/ui/drawer';
import { CodeInput, Field, Input } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import {
  createWarehouseLocationSchema,
  type CreateWarehouseLocationValues,
} from './inventory.schemas';
import type { WarehouseLocationItem } from './inventory.types';

const LOCATION_INITIAL: CreateWarehouseLocationValues = {
  code: '',
  name: '',
  is_active: true,
};

export function WarehouseLocationDrawer({
  open,
  orgId,
  warehouseId,
  warehouseName,
  editingLocation,
  onClose,
}: {
  open: boolean;
  orgId: string;
  warehouseId: string;
  warehouseName?: string;
  editingLocation: WarehouseLocationItem | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const isEdit = Boolean(editingLocation);
  const [apiError, setApiError] = useState<string | null>(null);
  const form = useZodForm(createWarehouseLocationSchema, LOCATION_INITIAL);

  useEffect(() => {
    if (!open) return;
    setApiError(null);
    if (editingLocation) {
      form.reset({
        code: editingLocation.code,
        name: editingLocation.name,
        is_active: editingLocation.is_active,
      });
    } else {
      form.reset(LOCATION_INITIAL);
    }
  }, [open, editingLocation, form.reset]);

  const mutation = useMutation({
    mutationFn: (v: CreateWarehouseLocationValues) => {
      const trimmedCode = v.code.trim().toUpperCase();
      if (editingLocation) {
        return apiRequest(`/warehouses/${warehouseId}/locations/${editingLocation.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          body: {
            code: trimmedCode || undefined,
            name: v.name.trim(),
            is_active: v.is_active,
          },
        });
      }
      return apiRequest(`/warehouses/${warehouseId}/locations`, {
        method: 'POST',
        organizationId: orgId,
        body: {
          code: trimmedCode || undefined,
          name: v.name.trim(),
        },
      });
    },
    onSuccess: () => {
      toast.success(
        isEdit
          ? 'Lokasi rak/bin berhasil diperbarui.'
          : 'Lokasi rak/bin penyimpanan berhasil ditambahkan.',
      );
      setApiError(null);
      void qc.invalidateQueries({
        queryKey: ['inventory', orgId, 'warehouse-locations', warehouseId],
      });
      onClose();
    },
    onError: (e) => {
      const msg = describeApiError(
        e,
        isEdit ? 'Gagal memperbarui lokasi rak.' : 'Gagal menambah lokasi rak.',
      );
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
      title={
        isEdit
          ? `Ubah Lokasi Rak — ${editingLocation?.code}`
          : warehouseName
            ? `Tambah Lokasi Rak — ${warehouseName}`
            : 'Tambah Lokasi Rak & Bin'
      }
      description={
        isEdit
          ? 'Perbarui kode, nama lokasi penyimpanan, atau status aktif rak ini.'
          : 'Buat kode rak, lemari obat, atau chiller penyimpanan baru pada gudang terpilih.'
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
            form="warehouse-location-form"
            loading={mutation.isPending}
            iconLeft={isEdit ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          >
            {isEdit ? 'Simpan Perubahan' : 'Simpan Lokasi Rak'}
          </Button>
        </>
      }
    >
      <form
        id="warehouse-location-form"
        noValidate
        onSubmit={form.handleSubmit((v) => {
          setApiError(null);
          mutation.mutate(v);
        })}
        className="space-y-4"
      >
        {apiError && <Alert tone="danger">{apiError}</Alert>}

        <Field
          label={isEdit ? 'Kode Rak' : 'Kode Rak (Opsional)'}
          htmlFor="loc-code"
          error={form.errors.code}
          hint={
            isEdit
              ? 'Kode unik rak/bin pada gudang ini.'
              : 'Kosongkan untuk generate otomatis berformat RAK-<NAMA>.'
          }
        >
          <CodeInput
            id="loc-code"
            mode="upper"
            value={form.values.code}
            invalid={Boolean(form.errors.code)}
            placeholder="Otomatis dari nama lokasi (RAK-...)"
            onValueChange={(v) => form.setValue('code', v)}
            onBlur={() => form.blur('code')}
          />
        </Field>

        <Field label="Nama Lokasi" htmlFor="loc-name" required error={form.errors.name}>
          <Input
            id="loc-name"
            value={form.values.name}
            invalid={Boolean(form.errors.name)}
            placeholder="Chiller Vaksin 2–8°C"
            onChange={(e) => form.setValue('name', e.target.value)}
            onBlur={() => form.blur('name')}
          />
        </Field>

        {isEdit && (
          <CheckboxField
            name="loc_is_active"
            label="Lokasi Rak Aktif"
            description="Nonaktifkan rak jika sementara tidak digunakan untuk penyimpanan."
            checked={form.values.is_active}
            onChange={(e) => form.setValue('is_active', e.target.checked)}
          />
        )}
      </form>
    </Drawer>
  );
}
