'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Field, Input, Textarea } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { CUSTOMER_FORM_INITIAL } from './customers.constants';
import { customerFormSchema, type CustomerFormValues } from './customers.schemas';
import type { CustomerItem } from './customers.types';

export function CustomerForm({
  orgId,
  orgSlug,
  editingCustomer,
}: {
  orgId: string;
  orgSlug: string;
  editingCustomer?: CustomerItem | null;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isEdit = Boolean(editingCustomer);
  const backHref = `/org/${orgSlug}/customers`;

  const form = useZodForm(customerFormSchema, CUSTOMER_FORM_INITIAL);
  const resetForm = form.reset;

  useEffect(() => {
    if (editingCustomer) {
      const primaryAddr = editingCustomer.addresses?.[0];
      resetForm({
        full_name: editingCustomer.full_name,
        email: editingCustomer.email ?? '',
        phone: editingCustomer.phone ?? '',
        notes: editingCustomer.notes ?? '',
        address_line1: primaryAddr?.line1 ?? '',
        address_city: primaryAddr?.city ?? '',
      });
    } else {
      resetForm(CUSTOMER_FORM_INITIAL);
    }
  }, [editingCustomer, resetForm]);

  const mutation = useMutation({
    mutationFn: (values: CustomerFormValues) => {
      const body: Record<string, unknown> = {
        full_name: values.full_name.trim(),
        email: values.email?.trim() ? values.email.trim() : isEdit ? null : undefined,
        phone: values.phone?.trim() ? values.phone.trim() : isEdit ? null : undefined,
        notes: values.notes?.trim() ? values.notes.trim() : isEdit ? null : undefined,
      };
      if (values.address_line1?.trim()) {
        body.addresses = [
          {
            label: 'HOME',
            line1: values.address_line1.trim(),
            city: values.address_city?.trim() || undefined,
            is_primary: true,
          },
        ];
      }
      if (editingCustomer) {
        return apiRequest<CustomerItem>(`/customers/${editingCustomer.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          body,
        });
      }
      return apiRequest<CustomerItem>('/customers', {
        method: 'POST',
        organizationId: orgId,
        body,
      });
    },
    onSuccess: () => {
      toast.success(
        isEdit ? 'Data pelanggan berhasil diperbarui.' : 'Pelanggan baru berhasil ditambahkan.',
      );
      void queryClient.invalidateQueries({ queryKey: ['customers', orgId] });
      router.push(backHref);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyimpan data pelanggan.')),
  });

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke daftar pelanggan"
      title={isEdit ? 'Ubah data pelanggan' : 'Informasi pelanggan baru'}
      description="Kode pelanggan dibuat otomatis dan dapat digunakan lintas cabang."
    >
      <form
        noValidate
        onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
        className="space-y-4"
      >
        <Field label="Nama lengkap" htmlFor="cust-full-name" required error={form.errors.full_name}>
          <Input
            id="cust-full-name"
            placeholder="Contoh: Siti Rahmawati"
            invalid={Boolean(form.errors.full_name)}
            value={form.values.full_name}
            onChange={(e) => form.setValue('full_name', e.target.value)}
            onBlur={() => form.touch('full_name')}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nomor telepon / WhatsApp" htmlFor="cust-phone" error={form.errors.phone}>
            <Input
              id="cust-phone"
              placeholder="0812xxxxxxxx"
              invalid={Boolean(form.errors.phone)}
              value={form.values.phone ?? ''}
              onChange={(e) => form.setValue('phone', e.target.value)}
              onBlur={() => form.touch('phone')}
            />
          </Field>

          <Field label="Email" htmlFor="cust-email" error={form.errors.email}>
            <Input
              id="cust-email"
              type="email"
              placeholder="nama@contoh.id"
              invalid={Boolean(form.errors.email)}
              value={form.values.email ?? ''}
              onChange={(e) => form.setValue('email', e.target.value)}
              onBlur={() => form.touch('email')}
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Alamat utama" htmlFor="cust-addr" error={form.errors.address_line1}>
            <Input
              id="cust-addr"
              placeholder="Jl. Melati No. 12"
              value={form.values.address_line1 ?? ''}
              onChange={(e) => form.setValue('address_line1', e.target.value)}
            />
          </Field>

          <Field label="Kota / Kabupaten" htmlFor="cust-city" error={form.errors.address_city}>
            <Input
              id="cust-city"
              placeholder="Jakarta Selatan"
              value={form.values.address_city ?? ''}
              onChange={(e) => form.setValue('address_city', e.target.value)}
            />
          </Field>
        </div>

        <Field label="Catatan pelanggan" htmlFor="cust-notes" error={form.errors.notes}>
          <Textarea
            id="cust-notes"
            rows={3}
            placeholder="Preferensi kontak, catatan khusus kunjungan..."
            value={form.values.notes ?? ''}
            onChange={(e) => form.setValue('notes', e.target.value)}
          />
        </Field>

        <FormPageActions
          cancelHref={backHref}
          submitLabel={isEdit ? 'Simpan perubahan' : 'Simpan pelanggan'}
          loading={mutation.isPending}
        />
      </form>
    </FormPageLayout>
  );
}
