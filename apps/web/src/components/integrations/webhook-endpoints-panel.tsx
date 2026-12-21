'use client';

import { useQuery } from '@tanstack/react-query';
import { Plug, Plus, Webhook } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/feedback';
import { Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import type { WebhookEndpointItem } from './integrations.types';

export function WebhookEndpointsPanel({ orgId, orgSlug }: { orgId: string; orgSlug: string }) {
  const whQuery = useQuery({
    queryKey: ['webhook-endpoints', orgId],
    queryFn: async () =>
      (await apiRequest<WebhookEndpointItem[]>('/webhook-endpoints', { organizationId: orgId }))
        .data,
  });

  return (
    <Panel
      title="Notifikasi Sistem Eksternal"
      description="Kirim pembaruan transaksi dan status secara otomatis ke aplikasi eksternal yang terpercaya."
      actions={
        <Link
          href={`/org/${orgSlug}/settings/integrations/webhooks/new`}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Tambah Tujuan
        </Link>
      }
    >
      {!whQuery.isLoading && (whQuery.data ?? []).length === 0 ? (
        <EmptyState
          compact
          icon={<Plug className="h-5 w-5" aria-hidden="true" />}
          title="Belum ada koneksi sistem eksternal"
          description="Tambahkan alamat tujuan agar sistem lain menerima pembaruan secara otomatis."
        />
      ) : (
        <div className="space-y-2.5">
          {(whQuery.data ?? []).map((ep) => (
            <div
              key={ep.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3.5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
                  <Webhook className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs font-semibold text-ink">{ep.url}</p>
                  <p className="text-xs text-ink-soft">
                    Notifikasi: {ep.subscribed_events.join(', ')}
                  </p>
                </div>
              </div>
              <Badge tone={ep.is_active ? 'ok' : 'danger'}>
                {ep.is_active ? 'Aktif' : 'Nonaktif'}
              </Badge>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}
