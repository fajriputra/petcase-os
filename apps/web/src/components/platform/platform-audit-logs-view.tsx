'use client';

import { useQuery } from '@tanstack/react-query';
import { RefreshCw, ScrollText, Search } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { apiRequest } from '@/lib/api-client';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { PLATFORM_AUDIT_OUTCOME_OPTIONS } from './platform-console.constants';
import type { PlatformGlobalAuditEntry, PlatformTenantItem } from './platform-console.types';
import { isMfaRequiredError } from './platform-console.utils';
import { PlatformShell } from './platform-shell';

export function PlatformAuditLogsView() {
  const [orgFilter, setOrgFilter] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);

  const tenantsQuery = useQuery({
    queryKey: ['platform', 'tenants'],
    queryFn: async () => (await apiRequest<PlatformTenantItem[]>('/platform/tenants')).data,
    retry: false,
  });

  const logsQuery = useQuery({
    queryKey: ['platform', 'audit-logs', orgFilter, outcomeFilter, debouncedSearch],
    queryFn: async () => {
      const qs = new URLSearchParams({ limit: '100' });
      if (orgFilter) qs.set('organization_id', orgFilter);
      if (outcomeFilter) qs.set('outcome', outcomeFilter);
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      return (await apiRequest<PlatformGlobalAuditEntry[]>(`/platform/audit-logs?${qs.toString()}`))
        .data;
    },
    retry: false,
  });

  const tenantOptions = [
    { value: '', label: 'Semua organisasi tenant' },
    ...(tenantsQuery.data ?? []).map((t) => ({ value: t.id, label: `${t.name} (${t.slug})` })),
  ];

  return (
    <PlatformShell
      title="Log Audit Aktivitas Global"
      description="Pantau seluruh aktivitas keamanan, pembayaran langganan, dan perubahan data lintas tenant secara real-time (eksklusif Pemilik SaaS)."
      mfaBlocked={isMfaRequiredError(logsQuery.error) || isMfaRequiredError(tenantsQuery.error)}
      actions={
        <Button
          size="sm"
          variant="secondary"
          iconLeft={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={() => void logsQuery.refetch()}
        >
          Muat Ulang
        </Button>
      }
    >
      <Panel>
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              className="pl-9"
              placeholder="Cari aksi, sumber daya, atau email pelaku…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select
            value={orgFilter}
            options={tenantOptions}
            onChange={(e) => setOrgFilter(e.target.value)}
          />
          <Select
            value={outcomeFilter}
            options={[...PLATFORM_AUDIT_OUTCOME_OPTIONS]}
            onChange={(e) => setOutcomeFilter(e.target.value)}
          />
        </div>

        {logsQuery.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : logsQuery.isError && !isMfaRequiredError(logsQuery.error) ? (
          <ErrorState error={logsQuery.error} onRetry={() => void logsQuery.refetch()} />
        ) : (logsQuery.data ?? []).length === 0 ? (
          <EmptyState
            icon={<ScrollText className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada catatan log audit"
            description="Coba ubah filter organisasi atau kata kunci pencarian."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-paper/55 uppercase tracking-wide text-ink-mute">
                  <th className="px-3 py-2.5 font-semibold">Waktu</th>
                  <th className="px-3 py-2.5 font-semibold">Organisasi</th>
                  <th className="px-3 py-2.5 font-semibold">Pelaku</th>
                  <th className="px-3 py-2.5 font-semibold">Aktivitas</th>
                  <th className="px-3 py-2.5 font-semibold">Sumber Daya</th>
                  <th className="px-3 py-2.5 font-semibold">Hasil</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {(logsQuery.data ?? []).map((row) => (
                  <tr key={row.id} className="hover:bg-paper/35">
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-ink-soft">
                      {formatDateTime(row.created_at)}
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-ink">
                        {row.organization_name ?? 'Sistem Global'}
                      </p>
                      {row.organization_slug && (
                        <p className="font-mono text-[11px] text-ink-mute">
                          {row.organization_slug}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="text-ink">
                        {row.actor_name ?? formatEnumLabel(row.actor_type)}
                      </p>
                      {row.actor_email && (
                        <p className="font-mono text-[11px] text-ink-mute">{row.actor_email}</p>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-ink">
                      {formatEnumLabel(row.action)}
                    </td>
                    <td className="px-3 py-2.5 text-ink-soft">
                      {formatEnumLabel(row.resource_type)}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge
                        tone={
                          row.outcome === 'SUCCESS'
                            ? 'ok'
                            : row.outcome === 'DENIED'
                              ? 'warn'
                              : 'danger'
                        }
                      >
                        {formatEnumLabel(row.outcome)}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </PlatformShell>
  );
}
