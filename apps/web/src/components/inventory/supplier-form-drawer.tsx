'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { Drawer } from '@/components/ui/drawer';
import { CodeInput, Field, Input, NpwpInput, PhoneInput, Textarea } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { createSupplierSchema, type CreateSupplierValues } from './inventory.schemas';
import type { SupplierItem } from './inventory.types';

const SUPPLIER_INITIAL: CreateSupplierValues = {
  code: '',
  name: '',
  email: '',
  phone: '',
  address: '',
  tax_id: '',
  is_active: true,
};

export function SupplierFormDrawer({
  open,
  orgId,
  editingSupplier,
  onClose,
}: {
  open: boolean;
  orgId: string;
  editingSupplier: SupplierItem | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const isEdit = Boolean(editingSupplier);
  const [apiError, setApiError] = useState<string | null>(null);
  const form = useZodForm(createSupplierSchema, SUPPLIER_INITIAL);

  useEffect(() => {
    if (!open) return;
    setApiError(null);
    if (editingSupplier) {
      form.reset({
        code: editingSupplier.code,
        name: editingSupplier.name,
        email: editingSupplier.email ?? '',
        phone: editingSupplier.phone ?? '',
        address: editingSupplier.address ?? '',
        tax_id: editingSupplier.tax_id ?? '',
        is_active: editingSupplier.is_active !== false,
      });
    } else {
      form.reset(SUPPLIER_INITIAL);
    }
  }, [open, editingSupplier, form.reset]);

  const mutation = useMutation({
    mutationFn: (v: CreateSupplierValues) => {
      const trimmedCode = v.code.trim().toUpperCase();
      if (editingSupplier) {
        return apiRequest(`/suppliers/${editingSupplier.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          body: {
            code: trimmedCode || undefined,
            name: v.name.trim(),
            email: v.email.trim() || null,
            phone: v.phone.trim() || null,
            address: v.address.trim() || null,
            tax_id: v.tax_id.trim() || null,
            is_active: v.is_active,
          },
        });
      }
      return apiRequest('/suppliers', {
        method: 'POST',
        organizationId: orgId,
        body: {
          code: trimmedCode || undefined,
          name: v.name.trim(),
          email: v.email.trim() || undefined,
          phone: v.phone.trim() || undefined,
          address: v.address.trim() || undefined,
          tax_id: v.tax_id.trim() || undefined,
        },
      });
    },
    onSuccess: () => {
      toast.success(
        isEdit ? 'Data pemasok berhasil diperbarui.' : 'Pemasok baru berhasil ditambahkan.',
      );
      setApiError(null);
      void qc.invalidateQueries({ queryKey: ['procurement', orgId, 'suppliers'] });
      onClose();
    },
    onError: (err) => {
      const msg = describeApiError(
        err,
        isEdit ? 'Gagal memperbarui pemasok.' : 'Gagal menambahkan pemasok.',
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
      title={isEdit ? `Ubah Pemasok — ${editingSupplier?.name}` : 'Tambah Pemasok Baru'}
      description={
        isEdit
          ? 'Perbarui kode, nama, kontak, alamat, NPWP, atau status aktif pemasok.'
          : 'Simpan data pemasok resmi obat hewan, pakan, dan bahan habis pakai.'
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
            form="supplier-form"
            loading={mutation.isPending}
            iconLeft={isEdit ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          >
            {isEdit ? 'Simpan Perubahan' : 'Simpan Pemasok'}
          </Button>
        </>
      }
    >
      <form
        id="supplier-form"
        noValidate
        onSubmit={form.handleSubmit((v) => {
          setApiError(null);
          mutation.mutate(v);
        })}
        className="space-y-4"
      >
        {apiError && <Alert tone="danger">{apiError}</Alert>}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={isEdit ? 'Kode Pemasok' : 'Kode Pemasok (Opsional)'}
            htmlFor="sup-code"
            error={form.errors.code}
            hint={
              isEdit
                ? 'Kode unik pemasok pada organisasi.'
                : 'Kosongkan untuk generate otomatis SUP-<NAMA>-01.'
            }
          >
            <CodeInput
              id="sup-code"
              mode="upper"
              value={form.values.code}
              invalid={Boolean(form.errors.code)}
              placeholder="Otomatis dari nama pemasok (SUP-...)"
              onValueChange={(v) => form.setValue('code', v)}
              onBlur={() => form.blur('code')}
            />
          </Field>
          <Field label="Nama Pemasok" htmlFor="sup-name" required error={form.errors.name}>
            <Input
              id="sup-name"
              value={form.values.name}
              invalid={Boolean(form.errors.name)}
              placeholder="PT Distribusi Veteriner Nusantara"
              onChange={(e) => form.setValue('name', e.target.value)}
              onBlur={() => form.blur('name')}
            />
          </Field>
          <Field label="Email (Opsional)" htmlFor="sup-email" error={form.errors.email}>
            <Input
              id="sup-email"
              type="email"
              value={form.values.email}
              invalid={Boolean(form.errors.email)}
              placeholder="order@supplier.co.id"
              onChange={(e) => form.setValue('email', e.target.value)}
              onBlur={() => form.blur('email')}
            />
          </Field>
          <Field
            label="Telepon / WhatsApp (Opsional)"
            htmlFor="sup-phone"
            error={form.errors.phone}
          >
            <PhoneInput
              id="sup-phone"
              value={form.values.phone}
              invalid={Boolean(form.errors.phone)}
              placeholder="021-5550192 / 0812..."
              onValueChange={(v) => form.setValue('phone', v)}
              onBlur={() => form.blur('phone')}
            />
          </Field>
          <Field label="NPWP (Opsional)" htmlFor="sup-tax" error={form.errors.tax_id}>
            <NpwpInput
              id="sup-tax"
              value={form.values.tax_id}
              invalid={Boolean(form.errors.tax_id)}
              placeholder="01.234.567.8-901.000"
              onValueChange={(v) => form.setValue('tax_id', v)}
              onBlur={() => form.blur('tax_id')}
            />
          </Field>
        </div>

        <Field label="Alamat (Opsional)" htmlFor="sup-addr" error={form.errors.address}>
          <Textarea
            id="sup-addr"
            rows={3}
            value={form.values.address}
            invalid={Boolean(form.errors.address)}
            placeholder="Jl. Industri Farmasi No. 10, Jakarta"
            onChange={(e) => form.setValue('address', e.target.value)}
            onBlur={() => form.blur('address')}
          />
        </Field>

        {isEdit && (
          <CheckboxField
            name="sup_is_active"
            label="Pemasok Aktif"
            description="Nonaktifkan pemasok jika sudah tidak bekerja sama namun riwayat PO masih perlu disimpan."
            checked={form.values.is_active}
            onChange={(e) => form.setValue('is_active', e.target.checked)}
          />
        )}
      </form>
    </Drawer>
  );
}
