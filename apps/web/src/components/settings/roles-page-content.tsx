'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Copy,
  Eye,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { RoleCreateForm } from '@/components/settings/role-create-form';
import { RoleEditForm } from '@/components/settings/role-edit-form';
import { countEffectiveRolePermissions } from '@/components/settings/role-permissions-matrix.utils';
import type { RoleRow } from '@/components/settings/settings.types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Alert, ErrorState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import type { MyOrganizationSummary } from '@/components/workspace-shell.types';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { extractList } from '@/lib/extract-list';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';

type RoleKindFilter = 'ALL' | 'SYSTEM' | 'CUSTOM';

const ROLE_KIND_CHIPS: ReadonlyArray<{ id: RoleKindFilter; label: string }> = [
  { id: 'ALL', label: 'Semua' },
  { id: 'SYSTEM', label: 'Bawaan' },
  { id: 'CUSTOM', label: 'Kustom' },
];

export function RolesPageContent({
  orgId,
  orgSlug,
  entityLabel,
  canManage,
  hasEntitlement,
}: {
  orgId: string;
  orgSlug: string;
  entityLabel: string;
  canManage: boolean;
  hasEntitlement?: (featureCode: string | undefined) => boolean;
}) {
  const entityLower = entityLabel.toLowerCase();
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<RoleKindFilter>('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [cloneFromRole, setCloneFromRole] = useState<RoleRow | null>(null);
  const [editingRole, setEditingRole] = useState<RoleRow | null>(null);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editReady, setEditReady] = useState(false);
  const [pendingDeleteRole, setPendingDeleteRole] = useState<RoleRow | null>(null);
  const [pendingResetRole, setPendingResetRole] = useState<RoleRow | null>(null);
  const debouncedSearch = useDebouncedValue(search, 350);
  const filterKey = `${debouncedSearch.trim()}|${kindFilter}`;
  const pagination = useServerPagination(10, filterKey);

  const cachedOrgs = queryClient.getQueryData<MyOrganizationSummary[]>(['me', 'organizations']);
  const currentOrg = cachedOrgs?.find((o) => o.organization_id === orgId);
  const permissionSet = useMemo(() => {
    const codes = new Set<string>(
      currentOrg?.org_wide_permissions ?? currentOrg?.permissions ?? [],
    );
    if (currentOrg?.permissions_by_branch) {
      for (const list of Object.values(currentOrg.permissions_by_branch)) {
        for (const c of list) codes.add(c);
      }
    }
    return codes;
  }, [currentOrg]);
  const canCode = useCallback(
    (code: string) => (permissionSet.size > 0 ? permissionSet.has(code) : true),
    [permissionSet],
  );
  const checkEntitlement = useCallback(
    (featureCode: string | undefined) => (hasEntitlement ? hasEntitlement(featureCode) : true),
    [hasEntitlement],
  );

  const rolesQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'roles', {
      q: debouncedSearch.trim(),
      kind: kindFilter,
      page: pagination.page,
      pageSize: pagination.pageSize,
    }),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(kindFilter === 'ALL' ? pagination.page : 1),
        page_size: String(kindFilter === 'ALL' ? pagination.pageSize : 100),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      const res = await apiRequest<RoleRow[]>(`/roles?${qs.toString()}`, {
        organizationId: orgId,
      });
      return { items: extractList<RoleRow>(res.data), meta: res.meta };
    },
    retry: false,
  });

  const deleteRoleMutation = useMutation({
    mutationFn: (roleId: string) =>
      apiRequest(`/roles/${roleId}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      const name = pendingDeleteRole?.name ?? '';
      setPendingDeleteRole(null);
      toast.success(`Peran kustom "${name}" berhasil dihapus.`);
      void queryClient.invalidateQueries({ queryKey: tenantQueryKey(orgId, null, 'roles') });
    },
    onError: (err) => {
      setPendingDeleteRole(null);
      toast.error(describeApiError(err, 'Gagal menghapus peran kustom.'));
    },
  });

  const resetRoleMutation = useMutation({
    mutationFn: (roleId: string) =>
      apiRequest<RoleRow>(`/roles/${roleId}/reset-default`, {
        method: 'POST',
        organizationId: orgId,
        body: {},
      }),
    onSuccess: (res) => {
      setPendingResetRole(null);
      toast.success(`Peran "${res.data.name}" berhasil dikembalikan ke izin bawaan.`);
      void queryClient.invalidateQueries({ queryKey: tenantQueryKey(orgId, null, 'roles') });
      void queryClient.invalidateQueries({ queryKey: ['me', 'organizations'] });
    },
    onError: (err) => {
      setPendingResetRole(null);
      toast.error(describeApiError(err, 'Gagal mengembalikan peran ke izin bawaan.'));
    },
  });

  const rawItems = useMemo(() => {
    const list = rolesQuery.data?.items ?? [];
    if (kindFilter === 'SYSTEM') return list.filter((r) => r.is_system);
    if (kindFilter === 'CUSTOM') return list.filter((r) => !r.is_system);
    return list;
  }, [rolesQuery.data?.items, kindFilter]);

  const items = useMobileAccumulatedRows(rawItems, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: rolesQuery.isPlaceholderData,
    getKey: (row) => row.id,
  });
  const meta = pagination.resolveMeta(rolesQuery.data?.meta, rawItems.length);

  const columns = useMemo<ColumnDef<RoleRow, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Nama peran',
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-ink">{row.original.name}</p>
            <p className="font-mono text-xs text-ink-mute">{row.original.code}</p>
          </div>
        ),
      },
      {
        accessorKey: 'description',
        header: 'Ringkasan tanggung jawab',
        cell: ({ getValue }) => (
          <span className="line-clamp-2 text-sm text-ink-soft">{String(getValue() ?? '—')}</span>
        ),
      },
      {
        accessorKey: 'is_system',
        header: 'Sifat & Pemakai',
        cell: ({ row }) => {
          const isLockedOwner = row.original.is_system && row.original.code === 'ORG_OWNER';
          const memberCount = row.original.member_count ?? 0;
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              {isLockedOwner ? (
                <Badge tone="forest">
                  <Lock className="mr-1 h-3 w-3" aria-hidden="true" />
                  Pemilik (terkunci)
                </Badge>
              ) : row.original.is_system ? (
                <Badge tone="neutral">Bawaan</Badge>
              ) : (
                <Badge tone="forest">Kustom</Badge>
              )}
              <Badge tone="neutral">
                <Users className="mr-1 h-3 w-3" aria-hidden="true" />
                {memberCount} staf
              </Badge>
            </div>
          );
        },
      },
      {
        id: 'perm_count',
        header: 'Hak akses',
        cell: ({ row }) => {
          const stats = countEffectiveRolePermissions(
            row.original.permission_codes,
            hasEntitlement,
          );
          return (
            <div className="space-y-0.5">
              <span className="font-mono text-xs tabular-nums text-ink-soft">
                {stats.activeCount} izin aktif
              </span>
              {stats.hiddenByPlanCount > 0 && (
                <p className="text-[11px] text-ink-mute">
                  +{stats.hiddenByPlanCount} di luar paket
                </p>
              )}
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => {
          const role = row.original;
          const isLockedOwner = role.is_system && role.code === 'ORG_OWNER';
          const isEditableSystem = role.is_system && !isLockedOwner;
          const isCustom = !role.is_system;
          const memberCount = role.member_count ?? 0;

          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <Link
                href={`/org/${orgSlug}/settings/roles/${role.id}`}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-2.5 text-xs font-medium text-ink transition-colors hover:bg-paper"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                Detail
              </Link>
              {canManage && !isLockedOwner && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => setEditingRole(role)}
                >
                  Ubah
                </Button>
              )}
              {canManage && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  iconLeft={<Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => {
                    setCloneFromRole(role);
                    setCreateOpen(true);
                  }}
                >
                  Duplikat
                </Button>
              )}
              {canManage && isEditableSystem && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  title="Kembalikan hak akses peran ini ke standar bawaan sistem"
                  iconLeft={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => setPendingResetRole(role)}
                >
                  Reset Bawaan
                </Button>
              )}
              {canManage && isCustom && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={memberCount > 0}
                  title={
                    memberCount > 0
                      ? `Peran masih dipakai oleh ${memberCount} staf. Pindahkan peran staf terlebih dahulu.`
                      : 'Hapus peran kustom ini'
                  }
                  iconLeft={<Trash2 className="h-3.5 w-3.5 text-danger-600" aria-hidden="true" />}
                  onClick={() => setPendingDeleteRole(role)}
                >
                  Hapus
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [canManage, hasEntitlement, orgSlug],
  );

  return (
    <div className="space-y-6">
      <Alert tone="info">
        Peran <strong>Pemilik Bisnis</strong> terlindungi permanen agar akses penuh Anda tetap aman.
        Seluruh peran bawaan lainnya serta peran kustom dapat langsung Anda{' '}
        <strong>edit hingga level Tab</strong> khusus untuk bisnis ini — dan peran bawaan dapat
        direset kembali kapan saja.
      </Alert>

      <Panel
        title={`Katalog peran ${entityLower}`}
        actions={
          canManage ? (
            <Button
              type="button"
              size="sm"
              iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => {
                setCloneFromRole(null);
                setCreateOpen(true);
              }}
            >
              Peran Baru
            </Button>
          ) : undefined
        }
        flush
      >
        {rolesQuery.isError ? (
          <ErrorState error={rolesQuery.error} onRetry={() => void rolesQuery.refetch()} />
        ) : (
          <>
            <DataTable
              columns={columns}
              data={items}
              isLoading={rolesQuery.isLoading && items.length === 0}
              searchable={false}
              disablePagination
              toolbar={
                <div className="flex w-full flex-wrap items-center justify-between gap-2.5 sm:w-auto">
                  <div className="relative w-full sm:w-64">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                      aria-hidden="true"
                    />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Cari nama atau kode peran…"
                      aria-label="Cari nama atau kode peran"
                      className="h-9 pl-9 pr-8"
                    />
                    {search.trim().length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSearch('')}
                        aria-label="Hapus pencarian"
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-mute hover:bg-paper-deep hover:text-ink"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1 rounded-lg border border-line bg-paper/60 p-1">
                    {ROLE_KIND_CHIPS.map((chip) => {
                      const active = kindFilter === chip.id;
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => setKindFilter(chip.id)}
                          className={cn(
                            'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                            active
                              ? 'bg-white text-forest-800 shadow-2xs ring-1 ring-line'
                              : 'text-ink-soft hover:text-ink',
                          )}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              }
              emptyIcon={
                debouncedSearch.trim() || kindFilter !== 'ALL' ? (
                  <Search className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                )
              }
              emptyTitle={
                debouncedSearch.trim() || kindFilter !== 'ALL'
                  ? 'Tidak ada peran yang cocok'
                  : 'Belum ada peran'
              }
              emptyDescription={
                debouncedSearch.trim() || kindFilter !== 'ALL'
                  ? 'Ubah filter sifat peran atau kata kunci pencarian.'
                  : 'Peran bawaan maupun peran kustom bisnis Anda akan tampil di sini.'
              }
              emptyAction={
                debouncedSearch.trim() || kindFilter !== 'ALL' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setKindFilter('ALL');
                    }}
                    className="inline-flex h-9 items-center whitespace-nowrap rounded-lg border border-line-strong bg-white px-3.5 text-sm font-medium text-ink hover:bg-paper-deep"
                  >
                    Reset filter
                  </button>
                ) : undefined
              }
            />
            {items.length > 0 && kindFilter === 'ALL' && (
              <TablePagination
                {...meta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
                mobileInfinite={{
                  enabled: true,
                  loadedCount: items.length,
                  isLoadingMore: rolesQuery.isFetching && pagination.page > 1,
                  onLoadMore: () => pagination.setPage(pagination.page + 1),
                }}
              />
            )}
          </>
        )}
      </Panel>

      <Drawer
        open={createOpen}
        onClose={() => {
          if (!createSubmitting) {
            setCreateOpen(false);
            setCloneFromRole(null);
          }
        }}
        size="lg"
        title={cloneFromRole ? `Duplikat Peran — ${cloneFromRole.name}` : 'Buat Peran Kustom Baru'}
        description="Centang menu dan tab yang boleh diakses oleh peran ini. Izin dibatasi sesuai paket langganan & kewenangan akun Anda."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={createSubmitting}
              onClick={() => {
                setCreateOpen(false);
                setCloneFromRole(null);
              }}
            >
              Batal
            </Button>
            <Button type="submit" form="role-create-form" loading={createSubmitting}>
              Simpan peran kustom
            </Button>
          </>
        }
      >
        <RoleCreateForm
          orgId={orgId}
          orgSlug={orgSlug}
          can={canCode}
          hasEntitlement={checkEntitlement}
          cloneFromId={cloneFromRole?.id ?? null}
          embedded
          formId="role-create-form"
          hideFooter
          onSubmittingChange={setCreateSubmitting}
          onSuccess={() => {
            setCreateOpen(false);
            setCloneFromRole(null);
          }}
          onCancel={() => {
            setCreateOpen(false);
            setCloneFromRole(null);
          }}
        />
      </Drawer>

      <Drawer
        open={Boolean(editingRole)}
        onClose={() => {
          if (!editSubmitting) setEditingRole(null);
        }}
        size="lg"
        title={editingRole ? `Ubah Peran — ${editingRole.name}` : 'Ubah Peran & Izin'}
        description="Perubahan hanya berlaku pada bisnis Anda sendiri dan langsung memperbarui akses staf terkait."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={editSubmitting}
              onClick={() => setEditingRole(null)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="role-edit-form"
              loading={editSubmitting}
              disabled={!editReady}
            >
              Simpan perubahan peran
            </Button>
          </>
        }
      >
        {editingRole && (
          <RoleEditForm
            orgId={orgId}
            orgSlug={orgSlug}
            roleId={editingRole.id}
            can={canCode}
            hasEntitlement={checkEntitlement}
            embedded
            formId="role-edit-form"
            hideFooter
            onSubmittingChange={setEditSubmitting}
            onFormReadyChange={setEditReady}
            onSuccess={() => setEditingRole(null)}
            onCancel={() => setEditingRole(null)}
          />
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(pendingDeleteRole)}
        tone="danger"
        title={`Hapus peran "${pendingDeleteRole?.name ?? ''}"?`}
        description={
          <>
            Peran kustom <strong>{pendingDeleteRole?.name}</strong> (
            <span className="font-mono">{pendingDeleteRole?.code}</span>) akan dihapus permanen
            dari organisasi ini. Tindakan ini tidak dapat dibatalkan.
          </>
        }
        confirmLabel="Ya, hapus peran"
        loading={deleteRoleMutation.isPending}
        onCancel={() => setPendingDeleteRole(null)}
        onConfirm={() => {
          if (pendingDeleteRole) deleteRoleMutation.mutate(pendingDeleteRole.id);
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingResetRole)}
        tone="primary"
        title={`Reset "${pendingResetRole?.name ?? ''}" ke izin bawaan?`}
        description={
          <>
            Seluruh penyesuaian hak akses pada peran sistem{' '}
            <strong>{pendingResetRole?.name}</strong> akan dikembalikan ke templat bawaan Pawsnora
            dan langsung berlaku untuk seluruh staf pemegang peran ini.
          </>
        }
        confirmLabel="Ya, reset ke bawaan"
        loading={resetRoleMutation.isPending}
        onCancel={() => setPendingResetRole(null)}
        onConfirm={() => {
          if (pendingResetRole) resetRoleMutation.mutate(pendingResetRole.id);
        }}
      />
    </div>
  );
}
