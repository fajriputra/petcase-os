'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  KeyRound,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plug,
  Plus,
  Radio,
  Search,
  Trash2,
  Webhook,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { toast } from '@/stores/toast.store';
import type { WebhookEndpointItem, WebhookTestPingResult } from './integrations.types';
import { WebhookDeliveriesDrawer } from './webhook-deliveries-drawer';
import { WebhookEditDrawer } from './webhook-edit-drawer';
import { WebhookEndpointCreateForm } from './webhook-endpoint-create-form';
import { WebhookSecretCreatedCard } from './webhook-secret-created-card';

export function WebhookEndpointsPanel({ orgId, orgSlug }: { orgId: string; orgSlug: string }) {
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [secretCreated, setSecretCreated] = useState(false);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const pagination = useServerPagination(10, debouncedSearch.trim());

  const [editingEndpoint, setEditingEndpoint] = useState<WebhookEndpointItem | null>(null);
  const [deliveriesEndpoint, setDeliveriesEndpoint] = useState<WebhookEndpointItem | null>(null);
  const [pendingRotate, setPendingRotate] = useState<WebhookEndpointItem | null>(null);
  const [rotatedSecret, setRotatedSecret] = useState<{ url: string; secret: string } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<WebhookEndpointItem | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);

  const whQuery = useQuery({
    queryKey: [
      'webhook-endpoints',
      orgId,
      debouncedSearch.trim(),
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      const res = await apiRequest<WebhookEndpointItem[]>(`/webhook-endpoints?${qs.toString()}`, {
        organizationId: orgId,
      });
      return { items: extractList<WebhookEndpointItem>(res.data), meta: res.meta };
    },
    retry: false,
  });

  const toggleMut = useMutation({
    mutationFn: (ep: WebhookEndpointItem) =>
      apiRequest(`/webhook-endpoints/${ep.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        body: { is_active: !ep.is_active },
      }),
    onSuccess: async (_res, ep) => {
      toast.success(
        ep.is_active
          ? 'Endpoint webhook dijeda.'
          : 'Endpoint webhook diaktifkan kembali dan circuit breaker direset (0/10).',
      );
      await qc.invalidateQueries({ queryKey: ['webhook-endpoints', orgId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memperbarui status endpoint.')),
  });

  const testPingMut = useMutation({
    mutationFn: async (ep: WebhookEndpointItem) => {
      setTestingId(ep.id);
      const res = await apiRequest<WebhookTestPingResult>(`/webhook-endpoints/${ep.id}/test`, {
        method: 'POST',
        organizationId: orgId,
      });
      return res.data;
    },
    onSuccess: (data) => {
      setTestingId(null);
      if (data.ok) {
        toast.success(
          `Ping webhook.test berhasil (HTTP ${data.http_status_code ?? 200} · ${data.duration_ms} ms).`,
        );
      } else {
        toast.error(
          `Ping gagal (${data.http_status_code ? `HTTP ${data.http_status_code}` : 'Timeout/Error'} · ${data.duration_ms} ms): ${data.response_excerpt}`,
        );
      }
      void qc.invalidateQueries({ queryKey: ['webhook-deliveries', orgId] });
    },
    onError: (err) => {
      setTestingId(null);
      toast.error(describeApiError(err, 'Gagal menjalankan uji ping webhook.'));
    },
  });

  const rotateMut = useMutation({
    mutationFn: async (ep: WebhookEndpointItem) => {
      const res = await apiRequest<WebhookEndpointItem>(
        `/webhook-endpoints/${ep.id}/rotate-secret`,
        {
          method: 'POST',
          organizationId: orgId,
        },
      );
      return { ep, data: res.data };
    },
    onSuccess: async ({ ep, data }) => {
      setPendingRotate(null);
      if (data.signing_secret_once) {
        setRotatedSecret({ url: ep.url, secret: data.signing_secret_once });
      }
      toast.success('Signing secret webhook berhasil dirotasi.');
      await qc.invalidateQueries({ queryKey: ['webhook-endpoints', orgId] });
    },
    onError: (err) => {
      setPendingRotate(null);
      toast.error(describeApiError(err, 'Gagal merotasi signing secret webhook.'));
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/webhook-endpoints/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: async () => {
      setPendingDelete(null);
      toast.success('Endpoint webhook berhasil dihapus.');
      await qc.invalidateQueries({ queryKey: ['webhook-endpoints', orgId] });
    },
    onError: (err) => {
      setPendingDelete(null);
      toast.error(describeApiError(err, 'Gagal menghapus endpoint webhook.'));
    },
  });

  const items = whQuery.data?.items ?? [];
  const meta = pagination.resolveMeta(whQuery.data?.meta, items.length);

  return (
    <Panel
      title={`Notifikasi Sistem Eksternal (${meta.totalItems})`}
      description="Kirim pembaruan event transaksi bertanda tangan HMAC-SHA256 secara otomatis ke server HTTPS eksternal."
      actions={
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="relative w-full sm:w-56">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari URL tujuan webhook…"
              className="h-9 pl-9"
            />
          </div>
          <Button
            type="button"
            size="sm"
            iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => setCreateOpen(true)}
          >
            Endpoint Webhook
          </Button>
        </div>
      }
    >
      {whQuery.isError ? (
        <ErrorState error={whQuery.error} onRetry={() => void whQuery.refetch()} />
      ) : whQuery.isLoading && items.length === 0 ? (
        <Skeleton className="h-36 w-full" />
      ) : items.length === 0 ? (
        <EmptyState
          compact
          icon={<Plug className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada endpoint webhook"
          description="Tambahkan alamat HTTPS tujuan agar ERP atau aplikasi eksternal menerima pembaruan secara otomatis."
          action={
            <Button
              type="button"
              size="sm"
              iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => setCreateOpen(true)}
            >
              Tambah Endpoint Pertama
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          <div className="space-y-3">
            {items.map((ep) => {
              const failCount = ep.consecutive_failures ?? 0;
              const healthTone =
                failCount === 0 ? 'ok' : failCount < 5 ? 'warn' : 'danger';
              const isTripped = !ep.is_active && failCount >= 10;
              return (
                <div
                  key={ep.id}
                  className="space-y-3 rounded-xl border border-line bg-white p-4 transition-colors hover:border-line-strong"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
                        <Webhook className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="break-all font-mono text-xs font-semibold text-ink">
                          {ep.url}
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {ep.subscribed_events.slice(0, 6).map((ev) => (
                            <span
                              key={ev}
                              className="rounded bg-paper-deep px-1.5 py-0.5 font-mono text-[10px] text-ink-soft"
                            >
                              {ev}
                            </span>
                          ))}
                          {ep.subscribed_events.length > 6 && (
                            <span className="rounded bg-paper-deep px-1.5 py-0.5 font-mono text-[10px] text-ink-mute">
                              +{ep.subscribed_events.length - 6} lainnya
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={healthTone}>
                        Circuit Breaker {failCount}/10
                      </Badge>
                      <Badge tone={ep.is_active ? 'ok' : 'danger'}>
                        {ep.is_active ? 'Aktif' : isTripped ? 'Terputus Otomatis' : 'Dijeda'}
                      </Badge>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-line/70 pt-2.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      iconLeft={<Activity className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() => setDeliveriesEndpoint(ep)}
                    >
                      Log Pengiriman
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={testingId === ep.id}
                      disabled={testPingMut.isPending}
                      iconLeft={<Radio className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() => testPingMut.mutate(ep)}
                    >
                      Uji Ping
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() => setEditingEndpoint(ep)}
                    >
                      Ubah
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      iconLeft={<KeyRound className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() => setPendingRotate(ep)}
                    >
                      Rotasi Secret
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={toggleMut.isPending}
                      iconLeft={
                        ep.is_active ? (
                          <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        )
                      }
                      onClick={() => toggleMut.mutate(ep)}
                    >
                      {ep.is_active ? 'Jeda' : 'Aktifkan'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-danger-600 hover:bg-danger-50 hover:text-danger-600"
                      iconLeft={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() => setPendingDelete(ep)}
                    >
                      Hapus
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="overflow-hidden rounded-xl border border-line bg-white">
            <TablePagination
              {...meta}
              pageSizeOptions={[10, 25, 50]}
              onPageChange={pagination.setPage}
              onPageSizeChange={pagination.setPageSize}
            />
          </div>
        </div>
      )}

      <Drawer
        open={createOpen}
        onClose={() => {
          if (!createSubmitting) {
            setCreateOpen(false);
            setSecretCreated(false);
          }
        }}
        size="lg"
        title="Tambah Endpoint Webhook"
        description="Hubungkan alamat sistem eksternal aman (HTTPS) untuk menerima pembaruan transaksi otomatis."
        footer={
          secretCreated ? (
            <Button
              type="button"
              onClick={() => {
                setCreateOpen(false);
                setSecretCreated(false);
              }}
            >
              Selesai &amp; tutup
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="secondary"
                disabled={createSubmitting}
                onClick={() => setCreateOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                form="webhook-endpoint-create-form"
                loading={createSubmitting}
              >
                Daftarkan tujuan
              </Button>
            </>
          )
        }
      >
        <WebhookEndpointCreateForm
          orgId={orgId}
          orgSlug={orgSlug}
          embedded
          formId="webhook-endpoint-create-form"
          hideFooter
          onSubmittingChange={setCreateSubmitting}
          onSecretCreatedChange={setSecretCreated}
          onSuccess={() => {
            setCreateOpen(false);
            setSecretCreated(false);
          }}
          onCancel={() => {
            setCreateOpen(false);
            setSecretCreated(false);
          }}
        />
      </Drawer>

      <WebhookEditDrawer
        orgId={orgId}
        endpoint={editingEndpoint}
        onClose={() => setEditingEndpoint(null)}
      />

      <WebhookDeliveriesDrawer
        orgId={orgId}
        endpoint={deliveriesEndpoint}
        onClose={() => setDeliveriesEndpoint(null)}
      />

      <Drawer
        open={Boolean(rotatedSecret)}
        onClose={() => setRotatedSecret(null)}
        size="lg"
        title="Signing Secret Baru Berhasil Dibuat"
        description={rotatedSecret?.url}
        footer={
          <Button type="button" onClick={() => setRotatedSecret(null)}>
            Selesai &amp; tutup
          </Button>
        }
      >
        {rotatedSecret && (
          <WebhookSecretCreatedCard
            secret={rotatedSecret.secret}
            backHref={`/org/${orgSlug}/settings/integrations/webhooks`}
            hideAction
          />
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(pendingRotate)}
        tone="danger"
        title="Rotasi signing secret webhook?"
        description={`Signing secret lama untuk "${pendingRotate?.url ?? ''}" akan langsung tidak berlaku. Server penerima Anda harus diperbarui dengan secret baru yang muncul sekali ini.`}
        confirmLabel="Ya, rotasi secret"
        loading={rotateMut.isPending}
        onCancel={() => setPendingRotate(null)}
        onConfirm={() => pendingRotate && rotateMut.mutate(pendingRotate)}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        tone="danger"
        title="Hapus endpoint webhook ini?"
        description={`Endpoint "${pendingDelete?.url ?? ''}" akan dihapus permanen. Jika sudah memiliki riwayat log pengiriman, penghapusan akan ditolak dan Anda dapat menjedanya saja.`}
        confirmLabel="Ya, hapus endpoint"
        loading={deleteMut.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => pendingDelete && deleteMut.mutate(pendingDelete.id)}
      />
    </Panel>
  );
}
