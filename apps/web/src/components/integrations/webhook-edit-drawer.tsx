'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Alert, ErrorState, Skeleton } from '@/components/ui/feedback';
import { CheckboxField, Field, Input } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import type { WebhookEndpointItem, WebhookEventCatalogEntry } from './integrations.types';

const EDIT_FORM_ID = 'webhook-endpoint-edit-form';

export function WebhookEditDrawer({
  orgId,
  endpoint,
  onClose,
}: {
  orgId: string;
  endpoint: WebhookEndpointItem | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [url, setUrl] = useState('');
  const [selectedEvents, setSelectedEvents] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const catalogQuery = useQuery({
    queryKey: ['webhook-event-catalog', orgId],
    enabled: Boolean(endpoint),
    staleTime: 15 * 60_000,
    queryFn: async () =>
      (
        await apiRequest<WebhookEventCatalogEntry[]>('/webhook-endpoints/event-catalog', {
          organizationId: orgId,
        })
      ).data,
    retry: false,
  });

  useEffect(() => {
    if (!endpoint) return;
    setUrl(endpoint.url);
    setSelectedEvents(endpoint.subscribed_events);
    setIsActive(endpoint.is_active);
    setErrMsg(null);
  }, [endpoint]);

  const groupedCatalog = useMemo(() => {
    const map = new Map<string, WebhookEventCatalogEntry[]>();
    for (const ev of catalogQuery.data ?? []) {
      const list = map.get(ev.category) ?? [];
      list.push(ev);
      map.set(ev.category, list);
    }
    return [...map.entries()];
  }, [catalogQuery.data]);

  const updateMut = useMutation({
    mutationFn: () =>
      apiRequest(`/webhook-endpoints/${endpoint!.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        body: {
          url: url.trim(),
          subscribed_events: [...new Set(selectedEvents)],
          is_active: isActive,
        },
      }),
    onSuccess: async () => {
      toast.success('Perubahan endpoint webhook berhasil disimpan.');
      await qc.invalidateQueries({ queryKey: ['webhook-endpoints', orgId] });
      onClose();
    },
    onError: (err) => setErrMsg(describeApiError(err, 'Gagal memperbarui endpoint webhook.')),
  });

  function toggleEvent(code: string) {
    setSelectedEvents((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = url.trim();
    if (!trimmed.startsWith('https://')) {
      setErrMsg('URL webhook wajib menggunakan protokol HTTPS.');
      return;
    }
    if (selectedEvents.length === 0) {
      setErrMsg('Pilih minimal 1 event webhook yang ingin dipantau.');
      return;
    }
    setErrMsg(null);
    updateMut.mutate();
  }

  return (
    <Drawer
      open={Boolean(endpoint)}
      onClose={() => {
        if (!updateMut.isPending) onClose();
      }}
      size="lg"
      title="Ubah Endpoint Webhook"
      description="Perbarui URL HTTPS tujuan, daftar event berlangganan, atau aktifkan kembali circuit breaker."
      footer={
        <>
          <Button type="button" variant="secondary" disabled={updateMut.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form={EDIT_FORM_ID} loading={updateMut.isPending}>
            Simpan Perubahan
          </Button>
        </>
      }
    >
      {endpoint && (
        <form id={EDIT_FORM_ID} noValidate onSubmit={handleSubmit} className="space-y-5">
          {errMsg && <Alert tone="danger">{errMsg}</Alert>}

          <Field label="Alamat tujuan aman (HTTPS)" required>
            <Input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://erp.klinikanda.id/notifikasi"
            />
          </Field>

          <CheckboxField
            name="wh-edit-active"
            label="Endpoint webhook aktif"
            description="Mengaktifkan kembali endpoint juga otomatis mereset hitungan kegagalan circuit breaker menjadi 0/10."
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
          />

          <fieldset className="space-y-3">
            <legend className="text-[13px] font-semibold text-ink">
              Event berlangganan ({selectedEvents.length} dipilih)
            </legend>
            {selectedEvents.includes('*') && (
              <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-line-strong bg-paper/70 p-3.5">
                <CheckboxField
                  name="wh-edit-ev-wildcard"
                  label="Semua Event (*)"
                  description="Langganan wildcard aktif — semua jenis event akan dikirim ke endpoint ini. Hapus centang untuk mengganti ke event spesifik saja."
                  checked={selectedEvents.includes('*')}
                  onChange={() => toggleEvent('*')}
                />
                <button
                  type="button"
                  onClick={() => toggleEvent('*')}
                  className="shrink-0 rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-medium text-ink-mute transition-colors hover:border-line-strong hover:text-ink"
                >
                  Hapus (*)
                </button>
              </div>
            )}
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
                            onClick={() =>
                              setSelectedEvents((prev) => [...new Set([...prev, ...codes])])
                            }
                            className="font-medium text-forest-700 hover:underline"
                          >
                            Pilih Semua
                          </button>
                          <span className="text-line-strong">·</span>
                          <button
                            type="button"
                            onClick={() => {
                              const rm = new Set(codes);
                              setSelectedEvents((prev) => prev.filter((c) => !rm.has(c)));
                            }}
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
                            name={`wh-edit-ev-${ev.code}`}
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
          </fieldset>
        </form>
      )}
    </Drawer>
  );
}
