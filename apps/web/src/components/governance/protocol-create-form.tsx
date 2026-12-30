'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Field, Input, Select } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { PROTOCOL_CATEGORY_OPTIONS } from './governance.constants';
import { createProtocolSchema } from './governance.schemas';

export function ProtocolCreateForm({
  orgId,
  orgSlug,
  embedded = false,
  formId,
  hideFooter = false,
  onSubmittingChange,
  onSuccess,
  onCancel,
}: {
  orgId: string;
  orgSlug: string;
  embedded?: boolean;
  formId?: string;
  hideFooter?: boolean;
  onSubmittingChange?: (submitting: boolean) => void;
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const backHref = `/org/${orgSlug}/governance/protocols`;

  const form = useZodForm(createProtocolSchema, {
    code: '',
    title: '',
    category: 'TRIAGE',
  });

  const createMut = useMutation({
    mutationFn: async (vals: typeof form.values) => {
      await apiRequest('/clinical-protocols', {
        method: 'POST',
        organizationId: orgId,
        body: vals,
      });
    },
    onSuccess: async () => {
      toast.success('Protokol klinik berhasil ditambahkan.');
      await qc.invalidateQueries({ queryKey: ['clinical-protocols', orgId] });
      if (onSuccess) {
        onSuccess();
      } else {
        router.push(backHref);
      }
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyimpan protokol.')),
  });

  useEffect(() => {
    onSubmittingChange?.(createMut.isPending);
    return () => onSubmittingChange?.(false);
  }, [createMut.isPending, onSubmittingChange]);

  const formBody = (
    <form
      id={formId}
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit((v) => createMut.mutate(v))}
    >
        <Field label="Kode protokol" error={form.errors.code} required>
          <Input
            value={form.values.code}
            hasError={Boolean(form.errors.code)}
            onChange={(e) => form.setValue('code', e.target.value)}
            placeholder="SOP-TRIASE-01"
          />
        </Field>
        <Field label="Judul protokol" error={form.errors.title} required>
          <Input
            placeholder="Masukkan judul protokol"
            value={form.values.title}
            hasError={Boolean(form.errors.title)}
            onChange={(e) => form.setValue('title', e.target.value)}
          />
        </Field>
        <Field label="Kategori">
          <Select
            placeholder="Pilih kategori…"
            value={form.values.category}
            options={PROTOCOL_CATEGORY_OPTIONS}
            onChange={(e) =>
              form.setValue(
                'category',
                e.target.value as 'TRIAGE' | 'SURGERY_CHECKLIST' | 'MONITORING' | 'ANESTHESIA',
              )
            }
          />
        </Field>
        {!hideFooter && (
          <FormPageActions
            cancelHref={backHref}
            onCancel={onCancel}
            submitLabel="Simpan protokol"
            loading={createMut.isPending}
          />
        )}
      </form>
  );

  if (embedded) return formBody;

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke tata kelola"
      title="Tambah protokol & SOP klinik"
      description="Catat standar operasional yang berlaku di seluruh cabang."
    >
      {formBody}
    </FormPageLayout>
  );
}
