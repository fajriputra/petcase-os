'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { WHATSAPP_ADAPTER_OPTIONS } from './integrations.constants';
import { createWhatsappSchema } from './integrations.schemas';

export function WhatsappChannelCreateForm({ orgId, orgSlug }: { orgId: string; orgSlug: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/integrations`;
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const form = useZodForm(createWhatsappSchema, {
    adapter_type: 'WHATSAPP_CLOUD_OFFICIAL',
    phone_number_display: '',
    sender_identifier: '',
    accept_opt_in_policy: true,
  });

  const createMut = useMutation({
    mutationFn: async (vals: typeof form.values) => {
      await apiRequest('/integrations/whatsapp', {
        method: 'POST',
        organizationId: orgId,
        body: { ...vals, connection_status: 'CONNECTED' },
      });
    },
    onSuccess: async () => {
      setErrMsg(null);
      toast.success('Nomor WhatsApp bisnis berhasil dihubungkan.');
      await qc.invalidateQueries({ queryKey: ['whatsapp-channels', orgId] });
      router.push(backHref);
    },
    onError: (e: Error) => setErrMsg(e.message),
  });

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke integrasi"
      title="Hubungkan nomor WhatsApp"
      description="Gunakan nomor WhatsApp bisnis untuk pengingat janji temu dan notifikasi pelanggan."
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((v) => createMut.mutate(v))}
      >
        {errMsg && <Alert tone="danger">{errMsg}</Alert>}
        <Field label="Jenis koneksi">
          <Select
            placeholder="Pilih jenis koneksi…"
            value={form.values.adapter_type}
            options={WHATSAPP_ADAPTER_OPTIONS}
            onChange={(e) =>
              form.setValue(
                'adapter_type',
                e.target.value as 'WHATSAPP_CLOUD_OFFICIAL' | 'CUSTOM_WEBHOOK_GATEWAY',
              )
            }
          />
        </Field>
        <Field label="Nomor WhatsApp" error={form.errors.phone_number_display} required>
          <Input
            value={form.values.phone_number_display}
            hasError={Boolean(form.errors.phone_number_display)}
            onChange={(e) => form.setValue('phone_number_display', e.target.value)}
            placeholder="+62 812-3456-7890"
          />
        </Field>
        <Field label="ID nomor pengirim" error={form.errors.sender_identifier} required>
          <Input
            placeholder="Masukkan id nomor pengirim"
            value={form.values.sender_identifier}
            hasError={Boolean(form.errors.sender_identifier)}
            onChange={(e) => form.setValue('sender_identifier', e.target.value)}
          />
        </Field>
        <label className="flex items-start gap-2.5 rounded-lg border border-line bg-paper/40 p-3 text-xs leading-relaxed text-ink">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={form.values.accept_opt_in_policy}
            onChange={(e) => form.setValue('accept_opt_in_policy', e.target.checked)}
          />
          Saya menyetujui kebijakan persetujuan pesan pelanggan dan menjaga kerahasiaan rincian
          rekam medis.
        </label>
        <FormPageActions
          cancelHref={backHref}
          submitLabel="Simpan kanal"
          loading={createMut.isPending}
        />
      </form>
    </FormPageLayout>
  );
}
