'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Search, Shield, UserPlus, Users } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { STAFF_STATUS_FILTER_OPTIONS } from '@/components/settings/settings.constants';
import type { MembershipRow } from '@/components/settings/settings.types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ErrorState } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { type MyOrganizationSummary } from '@/components/workspace-shell';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';

export function StaffPageContent({
  org,
  orgSlug,
  canManage,
}: {
  org: MyOrganizationSummary;
  orgSlug: string;
  canManage: boolean;
}) {
  const orgId = org.organization_id;
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED'>('ALL');
  const [pendingSuspend, setPendingSuspend] = useState<MembershipRow | null>(null);
  const pagination = useServerPagination(10, `${debouncedSearch.trim()}|${statusFilter}`);

  const staffQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'memberships', {
      q: debouncedSearch.trim(),
      status: statusFilter,
      page: pagination.page,
      pageSize: pagination.pageSize,
    }),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      const res = await apiRequest<MembershipRow[]>(`/memberships?${qs.toString()}`, {
        organizationId: orgId,
      });
      return { items: res.data, pagination: res.meta };
    },
    retry: false,
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ACTIVE' | 'SUSPENDED' }) =>
      apiRequest(`/memberships/${id}`, {
        method: 'PATCH',
        organizationId: orgId,
        body: { status },
      }),
    onSuccess: (_res, vars) => {
      setPendingSuspend(null);
      toast.success(
        vars.status === 'SUSPENDED'
          ? 'Akses staf ditangguhkan seketika.'
          : 'Akses staf kembali diaktifkan.',
      );
      void queryClient.invalidateQueries({ queryKey: tenantQueryKey(orgId, null, 'memberships') });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-usage'),
      });
    },
    onError: (err) => {
      setPendingSuspend(null);
      toast.error(describeApiError(err, 'Gagal memperbarui status staf.'));
    },
  });

  const branchNameById = useMemo(
    () => new Map(org.branches.map((b) => [b.id, b.name])),
    [org.branches],
  );

  const staffItems = staffQuery.data?.items ?? [];

  const columns = useMemo<ColumnDef<MembershipRow, unknown>[]>(() => {
    const base: ColumnDef<MembershipRow, unknown>[] = [
      {
        accessorKey: 'full_name',
        header: 'Nama',
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-ink">{row.original.full_name}</p>
            <p className="font-mono text-xs text-ink-mute">{row.original.email}</p>
          </div>
        ),
      },
      {
        accessorKey: 'branch_scope_mode',
        header: 'Cakupan cabang',
        cell: ({ row }) =>
          row.original.branch_scope_mode === 'ALL_BRANCHES' ? (
            <Badge tone="forest">Semua cabang</Badge>
          ) : (
            <Badge>Cabang terpilih ({row.original.branch_ids.length})</Badge>
          ),
      },
      {
        id: 'roles',
        header: 'Peran',
        cell: ({ row }) =>
          row.original.role_assignments.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {row.original.role_assignments.map((r, idx) => (
                <Badge key={`${r.role_code}-${r.branch_id ?? 'org'}-${idx}`}>
                  {r.role_name}
                  {r.branch_id ? ` · ${branchNameById.get(r.branch_id) ?? 'Cabang'}` : ''}
                </Badge>
              ))}
            </div>
          ) : (
            <span className="text-xs text-ink-mute">Belum ditugaskan</span>
          ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ getValue }) => {
          const v = String(getValue());
          return (
            <Badge tone={v === 'ACTIVE' ? 'ok' : v === 'SUSPENDED' ? 'danger' : 'warn'}>
              {v === 'ACTIVE' ? 'Aktif' : v === 'SUSPENDED' ? 'Ditangguhkan' : v}
            </Badge>
          );
        },
      },
    ];

    if (canManage) {
      base.push({
        id: 'actions',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => {
          const isSelf = row.original.id === org.membership_id;
          const isSuspended = row.original.status === 'SUSPENDED';
          return (
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/org/${orgSlug}/settings/staff/${row.original.id}/edit`}
                className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3 text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
              >
                <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                Atur akses
              </Link>
              <Button
                size="sm"
                variant={isSuspended ? 'secondary' : 'ghost'}
                disabled={isSelf || statusMutation.isPending}
                onClick={() => {
                  if (isSuspended) {
                    statusMutation.mutate({ id: row.original.id, status: 'ACTIVE' });
                  } else {
                    setPendingSuspend(row.original);
                  }
                }}
              >
                {isSelf ? 'Akun Anda' : isSuspended ? 'Aktifkan' : 'Tangguhkan'}
              </Button>
            </div>
          );
        },
      });
    }

    return base;
  }, [branchNameById, canManage, org.membership_id, orgSlug, statusMutation]);

  return (
    <>
      <Panel
        title="Daftar keanggotaan staf"
        description="Atur cabang dan peran setiap anggota tim pada bisnis Anda."
        actions={
          canManage ? (
            <Link
              href={`/org/${orgSlug}/settings/staff/new`}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Undang staf
            </Link>
          ) : undefined
        }
        flush
      >
        {staffQuery.isError ? (
          <ErrorState error={staffQuery.error} onRetry={() => void staffQuery.refetch()} />
        ) : (
          <>
            <DataTable
              columns={columns}
              data={staffItems}
              isLoading={staffQuery.isLoading && staffItems.length === 0}
              disablePagination
              toolbar={
                <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
                  <div className="relative w-full sm:w-64">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                      aria-hidden="true"
                    />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Cari nama, email, atau peran staf…"
                      className="h-9 pl-9"
                    />
                  </div>
                  <Select
                    placeholder="Filter status staf…"
                    aria-label="Filter status staf"
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'SUSPENDED')
                    }
                    options={STAFF_STATUS_FILTER_OPTIONS}
                    className="w-40"
                  />
                </div>
              }
              emptyIcon={<Users className="h-5 w-5" aria-hidden="true" />}
              emptyTitle="Belum ada anggota staf"
              emptyDescription="Undang dokter, perawat, kasir, atau groomer untuk mulai bekerja bersama."
              emptyAction={
                canManage ? (
                  <Link
                    href={`/org/${orgSlug}/settings/staff/new`}
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-sm font-medium text-paper hover:bg-forest-800"
                  >
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    Undang staf pertama
                  </Link>
                ) : undefined
              }
            />
            {staffItems.length > 0 && (
              <TablePagination
                {...pagination.resolveMeta(staffQuery.data?.pagination, staffItems.length)}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
              />
            )}
          </>
        )}
      </Panel>

      <ConfirmDialog
        open={Boolean(pendingSuspend)}
        tone="danger"
        title="Tangguhkan akses staf ini?"
        description={
          <>
            Akses <strong>{pendingSuspend?.full_name}</strong> ({pendingSuspend?.email}) akan
            langsung dicabut dari seluruh cabang. Anda dapat mengaktifkannya kembali kapan saja.
          </>
        }
        confirmLabel="Ya, tangguhkan"
        loading={statusMutation.isPending}
        onCancel={() => setPendingSuspend(null)}
        onConfirm={() => {
          if (pendingSuspend) {
            statusMutation.mutate({ id: pendingSuspend.id, status: 'SUSPENDED' });
          }
        }}
      />
    </>
  );
}
