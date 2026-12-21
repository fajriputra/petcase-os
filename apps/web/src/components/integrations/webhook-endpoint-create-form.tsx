'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { createWebhookSchema } from './integrations.schemas';
import type { WebhookEndpointItem } from './integrations.types';

export function WebhookEndpointCreateForm({ orgId, orgSlug }: { orgId: string; orgSlug: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/integrations`;
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);

  const form = useZodForm(createWebhookSchema, {
    url: '',
    events_csv: 'invoice.issued,payment.succeeded',
  });

  const createMut = useMutation({
    mutationFn: async (vals: typeof form.values) => {
      const events = vals.events_csv
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await apiRequest<WebhookEndpointItem>('/webhook-endpoints', {
        method: 'POST',
        organizationId: orgId,
        body: { url: vals.url, subscribed_events: events },
      });
      return res.data;
    },
    onSuccess: async (data) => {
      setErrMsg(null);
      await qc.invalidateQueries({ queryKey: ['webhook-endpoints', orgId] });
      if (data.signing_secret_once) {
        setCreatedSecret(data.signing_secret_once);
        toast.success('Tujuan notifikasi terdaftar. Simpan kunci verifikasi yang tampil.');
      } else {
        toast.success('Tujuan notifikasi berhasil didaftarkan.');
        router.push(backHref);
      }
    },
    onError: (e: Error) => setErrMsg(e.message),
  });

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke integrasi"
      title="Tambah tujuan notifikasi sistem"
      description="Hubungkan alamat sistem eksternal aman untuk menerima pembaruan transaksi otomatis."
    >
      {createdSecret ? (
        <div className="space-y-4">
          <Alert tone="ok">
            <p className="font-semibold">
              Kunci verifikasi hanya ditampilkan sekali â€” harap salin dan simpan sekarang:
            </p>
            <code className="mt-2 block break-all rounded bg-white/80 p-2 font-mono text-xs text-ink">
              {createdSecret}
            </code>
          </Alert>
          <div className="flex justify-end">
            <Link
              href={backHref}
              className="inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-paper hover:bg-forest-800"
            >
              Selesai & kembali
            </Link>
          </div>
        </div>
      ) : (
        <form
          noValidate
          className="space-y-4"
          onSubmit={form.handleSubmit((v) => createMut.mutate(v))}
        >
          {errMsg && <Alert tone="danger">{errMsg}</Alert>}
          <Field label="Alamat tujuan aman (HTTPS)" error={form.errors.url} required>
            <Input
              value={form.values.url}
              hasError={Boolean(form.errors.url)}
              onChange={(e) => form.setValue('url', e.target.value)}
              placeholder="https://erp.klinikanda.id/notifikasi"
            />
          </Field>
          <Field
            label="Jenis kejadian (pisahkan dengan koma)"
            error={form.errors.events_csv}
            required
          >
            <Input
              placeholder="Masukkan jenis kejadian (pisahkan dengan koma)"
              value={form.values.events_csv}
              hasError={Boolean(form.errors.events_csv)}
              onChange={(e) => form.setValue('events_csv', e.target.value)}
            />
          </Field>
          <FormPageActions
            cancelHref={backHref}
            submitLabel="Daftarkan tujuan"
            loading={createMut.isPending}
          />
        </form>
      )}
    </FormPageLayout>
  );
}
