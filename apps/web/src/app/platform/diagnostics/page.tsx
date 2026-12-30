'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Activity, Clock, Plus, Search, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { DiagnosticsViewerDrawer } from '@/components/platform/diagnostics-viewer-drawer';
import {
  formatRemainingCountdown,
  isMfaRequiredError,
} from '@/components/platform/platform-console.utils';
import { PlatformShell } from '@/components/platform/platform-shell';
import type { PlatformAccessGrantRow } from '@/components/platform/platform.types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Alert, EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';

export default function PlatformDiagnosticsPage() {
  const queryClient = useQueryClient();
  const [viewedTarget, setViewedTarget] = useState<{ orgId: string; grantId: string } | null>(null);
  const [pendingRevoke, setPendingRevoke] = useState<PlatformAccessGrantRow | null>(null);
  const [search, setSearch] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const debouncedSearch = useDebouncedValue(search, 300);
  const pag = useServerPagination(15, debouncedSearch);

  // Perbarui hitung mundur masa berlaku grant setiap 30 detik secara live
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const grantsQuery = useQuery({
    queryKey: ['platform', 'access-grants', debouncedSearch, pag.page, pag.pageSize],
    placeholderData: keepPreviousData,
    queryFn: () => {
      const qs = new URLSearchParams({
        page: String(pag.page),
        page_size: String(pag.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      return apiRequest<PlatformAccessGrantRow[]>(`/platform/access-grants?${qs.toString()}`);
    },
    retry: false,
  });

  const grants = grantsQuery.data?.data ?? [];
  const meta = pag.resolveMeta(grantsQuery.data?.meta, grants.length);

  const revokeMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/platform/access-grants/${id}/revoke`, { method: 'POST', body: {} }),
    onSuccess: () => {
      setPendingRevoke(null);
      toast.success('Grant break-glass telah dicabut.');
      void queryClient.invalidateQueries({ queryKey: ['platform', 'access-grants'] });
    },
    onError: (err) => {
      setPendingRevoke(null);
      toast.error(describeApiError(err, 'Gagal mencabut grant.'));
    },
  });

  const columns = useMemo<ColumnDef<PlatformAccessGrantRow, unknown>[]>(
    () => [
      {
        accessorKey: 'organization_name',
        header: 'Organisasi',
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-ink">{row.original.organization_name}</p>
            <p className="font-mono text-xs text-ink-mute">{row.original.organization_slug}</p>
          </div>
        ),
      },
      {
        accessorKey: 'scope',
        header: 'Cakupan',
        cell: ({ getValue }) => <Badge tone="forest">{formatEnumLabel(String(getValue()))}</Badge>,
      },
      {
        accessorKey: 'reason',
        header: 'Alasan & tiket',
        cell: ({ row }) => (
          <div>
            <p className="text-sm text-ink">{row.original.reason}</p>
            {row.original.ticket_ref && (
              <p className="font-mono text-xs text-ink-mute">Tiket: {row.original.ticket_ref}</p>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'expires_at',
        header: 'Berakhir',
        cell: ({ row }) => {
          const countdown = row.original.is_active
            ? formatRemainingCountdown(row.original.expires_at, nowMs)
            : null;
          return (
            <div className="space-y-1">
              <span className="block font-mono text-xs text-ink-soft">
                {formatDateTime(row.original.expires_at)}
              </span>
              {countdown && !countdown.expired && (
                <Badge tone={countdown.urgent ? 'warn' : 'ok'}>
                  <Clock className="mr-1 inline h-3 w-3" aria-hidden="true" />
                  {countdown.label}
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'is_active',
        header: 'Status',
        cell: ({ row }) => (
          <Badge tone={row.original.is_active ? 'ok' : 'neutral'}>
            {row.original.revoked_at ? 'Dicabut' : row.original.is_active ? 'Aktif' : 'Kedaluwarsa'}
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-2">
            {row.original.is_active && (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  iconLeft={<Activity className="h-3.5 w-3.5" />}
                  onClick={() =>
                    setViewedTarget({
                      orgId: row.original.organization_id,
                      grantId: row.original.id,
                    })
                  }
                >
                  Diagnostik
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPendingRevoke(row.original)}>
                  Cabut
                </Button>
              </>
            )}
          </div>
        ),
      },
    ],
    [nowMs],
  );

  return (
    <PlatformShell
      title="Break-glass & diagnostik platform"
      description="Kelola grant akses berbatas waktu untuk inspeksi metadata tenant yang sepenuhnya diaudit."
      mfaBlocked={isMfaRequiredError(grantsQuery.error)}
      actions={
        <Link
          href="/platform/diagnostics/new"
          className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Buat grant akses
        </Link>
      }
    >
      <Alert tone="info">
        Seluruh permintaan diagnostik mewajibkan akun Platform Admin dengan sesi MFA aktif dan hanya
        menampilkan <strong>metadata operasional</strong> secara default.
      </Alert>

      <Panel
        title={`Riwayat grant akses break-glass (${meta.totalItems})`}
        actions={
          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari organisasi atau tiket…"
              className="pl-9"
            />
          </div>
        }
      >
        {grantsQuery.isError && !isMfaRequiredError(grantsQuery.error) ? (
          <ErrorState error={grantsQuery.error} onRetry={() => void grantsQuery.refetch()} />
        ) : (
          <div className="space-y-3">
            {/* Tata Letak Kartu Mobile (< md) */}
            <div className="space-y-2.5 md:hidden">
              {grantsQuery.isLoading && grants.length === 0 ? (
                <Skeleton className="h-44 w-full" />
              ) : grants.length === 0 ? (
                <EmptyState
                  icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
                  title="Belum ada grant akses"
                  description="Buat grant sementara dengan alasan dan nomor tiket sebelum membaca diagnostik tenant."
                />
              ) : (
                grants.map((grant) => {
                  const countdown = grant.is_active
                    ? formatRemainingCountdown(grant.expires_at, nowMs)
                    : null;
                  return (
                    <div
                      key={grant.id}
                      className="space-y-2.5 rounded-xl border border-line bg-paper/35 p-3.5 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-ink">{grant.organization_name}</p>
                          <p className="font-mono text-[11px] text-ink-mute">
                            /{grant.organization_slug}
                          </p>
                        </div>
                        <Badge tone={grant.is_active ? 'ok' : 'neutral'}>
                          {grant.revoked_at
                            ? 'Dicabut'
                            : grant.is_active
                              ? 'Aktif'
                              : 'Kedaluwarsa'}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="forest">{formatEnumLabel(grant.scope)}</Badge>
                        {countdown && !countdown.expired && (
                          <Badge tone={countdown.urgent ? 'warn' : 'ok'}>
                            <Clock className="mr-1 inline h-3 w-3" aria-hidden="true" />
                            {countdown.label}
                          </Badge>
                        )}
                      </div>

                      <p className="text-ink-soft">{grant.reason}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2 text-[11px] text-ink-mute">
                        <span>
                          {grant.ticket_ref ? `Tiket: ${grant.ticket_ref}` : 'Tanpa tiket'}
                        </span>
                        <span className="font-mono">{formatDateTime(grant.expires_at)}</span>
                      </div>

                      {grant.is_active && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          <Button
                            size="sm"
                            variant="secondary"
                            iconLeft={<Activity className="h-3.5 w-3.5" />}
                            onClick={() =>
                              setViewedTarget({
                                orgId: grant.organization_id,
                                grantId: grant.id,
                              })
                            }
                          >
                            Diagnostik
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setPendingRevoke(grant)}
                          >
                            Cabut
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Tabel Desktop (md+) */}
            <div className="hidden overflow-hidden rounded-xl border border-line bg-white md:block">
              <DataTable
                columns={columns}
                data={grants}
                isLoading={grantsQuery.isLoading && grants.length === 0}
                searchable={false}
                disablePagination
                emptyIcon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
                emptyTitle="Belum ada grant akses"
                emptyDescription="Buat grant sementara dengan alasan dan nomor tiket sebelum membaca diagnostik tenant."
              />
            </div>

            {meta.totalItems > 0 && (
              <div className="overflow-hidden rounded-xl border border-line bg-white">
                <TablePagination
                  currentPage={meta.currentPage}
                  pageSize={meta.pageSize}
                  totalItems={meta.totalItems}
                  totalPages={meta.totalPages}
                  pageSizeOptions={[10, 15, 25, 50]}
                  onPageChange={pag.setPage}
                  onPageSizeChange={pag.setPageSize}
                />
              </div>
            )}
          </div>
        )}
      </Panel>

      <DiagnosticsViewerDrawer
        organizationId={viewedTarget?.orgId ?? null}
        grantId={viewedTarget?.grantId ?? null}
        onClose={() => setViewedTarget(null)}
      />
      <ConfirmDialog
        open={Boolean(pendingRevoke)}
        tone="danger"
        title="Cabut grant akses ini?"
        description={`Akses diagnostik untuk ${pendingRevoke?.organization_name ?? ''} akan langsung dihentikan.`}
        confirmLabel="Ya, cabut grant"
        loading={revokeMutation.isPending}
        onCancel={() => setPendingRevoke(null)}
        onConfirm={() => pendingRevoke && revokeMutation.mutate(pendingRevoke.id)}
      />
    </PlatformShell>
  );
}
