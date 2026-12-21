'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BRANCH_SCOPE_OPTIONS } from '@/components/settings/settings.constants';
import type { MembershipRow, RoleOption } from '@/components/settings/settings.types';
import { Button } from '@/components/ui/button';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { CheckboxField, SelectField } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import type { MyOrganizationSummary } from '@/components/workspace-shell.types';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { businessEntityLabel } from '@/lib/format';
import { useUnsavedChangesWarning } from '@/lib/forms/use-unsaved-warning';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';

export function StaffAccessEditView({
  org,
  orgSlug,
  membershipId,
}: {
  org: MyOrganizationSummary;
  orgSlug: string;
  membershipId: string;
}) {
  const orgId = org.organization_id;
  const entityLower = businessEntityLabel(org.business_type).toLowerCase();
  const backHref = `/org/${orgSlug}/settings/staff`;
  const queryClient = useQueryClient();

  const [editScopeMode, setEditScopeMode] = useState<'EXPLICIT' | 'ALL_BRANCHES'>('EXPLICIT');
  const [editBranchIds, setEditBranchIds] = useState<string[]>([]);
  const [roleTargetScope, setRoleTargetScope] = useState<string>('ORG');
  const [editAssignments, setEditAssignments] = useState<
    Array<{ role_id: string; branch_id: string | null; role_name: string }>
  >([]);
  const lastSyncKey = useRef<string>('');

  const staffQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'memberships'),
    queryFn: async () =>
      (await apiRequest<MembershipRow[]>('/memberships', { organizationId: orgId })).data,
    retry: false,
  });

  const rolesQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'roles'),
    queryFn: async () => (await apiRequest<RoleOption[]>('/roles', { organizationId: orgId })).data,
    retry: false,
  });

  const member = (staffQuery.data ?? []).find((m) => m.id === membershipId) ?? null;

  useEffect(() => {
    if (!member) return;
    const key = `${member.id}:${member.branch_scope_mode}:${member.branch_ids.join(',')}:${member.role_assignments.map((r) => `${r.role_id}:${r.branch_id ?? 'ORG'}`).join(',')}`;
    if (lastSyncKey.current !== key) {
      lastSyncKey.current = key;
      setEditScopeMode(member.branch_scope_mode);
      setEditBranchIds([...member.branch_ids]);
      setEditAssignments(
        member.role_assignments.map((r) => ({
          role_id: r.role_id,
          branch_id: r.branch_id,
          role_name: r.role_name,
        })),
      );
    }
  }, [member]);

  const branchNameById = useMemo(
    () => new Map(org.branches.map((b) => [b.id, b.name])),
    [org.branches],
  );

  const branchesDirty =
    member !== null &&
    (member.branch_scope_mode !== editScopeMode ||
      (editScopeMode === 'EXPLICIT' &&
        [...member.branch_ids].sort().join(',') !== [...editBranchIds].sort().join(',')));

  const rolesDirty =
    member !== null &&
    member.role_assignments
      .map((r) => `${r.role_id}:${r.branch_id ?? 'ORG'}`)
      .sort()
      .join(',') !==
      editAssignments
        .map((r) => `${r.role_id}:${r.branch_id ?? 'ORG'}`)
        .sort()
        .join(',');

  useUnsavedChangesWarning(branchesDirty || rolesDirty);

  function invalidateStaffRelated() {
    void queryClient.invalidateQueries({ queryKey: tenantQueryKey(orgId, null, 'memberships') });
    void queryClient.invalidateQueries({ queryKey: ['me', 'organizations'] });
  }

  const saveBranchesMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/memberships/${membershipId}/branches`, {
        method: 'PUT',
        organizationId: orgId,
        body: {
          branch_scope_mode: editScopeMode,
          branch_ids: editScopeMode === 'ALL_BRANCHES' ? [] : editBranchIds,
        },
      }),
    onSuccess: () => {
      toast.success('Cakupan cabang staf diperbarui.');
      invalidateStaffRelated();
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memperbarui cakupan cabang.')),
  });

  const saveRolesMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/memberships/${membershipId}/roles`, {
        method: 'PUT',
        organizationId: orgId,
        body: {
          assignments: editAssignments.map((a) => ({
            role_id: a.role_id,
            branch_id: a.branch_id,
          })),
        },
      }),
    onSuccess: () => {
      toast.success('Penugasan peran staf disimpan.');
      invalidateStaffRelated();
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memperbarui penugasan peran.')),
  });

  function toggleBranchId(branchId: string, checked: boolean) {
    setEditBranchIds((prev) =>
      checked ? Array.from(new Set([...prev, branchId])) : prev.filter((id) => id !== branchId),
    );
  }

  function toggleRoleAssignment(role: RoleOption, checked: boolean) {
    const branchId = roleTargetScope === 'ORG' ? null : roleTargetScope;
    setEditAssignments((prev) => {
      const exists = prev.some((a) => a.role_id === role.id && a.branch_id === branchId);
      if (checked && !exists) {
        return [...prev, { role_id: role.id, branch_id: branchId, role_name: role.name }];
      }
      if (!checked && exists) {
        return prev.filter((a) => !(a.role_id === role.id && a.branch_id === branchId));
      }
      return prev;
    });
  }

  function removeAssignment(roleId: string, branchId: string | null) {
    setEditAssignments((prev) =>
      prev.filter((a) => !(a.role_id === roleId && a.branch_id === branchId)),
    );
  }

  const targetBranchValue = roleTargetScope === 'ORG' ? null : roleTargetScope;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Kembali ke daftar staf</span>
        </Link>
      </div>

      {staffQuery.isLoading ? (
        <Panel>
          <div className="space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
        </Panel>
      ) : !member ? (
        <Panel>
          <p className="text-sm text-ink-mute">Data staf tidak ditemukan.</p>
        </Panel>
      ) : (
        <>
          <Panel
            title={`Cakupan cabang: ${member.full_name}`}
            description={`${member.email} · Tentukan cabang mana saja yang dapat diakses staf ini.`}
          >
            <div className="space-y-4">
              <SelectField
                placeholder="Pilih mode akses cabang…"
                name="editBranchScopeMode"
                label="Mode akses cabang"
                value={editScopeMode}
                onChange={(e) => setEditScopeMode(e.target.value as 'EXPLICIT' | 'ALL_BRANCHES')}
                options={[...BRANCH_SCOPE_OPTIONS]}
              />

              {editScopeMode === 'EXPLICIT' ? (
                <div className="grid gap-3 rounded-lg border border-line bg-paper/30 p-4 sm:grid-cols-2">
                  {org.branches.map((branch) => (
                    <CheckboxField
                      key={branch.id}
                      name={`member-branch-${branch.id}`}
                      label={branch.name}
                      description={`Kode: ${branch.code}`}
                      checked={editBranchIds.includes(branch.id)}
                      onChange={(e) => toggleBranchId(branch.id, e.target.checked)}
                    />
                  ))}
                </div>
              ) : (
                <p className="text-sm text-ink-soft">
                  Anggota ini memiliki akses ke seluruh cabang aktif yang ada maupun cabang baru.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line pt-4">
                <Link
                  href={backHref}
                  className="inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg border border-line-strong bg-white px-4 text-sm font-medium text-ink transition-colors hover:bg-paper-deep"
                >
                  Batal
                </Link>
                <Button
                  disabled={!branchesDirty}
                  loading={saveBranchesMutation.isPending}
                  loadingText="Menyimpan…"
                  onClick={() => saveBranchesMutation.mutate()}
                >
                  Simpan cakupan cabang
                </Button>
              </div>
            </div>
          </Panel>

          <Panel
            title="Penugasan peran"
            description="Tetapkan peran secara menyeluruh atau khusus pada cabang tertentu."
          >
            <div className="space-y-4">
              {editAssignments.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {editAssignments.map((a) => (
                    <span
                      key={`${a.role_id}:${a.branch_id ?? 'ORG'}`}
                      className="inline-flex items-center gap-1.5 rounded-md border border-forest-200 bg-forest-50 px-2.5 py-1 text-xs font-medium text-forest-800"
                    >
                      <span>
                        {a.role_name} ·{' '}
                        {a.branch_id
                          ? (branchNameById.get(a.branch_id) ?? 'Cabang')
                          : `Seluruh ${entityLower}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeAssignment(a.role_id, a.branch_id)}
                        aria-label={`Hapus peran ${a.role_name}`}
                        className="rounded p-0.5 hover:bg-forest-100"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-ink-mute">
                  Belum ada peran yang dipilih untuk anggota ini.
                </p>
              )}

              <SelectField
                placeholder="Pilih terapkan centang peran untuk cakupan…"
                name="roleTargetScope"
                label="Terapkan centang peran untuk cakupan"
                value={roleTargetScope}
                onChange={(e) => setRoleTargetScope(e.target.value)}
                options={[
                  { value: 'ORG', label: `Seluruh ${entityLower}` },
                  ...org.branches.map((b) => ({ value: b.id, label: `Cabang: ${b.name}` })),
                ]}
              />

              {rolesQuery.isLoading ? (
                <Skeleton className="h-28 w-full" />
              ) : rolesQuery.isError ? (
                <ErrorState error={rolesQuery.error} onRetry={() => void rolesQuery.refetch()} />
              ) : (
                <div className="grid gap-3 rounded-lg border border-line bg-paper/30 p-4 sm:grid-cols-2">
                  {rolesQuery.data?.map((role) => {
                    const checked = editAssignments.some(
                      (a) => a.role_id === role.id && a.branch_id === targetBranchValue,
                    );
                    return (
                      <CheckboxField
                        key={`${role.id}:${roleTargetScope}`}
                        name={`assign-role-${role.id}-${roleTargetScope}`}
                        label={role.name}
                        description={role.code}
                        checked={checked}
                        onChange={(e) => toggleRoleAssignment(role, e.target.checked)}
                      />
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line pt-4">
                <Link
                  href={backHref}
                  className="inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg border border-line-strong bg-white px-4 text-sm font-medium text-ink transition-colors hover:bg-paper-deep"
                >
                  Batal
                </Link>
                <Button
                  disabled={!rolesDirty}
                  loading={saveRolesMutation.isPending}
                  loadingText="Menyimpan…"
                  onClick={() => saveRolesMutation.mutate()}
                >
                  Simpan peran
                </Button>
              </div>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
