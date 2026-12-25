'use client';

import { useQuery } from '@tanstack/react-query';
import { Drawer } from '@/components/ui/drawer';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import {
  auditActionLabel,
  formatDateTime,
  formatEnumLabel,
  subscriptionStatusLabel,
} from '@/lib/format';
import type { OrganizationDiagnosticsPayload } from './platform.types';

interface DiagnosticsViewerDrawerProps {
  organizationId: string | null;
  onClose: () => void;
}

export function DiagnosticsViewerDrawer({ organizationId, onClose }: DiagnosticsViewerDrawerProps) {
  const query = useQuery({
    queryKey: ['platform', 'diagnostics', organizationId],
    queryFn: async () =>
      (
        await apiRequest<OrganizationDiagnosticsPayload>(
          `/platform/organizations/${organizationId!}/diagnostics`,
        )
      ).data,
    enabled: Boolean(organizationId),
    retry: false,
  });

  return (
    <Drawer
      open={Boolean(organizationId)}
      title="Diagnostik metadata tenant"
      description="Hanya menampilkan ringkasan operasional tanpa konten klinis/SOAP atau PII pasien."
      onClose={onClose}
    >
      {query.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data ? (
        <div className="space-y-5">
          <div className="rounded-lg border border-line bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-xl text-ink">{query.data.organization.name}</h3>
                <p className="font-mono text-xs text-ink-mute">
                  /{query.data.organization.slug} · {query.data.organization.timezone}
                </p>
              </div>
              <Badge tone="forest">{formatEnumLabel(query.data.grant_scope)}</Badge>
            </div>
            {query.data.subscription && (
              <p className="mt-3 text-sm text-ink-soft">
                Paket: <strong>{query.data.subscription.plan_name}</strong> (
                {subscriptionStatusLabel(query.data.subscription.status)})
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-line bg-white p-4">
              <p className="text-xs text-ink-mute">Cabang aktif</p>
              <p className="mt-1 font-display text-2xl tabular-nums">
                {query.data.counts.active_branches}
              </p>
            </div>
            <div className="rounded-lg border border-line bg-white p-4">
              <p className="text-xs text-ink-mute">Staf aktif</p>
              <p className="mt-1 font-display text-2xl tabular-nums">
                {query.data.counts.active_memberships}
              </p>
            </div>
            <div className="rounded-lg border border-line bg-white p-4">
              <p className="text-xs text-ink-mute">Berkas READY</p>
              <p className="mt-1 font-display text-2xl tabular-nums">
                {query.data.counts.ready_files}
              </p>
            </div>
            <div className="rounded-lg border border-line bg-white p-4">
              <p className="text-xs text-ink-mute">Outbox pending</p>
              <p className="mt-1 font-display text-2xl tabular-nums">
                {query.data.counts.pending_outbox_events}
              </p>
            </div>
            <div className="rounded-lg border border-line bg-white p-4">
              <p className="text-xs text-ink-mute">Outbox gagal</p>
              <p className="mt-1 font-display text-2xl tabular-nums text-danger-600">
                {query.data.counts.failed_outbox_events}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-line bg-white p-5">
            <h4 className="font-display text-base text-ink">10 aktivitas audit terakhir</h4>
            <ul className="mt-3 divide-y divide-line text-sm">
              {query.data.recent_audit_actions.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <p className="font-medium text-ink">{auditActionLabel(a.action)}</p>
                    <p className="font-mono text-xs text-ink-mute">
                      {formatDateTime(a.created_at, query.data.organization.timezone)} ·{' '}
                      {formatEnumLabel(a.resource_type)}
                    </p>
                  </div>
                  <Badge tone={a.outcome === 'SUCCESS' ? 'ok' : 'danger'}>
                    {formatEnumLabel(a.outcome)}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </Drawer>
  );
}
