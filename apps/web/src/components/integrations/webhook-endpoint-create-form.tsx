'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Alert, ErrorState, Skeleton } from '@/components/ui/feedback';
import { CheckboxField, Field, Input } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { createWebhookSchema } from './integrations.schemas';
import type {
  WebhookEndpointCreateFormProps,
  WebhookEndpointItem,
  WebhookEventCatalogEntry,
} from './integrations.types';
import { WebhookSecretCreatedCard } from './webhook-secret-created-card';

export function WebhookEndpointCreateForm({
  orgId,
  orgSlug,
  embedded = false,
  formId,
  hideFooter = false,
  onSubmittingChange,
  onSecretCreatedChange,
  onSuccess,
  onCancel,
}: WebhookEndpointCreateFormProps & {
  embedded?: boolean;
  formId?: string;
  hideFooter?: boolean;
  onSubmittingChange?: (submitting: boolean) => void;
  onSecretCreatedChange?: (hasSecret: boolean) => void;
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/integrations/webhooks`;
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    'invoice.issued',
    'payment.settled',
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
    retry: false,
  });

  const groupedCatalog = useMemo(() => {
    const map = new Map<string, WebhookEventCatalogEntry[]>();
    for (const ev of catalogQuery.data ?? []) {
      const list = map.get(ev.category) ?? [];
      list.push(ev);
      map.set(ev.category, list);
    }
    return [...map.entries()];
  }, [catalogQuery.data]);

  const form = useZodForm(createWebhookSchema, {
    url: '',
    events_csv: 'invoice.issued,payment.settled',
  });

  function updateSelectedEvents(next: string[]) {
    const unique = [...new Set(next)];
    setSelectedEvents(unique);
    form.setValue('events_csv', unique.join(','));
  }

  function toggleEvent(code: string) {
    const next = selectedEvents.includes(code)
      ? selectedEvents.filter((item) => item !== code)
      : [...selectedEvents, code];
    updateSelectedEvents(next);
  }

  function selectAllInGroup(codes: string[]) {
    updateSelectedEvents([...selectedEvents, ...codes]);
  }

  function clearGroup(codes: string[]) {
    const toRemove = new Set(codes);
    updateSelectedEvents(selectedEvents.filter((c) => !toRemove.has(c)));
  }

  const createMut = useMutation({
    mutationFn: async (vals: typeof form.values) => {
      const events = [...new Set(selectedEvents)];
      const res = await apiRequest<WebhookEndpointItem>('/webhook-endpoints', {
        method: 'POST',
        organizationId: orgId,
        body: { url: vals.url.trim(), subscribed_events: events },
      });
      return res.data;
    },
    onSuccess: async (data) => {
      setErrMsg(null);
      await qc.invalidateQueries({ queryKey: ['webhook-endpoints', orgId] });
      if (data.signing_secret_once) {
        setCreatedSecret(data.signing_secret_once);
        toast.success('Endpoint webhook terdaftar. Simpan signing secret yang tampil.');
      } else {
        toast.success('Endpoint webhook berhasil didaftarkan.');
        if (onSuccess) {
          onSuccess();
        } else {
          router.push(backHref);
        }
      }
    },
    onError: (e: unknown) => setErrMsg(describeApiError(e, 'Gagal mendaftarkan endpoint webhook.')),
  });

  useEffect(() => {
    onSubmittingChange?.(createMut.isPending);
    return () => onSubmittingChange?.(false);
  }, [createMut.isPending, onSubmittingChange]);

  useEffect(() => {
    onSecretCreatedChange?.(Boolean(createdSecret));
    return () => onSecretCreatedChange?.(false);
  }, [createdSecret, onSecretCreatedChange]);

  const content = createdSecret ? (
    <WebhookSecretCreatedCard
      secret={createdSecret}
      backHref={backHref}
      onDone={onSuccess}
      hideAction={hideFooter}
    />
  ) : (
    <form
      id={formId}
      noValidate
      className="space-y-5"
      onSubmit={form.handleSubmit((v) => createMut.mutate(v))}
    >
      {errMsg && <Alert tone="danger">{errMsg}</Alert>}
      <Field
        label="Alamat tujuan aman (HTTPS)"
        hint="Wajib HTTPS publik. Alamat localhost, IP privat, dan metadata internal diblokir otomatis (anti-SSRF)."
        error={form.errors.url}
        required
      >
        <Input
          value={form.values.url}
          hasError={Boolean(form.errors.url)}
          onChange={(e) => form.setValue('url', e.target.value)}
          placeholder="https://erp.klinikanda.id/notifikasi"
        />
      </Field>

      <fieldset className="space-y-3">
        <legend className="text-[13px] font-semibold text-ink">
          Pilih event sistem yang dipantau ({selectedEvents.length} dipilih)
        </legend>

        {catalogQuery.isError ? (
          <ErrorState error={catalogQuery.error} onRetry={() => void catalogQuery.refetch()} />
        ) : catalogQuery.isLoading ? (
          <Skeleton className="h-36 w-full" />
        ) : (
          <div className="space-y-3">
            {groupedCatalog.map(([category, events]) => {
              const codes = events.map((e) => e.code);
              const selectedCount = codes.filter((c) => selectedEvents.includes(c)).length;
              return (
                <div
                  key={category}
                  className="rounded-xl border border-line bg-paper/40 p-3.5"
                >
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-forest-800">
                      {category} ({selectedCount}/{events.length})
                    </span>
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => selectAllInGroup(codes)}
                        className="font-medium text-forest-700 hover:underline"
                      >
                        Pilih Semua
                      </button>
                      <span className="text-line-strong">·</span>
                      <button
                        type="button"
                        onClick={() => clearGroup(codes)}
                        className="font-medium text-ink-mute hover:text-ink hover:underline"
                      >
                        Bersihkan
                      </button>
                    </div>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {events.map((ev) => (
                      <CheckboxField
                        key={ev.code}
                        name={`wh-ev-${ev.code}`}
                        label={ev.label}
                        description={`${ev.code} — ${ev.description}`}
                        checked={selectedEvents.includes(ev.code)}
                        onChange={() => toggleEvent(ev.code)}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {form.errors.events_csv && (
          <p className="text-xs text-danger-600">{form.errors.events_csv}</p>
        )}
      </fieldset>

      {!hideFooter && (
        <FormPageActions
          cancelHref={backHref}
          onCancel={onCancel}
          submitLabel="Daftarkan tujuan"
          loading={createMut.isPending}
        />
      )}
    </form>
  );

  if (embedded) return content;

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke integrasi"
      title="Tambah tujuan notifikasi sistem"
      description="Hubungkan alamat sistem eksternal aman untuk menerima pembaruan transaksi otomatis."
    >
      {content}
    </FormPageLayout>
  );
}
