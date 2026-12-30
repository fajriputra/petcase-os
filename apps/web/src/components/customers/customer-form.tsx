'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { IndonesiaRegionFields } from '@/components/shared/indonesia-region-fields';
import { EMPTY_INDONESIA_REGION } from '@/components/shared/indonesia-region-fields.constants';
import type { IndonesiaRegionValue } from '@/components/shared/indonesia-region-fields.types';
import { Field, Input, PhoneInput, Textarea } from '@/components/ui/field';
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
  embedded = false,
  formId,
  hideFooter = false,
  onSubmittingChange,
  onSuccess,
  onCancel,
}: {
  orgId: string;
  orgSlug: string;
  editingCustomer?: CustomerItem | null;
  embedded?: boolean;
  formId?: string;
  hideFooter?: boolean;
  onSubmittingChange?: (submitting: boolean) => void;
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isEdit = Boolean(editingCustomer);
  const backHref = `/org/${orgSlug}/customers`;

  const form = useZodForm(customerFormSchema, CUSTOMER_FORM_INITIAL);
  const resetForm = form.reset;
  const [region, setRegion] = useState<IndonesiaRegionValue>({ ...EMPTY_INDONESIA_REGION });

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
      setRegion({
        province: primaryAddr?.province ?? '',
        city: primaryAddr?.city ?? '',
        district: primaryAddr?.district ?? '',
        subdistrict: primaryAddr?.subdistrict ?? '',
        postalCode: primaryAddr?.postal_code ?? '',
        biteshipAreaId: primaryAddr?.biteship_area_id ?? '',
      });
    } else {
      resetForm(CUSTOMER_FORM_INITIAL);
      setRegion({ ...EMPTY_INDONESIA_REGION });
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
            province: region.province || undefined,
            city: region.city || values.address_city?.trim() || undefined,
            district: region.district || undefined,
            subdistrict: region.subdistrict || undefined,
            postal_code: region.postalCode || undefined,
            biteship_area_id: region.biteshipAreaId || undefined,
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
      if (onSuccess) {
        onSuccess();
      } else {
        router.push(backHref);
      }
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyimpan data pelanggan.')),
  });

  useEffect(() => {
    onSubmittingChange?.(mutation.isPending);
    return () => onSubmittingChange?.(false);
  }, [mutation.isPending, onSubmittingChange]);

  const formBody = (
    <form
      id={formId}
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
            <PhoneInput
              id="cust-phone"
              placeholder="0812xxxxxxxx"
              invalid={Boolean(form.errors.phone)}
              value={form.values.phone ?? ''}
              onValueChange={(v) => form.setValue('phone', v)}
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

        <Field label="Alamat jalan utama" htmlFor="cust-addr" error={form.errors.address_line1}>
          <Input
            id="cust-addr"
            placeholder="Jl. Melati No. 12"
            value={form.values.address_line1 ?? ''}
            onChange={(e) => form.setValue('address_line1', e.target.value)}
          />
        </Field>

        <div className="rounded-xl border border-line bg-paper/40 p-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-forest-800">
            Wilayah Alamat Pelanggan
          </p>
          <IndonesiaRegionFields
            idPrefix="cust-reg"
            value={region}
            onChange={(next) => {
              setRegion(next);
              form.setValue('address_city', next.city);
            }}
          />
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

        {!hideFooter && (
          <FormPageActions
            cancelHref={backHref}
            onCancel={onCancel}
            submitLabel={isEdit ? 'Simpan perubahan' : 'Simpan pelanggan'}
            loading={mutation.isPending}
          />
        )}
      </form>
  );

  if (embedded) return formBody;

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke daftar pelanggan"
      title={isEdit ? 'Ubah data pelanggan' : 'Informasi pelanggan baru'}
      description="Kode pelanggan dibuat otomatis dan dapat digunakan lintas cabang."
    >
      {formBody}
    </FormPageLayout>
  );
}
