'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert, Skeleton } from '@/components/ui/feedback';
import { CheckboxField, Field, Input } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { createWebhookSchema } from './integrations.schemas';
import type {
  WebhookEndpointCreateFormProps,
  WebhookEndpointItem,
  WebhookEventCatalogEntry,
} from './integrations.types';
import { WebhookSecretCreatedCard } from './webhook-secret-created-card';

export function WebhookEndpointCreateForm({ orgId, orgSlug }: WebhookEndpointCreateFormProps) {
  const router = useRouter();
  const qc = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/integrations`;
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    'invoice.issued',
    'payment.succeeded',
  ]);

  const catalogQuery = useQuery({
    queryKey: ['webhook-event-catalog', orgId],
    staleTime: 15 * 60_000,
    queryFn: async () =>
      (
        await apiRequest<WebhookEventCatalogEntry[]>('/webhook-endpoints/event-catalog', {
          organizationId: orgId,
        })
      ).data,
  });

  const form = useZodForm(createWebhookSchema, {
    url: '',
    events_csv: 'invoice.issued,payment.succeeded',
  });

  function toggleEvent(code: string) {
    setSelectedEvents((prev) => {
      const next = prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code];
      form.setValue('events_csv', next.join(','));
      return next;
    });
  }

  const createMut = useMutation({
    mutationFn: async (vals: typeof form.values) => {
      const events = [
        ...new Set([
          ...selectedEvents,
          ...vals.events_csv
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        ]),
      ];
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
        <WebhookSecretCreatedCard secret={createdSecret} backHref={backHref} />
      ) : (
        <form
          noValidate
          className="space-y-5"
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

          <fieldset className="space-y-2.5">
            <legend className="text-[13px] font-medium text-ink">
              Pilih kejadian sistem yang ingin dipantau ({selectedEvents.length} dipilih)
            </legend>
            {catalogQuery.isLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {(catalogQuery.data ?? []).map((ev) => (
                  <CheckboxField
                    key={ev.code}
                    name={`wh-ev-${ev.code}`}
                    label={`${ev.label} (${ev.category})`}
                    description={ev.description}
                    checked={selectedEvents.includes(ev.code)}
                    onChange={() => toggleEvent(ev.code)}
                  />
                ))}
              </div>
            )}
            {form.errors.events_csv && (
              <p className="text-xs text-danger-600">{form.errors.events_csv}</p>
            )}
          </fieldset>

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
