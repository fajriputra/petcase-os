'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Mail, Search, Shield, UserMinus, UserPlus, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import {
  STAFF_STATUS_FILTER_OPTIONS,
  type StaffStatusFilterValue,
} from '@/components/settings/settings.constants';
import type {
  MembershipRow,
  RoleOption,
  UsageSummary,
} from '@/components/settings/settings.types';
import { StaffAccessEditView } from '@/components/settings/staff-access-edit-view';
import { StaffInviteForm } from '@/components/settings/staff-invite-form';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { ErrorState } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import type { CurrentUser, MyOrganizationSummary } from '@/components/workspace-shell';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';

type PendingStatusChange = {
  member: MembershipRow;
  nextStatus: 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
};

function renderStaffStatusBadge(status: MembershipRow['status']) {
  switch (status) {
    case 'ACTIVE':
      return <Badge tone="ok">Aktif</Badge>;
    case 'INVITED':
      return <Badge tone="warn">Diundang</Badge>;
    case 'SUSPENDED':
      return <Badge tone="danger">Ditangguhkan</Badge>;
    case 'REVOKED':
      return <Badge tone="neutral">Dicabut</Badge>;
    default:
      return <Badge tone="neutral">{status}</Badge>;
  }
}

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
  const [statusFilter, setStatusFilter] = useState<StaffStatusFilterValue>('ALL');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [editingMember, setEditingMember] = useState<MembershipRow | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingStatusChange | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const currentUser = queryClient.getQueryData<CurrentUser>(['me']);
  const pagination = useServerPagination(
    10,
    `${debouncedSearch.trim()}|${statusFilter}|${roleFilter}`,
  );

  const usageQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'subscription-usage'),
    queryFn: async () =>
      (await apiRequest<UsageSummary>('/subscription/usage', { organizationId: orgId })).data,
    retry: false,
  });

  const rolesQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'roles'),
    queryFn: async () => {
      const res = await apiRequest<RoleOption[]>('/roles', { organizationId: orgId });
      return extractList<RoleOption>(res.data);
    },
    retry: false,
  });

  const staffQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'memberships', {
      q: debouncedSearch.trim(),
      status: statusFilter,
      role: roleFilter,
      page: pagination.page,
      pageSize: pagination.pageSize,
    }),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(roleFilter === 'ALL' ? pagination.page : 1),
        page_size: String(roleFilter === 'ALL' ? pagination.pageSize : 200),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      const res = await apiRequest<MembershipRow[]>(`/memberships?${qs.toString()}`, {
        organizationId: orgId,
      });
      return { items: extractList<MembershipRow>(res.data), pagination: res.meta };
    },
    retry: false,
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED' }) =>
      apiRequest(`/memberships/${id}`, {
        method: 'PATCH',
        organizationId: orgId,
        body: { status },
      }),
    onSuccess: (_res, vars) => {
      setPendingAction(null);
      toast.success(
        vars.status === 'SUSPENDED'
          ? 'Akses staf ditangguhkan seketika.'
          : vars.status === 'REVOKED'
            ? 'Akses staf berhasil dicabut permanen.'
            : 'Akses staf kembali diaktifkan.',
      );
      void queryClient.invalidateQueries({ queryKey: tenantQueryKey(orgId, null, 'memberships') });
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'subscription-usage'),
      });
    },
    onError: (err) => {
      setPendingAction(null);
      toast.error(describeApiError(err, 'Gagal memperbarui status staf.'));
    },
  });

  const resendInviteMutation = useMutation({
    mutationFn: (membershipId: string) => {
      setResendingId(membershipId);
      return apiRequest<{ invitation_email_sent?: boolean }>(
        `/memberships/${membershipId}/resend-invite`,
        {
          method: 'POST',
          organizationId: orgId,
          body: {},
        },
      );
    },
    onSuccess: (res) => {
      setResendingId(null);
      toast.success(
        res.data.invitation_email_sent
          ? 'Email undangan / tautan atur kata sandi berhasil dikirim ulang.'
          : 'Permintaan kirim ulang diproses, namun layanan email sedang tidak aktif.',
      );
    },
    onError: (err) => {
      setResendingId(null);
      toast.error(describeApiError(err, 'Gagal mengirim ulang email undangan.'));
    },
  });

  const branchNameById = useMemo(
    () => new Map(org.branches.map((b) => [b.id, b.name])),
    [org.branches],
  );

  const roleFilterOptions = useMemo(
    () => [
      { value: 'ALL', label: 'Semua peran' },
      ...(rolesQuery.data ?? []).map((r) => ({ value: r.id, label: r.name })),
    ],
    [rolesQuery.data],
  );

  const rawStaffItems = staffQuery.data?.items ?? [];
  const staffItems = useMemo(() => {
    if (roleFilter === 'ALL') return rawStaffItems;
    return rawStaffItems.filter((m) => m.role_assignments.some((r) => r.role_id === roleFilter));
  }, [rawStaffItems, roleFilter]);

  const staffUsage = usageQuery.data?.staff;
  const isAtOrOverQuota =
    staffUsage !== undefined && staffUsage.limit !== null && staffUsage.used >= staffUsage.limit;

  const columns = useMemo<ColumnDef<MembershipRow, unknown>[]>(() => {
    const base: ColumnDef<MembershipRow, unknown>[] = [
      {
        accessorKey: 'full_name',
        header: 'Nama',
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-ink">
              {row.original.full_name}
              {row.original.id === org.membership_id && (
                <span className="ml-1.5 text-xs font-normal text-forest-700">(Anda)</span>
              )}
            </p>
            <p className="font-mono text-xs text-ink-mute">{row.original.email}</p>
            {row.original.phone && (
              <p className="font-mono text-[11px] text-ink-mute">{row.original.phone}</p>
            )}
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
        cell: ({ row }) => renderStaffStatusBadge(row.original.status),
      },
    ];

    if (canManage) {
      base.push({
        id: 'actions',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => {
          const member = row.original;
          const isSelf = member.id === org.membership_id;
          const isInactive = member.status === 'SUSPENDED' || member.status === 'REVOKED';
          const isRevoked = member.status === 'REVOKED';
          const selfTooltip = 'Anda tidak dapat menangguhkan atau mencabut akun Anda sendiri.';

          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                iconLeft={<Shield className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => setEditingMember(member)}
              >
                Ubah Akses
              </Button>

              {!isSelf && !isInactive && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  title="Kirim ulang email undangan atau tautan atur kata sandi"
                  iconLeft={<Mail className="h-3.5 w-3.5" aria-hidden="true" />}
                  loading={resendInviteMutation.isPending && resendingId === member.id}
                  onClick={() => resendInviteMutation.mutate(member.id)}
                >
                  Kirim Ulang
                </Button>
              )}

              <Button
                type="button"
                size="sm"
                variant={isInactive ? 'secondary' : 'ghost'}
                disabled={isSelf || statusMutation.isPending}
                title={isSelf ? selfTooltip : undefined}
                onClick={() =>
                  setPendingAction({
                    member,
                    nextStatus: isInactive ? 'ACTIVE' : 'SUSPENDED',
                  })
                }
              >
                {isSelf ? 'Akun Anda' : isInactive ? 'Aktifkan' : 'Tangguhkan'}
              </Button>

              {!isRevoked && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isSelf || statusMutation.isPending}
                  title={isSelf ? selfTooltip : 'Cabut akses staf dari bisnis ini'}
                  iconLeft={<UserMinus className="h-3.5 w-3.5 text-danger-600" aria-hidden="true" />}
                  onClick={() =>
                    setPendingAction({
                      member,
                      nextStatus: 'REVOKED',
                    })
                  }
                >
                  Cabut
                </Button>
              )}
            </div>
          );
        },
      });
    }

    return base;
  }, [
    branchNameById,
    canManage,
    org.membership_id,
    resendInviteMutation,
    resendingId,
    statusMutation.isPending,
  ]);

  const confirmCopy = useMemo(() => {
    if (!pendingAction) return null;
    const { member, nextStatus } = pendingAction;
    if (nextStatus === 'SUSPENDED') {
      return {
        tone: 'danger' as const,
        title: 'Tangguhkan akses staf ini?',
        description: (
          <>
            Akses <strong>{member.full_name}</strong> ({member.email}) akan langsung ditangguhkan
            dari seluruh cabang. Anda dapat mengaktifkannya kembali kapan saja.
          </>
        ),
        confirmLabel: 'Ya, tangguhkan',
      };
    }
    if (nextStatus === 'REVOKED') {
      return {
        tone: 'danger' as const,
        title: 'Cabut akses staf dari bisnis ini?',
        description: (
          <>
            Keanggotaan <strong>{member.full_name}</strong> ({member.email}) akan berstatus{' '}
            <strong>Dicabut</strong> dan seluruh sesi aktifnya segera diblokir. Rekam jejak audit
            tetap terjaga.
          </>
        ),
        confirmLabel: 'Ya, cabut akses',
      };
    }
    return {
      tone: 'primary' as const,
      title: 'Aktifkan kembali akses staf?',
      description: (
        <>
          Keanggotaan <strong>{member.full_name}</strong> ({member.email}) akan kembali berstatus{' '}
          <strong>Aktif</strong> sesuai kuota staf paket langganan Anda.
        </>
      ),
      confirmLabel: 'Ya, aktifkan',
    };
  }, [pendingAction]);

  return (
    <>
      <Panel
        title="Daftar keanggotaan staf"
        description="Atur cabang, peran, dan status aktif setiap anggota tim pada bisnis Anda."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {staffUsage && (
              <Badge tone={isAtOrOverQuota ? 'warn' : 'forest'}>
                {staffUsage.used} / {staffUsage.limit ?? '∞'} staf
              </Badge>
            )}
            {canManage && (
              <Button
                type="button"
                size="sm"
                iconLeft={<UserPlus className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => setInviteOpen(true)}
              >
                Undang Staf
              </Button>
            )}
          </div>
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
                    onChange={(e) => setStatusFilter(e.target.value as StaffStatusFilterValue)}
                    options={STAFF_STATUS_FILTER_OPTIONS}
                    className="w-40"
                  />
                  <Select
                    placeholder="Filter peran…"
                    aria-label="Filter peran staf"
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value)}
                    options={roleFilterOptions}
                    className="w-44"
                  />
                </div>
              }
              emptyIcon={<Users className="h-5 w-5" aria-hidden="true" />}
              emptyTitle="Belum ada anggota staf"
              emptyDescription="Undang dokter, perawat, kasir, atau groomer untuk mulai bekerja bersama."
              emptyAction={
                canManage ? (
                  <Button
                    type="button"
                    size="sm"
                    iconLeft={<UserPlus className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setInviteOpen(true)}
                  >
                    Undang Staf
                  </Button>
                ) : undefined
              }
            />
            {staffItems.length > 0 && roleFilter === 'ALL' && (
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

      <Drawer
        open={inviteOpen}
        onClose={() => {
          if (!inviteSubmitting) setInviteOpen(false);
        }}
        size="lg"
        title="Undang Staf Baru"
        description="Atur identitas, cakupan cabang, dan peran awal dalam satu langkah."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={inviteSubmitting}
              onClick={() => setInviteOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="staff-invite-form"
              loading={inviteSubmitting}
              disabled={Boolean(currentUser && !currentUser.email_verified_at)}
            >
              Kirim undangan
            </Button>
          </>
        }
      >
        <StaffInviteForm
          org={org}
          orgSlug={orgSlug}
          user={currentUser}
          embedded
          formId="staff-invite-form"
          hideFooter
          onSubmittingChange={setInviteSubmitting}
          onSuccess={() => setInviteOpen(false)}
          onCancel={() => setInviteOpen(false)}
        />
      </Drawer>

      <Drawer
        open={Boolean(editingMember)}
        onClose={() => setEditingMember(null)}
        size="lg"
        title={editingMember ? `Atur Akses Staf — ${editingMember.full_name}` : 'Atur Akses Staf'}
        description="Sesuaikan cakupan cabang dan penugasan peran staf secara langsung."
        footer={
          <Button type="button" variant="secondary" onClick={() => setEditingMember(null)}>
            Tutup
          </Button>
        }
      >
        {editingMember && (
          <StaffAccessEditView
            org={org}
            orgSlug={orgSlug}
            membershipId={editingMember.id}
            embedded
            hideCloseButtons
            onClose={() => setEditingMember(null)}
          />
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(pendingAction && confirmCopy)}
        tone={confirmCopy?.tone ?? 'primary'}
        title={confirmCopy?.title ?? ''}
        description={confirmCopy?.description ?? null}
        confirmLabel={confirmCopy?.confirmLabel ?? 'Ya, lanjutkan'}
        loading={statusMutation.isPending}
        onCancel={() => setPendingAction(null)}
        onConfirm={() => {
          if (pendingAction) {
            statusMutation.mutate({
              id: pendingAction.member.id,
              status: pendingAction.nextStatus,
            });
          }
        }}
      />
    </>
  );
}
