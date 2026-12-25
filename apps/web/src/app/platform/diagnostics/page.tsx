'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Activity, LogOut, Plus, ShieldAlert, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { DiagnosticsViewerDrawer } from '@/components/platform/diagnostics-viewer-drawer';
import type { PlatformAccessGrantRow } from '@/components/platform/platform.types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Alert, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Wordmark } from '@/components/ui/logo';
import { Badge, PageHeader, Panel } from '@/components/ui/panel';
import type { CurrentUser } from '@/components/workspace-shell.types';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';

export default function PlatformDiagnosticsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [viewedOrgId, setViewedOrgId] = useState<string | null>(null);
  const [pendingRevoke, setPendingRevoke] = useState<PlatformAccessGrantRow | null>(null);

  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: async () => (await apiRequest<CurrentUser>('/me')).data,
    retry: false,
  });

  const isPlatformAdmin = meQuery.data?.principal_type === 'PLATFORM_ADMIN';

  const grantsQuery = useQuery({
    queryKey: ['platform', 'access-grants'],
    queryFn: async () =>
      (await apiRequest<PlatformAccessGrantRow[]>('/platform/access-grants')).data,
    enabled: isPlatformAdmin,
    retry: false,
  });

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

  const logoutMutation = useMutation({
    mutationFn: () => apiRequest('/auth/logout', { method: 'POST' }),
    onSettled: () => {
      queryClient.clear();
      router.replace('/auth/login');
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
        cell: ({ row }) => (
          <span className="font-mono text-xs text-ink-soft">
            {formatDateTime(row.original.expires_at)}
          </span>
        ),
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
                  onClick={() => setViewedOrgId(row.original.organization_id)}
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
    [],
  );

  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <Link href="/platform">
              <Wordmark />
            </Link>
            <Badge tone="warn">Platform Admin</Badge>
            <Link
              href="/platform"
              className="rounded-lg border border-line bg-paper/60 px-2.5 py-1 text-xs font-medium text-ink-soft hover:bg-paper-deep hover:text-ink"
            >
              ← Konsol Pemilik SaaS
            </Link>
          </div>
          <Button
            variant="ghost"
            size="sm"
            iconLeft={<LogOut className="h-4 w-4" />}
            onClick={() => logoutMutation.mutate()}
          >
            Keluar
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10">
        {meQuery.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : !isPlatformAdmin ? (
          <div className="mx-auto max-w-md rounded-lg border border-line bg-white px-6 py-12 text-center">
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-danger-50 text-danger-600">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="font-display text-2xl text-ink">Khusus operator Platform Admin</h1>
            <p className="mt-2 text-sm text-ink-soft">
              Permukaan diagnostik break-glass terisolasi dari akun staf bisnis dan mewajibkan MFA
              TOTP (ADR-0011).
            </p>
            <Link
              href="/select-org"
              className="mt-6 inline-flex h-10 items-center rounded-md bg-forest-700 px-4 text-sm font-medium text-white hover:bg-forest-800"
            >
              Kembali ke ruang kerja
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            <PageHeader
              title="Break-glass & diagnostik platform"
              description="Kelola grant akses berbatas waktu untuk inspeksi metadata tenant yang sepenuhnya diaudit."
              actions={
                <Link
                  href="/platform/diagnostics/new"
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Buat grant akses
                </Link>
              }
            />

            <Alert tone="info">
              Seluruh permintaan ke endpoint <code>/platform/*</code> mewajibkan akun{' '}
              <code>PLATFORM_ADMIN</code> dengan sesi MFA aktif dan hanya menampilkan{' '}
              <strong>metadata operasional</strong> secara default.
            </Alert>

            <Panel title="Riwayat grant akses break-glass" flush>
              {grantsQuery.isError ? (
                <ErrorState error={grantsQuery.error} onRetry={() => void grantsQuery.refetch()} />
              ) : (
                <DataTable
                  columns={columns}
                  data={grantsQuery.data ?? []}
                  isLoading={grantsQuery.isLoading}
                  searchable
                  searchPlaceholder="Cari organisasi atau tiket…"
                  emptyIcon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
                  emptyTitle="Belum ada grant akses"
                  emptyDescription="Buat grant sementara dengan alasan dan nomor tiket sebelum membaca diagnostik tenant."
                />
              )}
            </Panel>

            <DiagnosticsViewerDrawer
              organizationId={viewedOrgId}
              onClose={() => setViewedOrgId(null)}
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
          </div>
        )}
      </main>
    </div>
  );
}
