'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  EyeOff,
  Layers,
  Lock,
  Pencil,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useState } from 'react';
import { RoleCreateForm } from '@/components/settings/role-create-form';
import { RoleEditForm } from '@/components/settings/role-edit-form';
import {
  ROLE_PERMISSION_MENU_MATRIX,
  ROLE_PERMISSION_SECTION_ORDER,
} from '@/components/settings/role-permissions-matrix.constants';
import { countEffectiveRolePermissions } from '@/components/settings/role-permissions-matrix.utils';
import type { RoleDetailViewProps, RoleRow } from '@/components/settings/settings.types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Alert, EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import type { MyOrganizationSummary } from '@/components/workspace-shell.types';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { extractList } from '@/lib/extract-list';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';

export function RoleDetailView({
  orgId,
  orgSlug,
  roleId,
  canManage,
  hasEntitlement,
}: RoleDetailViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editReady, setEditReady] = useState(false);
  const [cloneOpen, setCloneOpen] = useState(false);
  const [cloneSubmitting, setCloneSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const backHref = `/org/${orgSlug}/settings/roles`;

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

  const rolesQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'roles'),
    queryFn: async () => {
      const res = await apiRequest<RoleRow[]>('/roles', { organizationId: orgId });
      return extractList<RoleRow>(res.data);
    },
    retry: false,
  });

  const deleteMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/roles/${roleId}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      setConfirmDelete(false);
      toast.success('Peran kustom berhasil dihapus.');
      void queryClient.invalidateQueries({ queryKey: tenantQueryKey(orgId, null, 'roles') });
      router.push(backHref);
    },
    onError: (err) => {
      setConfirmDelete(false);
      toast.error(describeApiError(err, 'Gagal menghapus peran kustom.'));
    },
  });

  const resetMutation = useMutation({
    mutationFn: () =>
      apiRequest<RoleRow>(`/roles/${roleId}/reset-default`, {
        method: 'POST',
        organizationId: orgId,
        body: {},
      }),
    onSuccess: (res) => {
      setConfirmReset(false);
      toast.success(`Peran "${res.data.name}" berhasil dikembalikan ke izin bawaan.`);
      void queryClient.invalidateQueries({ queryKey: tenantQueryKey(orgId, null, 'roles') });
      void queryClient.invalidateQueries({ queryKey: ['me', 'organizations'] });
    },
    onError: (err) => {
      setConfirmReset(false);
      toast.error(describeApiError(err, 'Gagal mengembalikan peran ke izin bawaan.'));
    },
  });

  const role = useMemo(
    () => (rolesQuery.data ?? []).find((r) => r.id === roleId) ?? null,
    [rolesQuery.data, roleId],
  );

  const groupedMatrix = useMemo(() => {
    if (!role) return [];
    const codeSet = new Set(role.permission_codes);
    const q = searchQuery.trim().toLowerCase();

    const menus = ROLE_PERMISSION_MENU_MATRIX.filter(
      (menu) => !menu.entitlement || hasEntitlement(menu.entitlement),
    )
      .map((menu) => {
        if (menu.tabs && menu.tabs.length > 0) {
          const tabs = menu.tabs
            .filter((t) => !t.entitlement || hasEntitlement(t.entitlement))
            .map((t) => {
              const actions = t.actions.map((a) => ({ ...a, enabled: codeSet.has(a.code) }));
              const filteredActions = q
                ? actions.filter(
                    (a) =>
                      a.label.toLowerCase().includes(q) ||
                      t.label.toLowerCase().includes(q) ||
                      menu.label.toLowerCase().includes(q),
                  )
                : actions;
              return {
                id: t.id,
                label: t.label,
                actions: filteredActions,
                enabledCount: actions.filter((a) => a.enabled).length,
                totalCount: actions.length,
              };
            })
            .filter((t) => t.actions.length > 0);
          const enabledCount = tabs.reduce((acc, t) => acc + t.enabledCount, 0);
          const totalCount = tabs.reduce((acc, t) => acc + t.totalCount, 0);
          return tabs.length > 0
            ? { ...menu, tabs, actions: undefined, enabledCount, totalCount }
            : null;
        }
        const actions = (menu.actions ?? []).map((a) => ({ ...a, enabled: codeSet.has(a.code) }));
        const filteredActions = q
          ? actions.filter(
              (a) => a.label.toLowerCase().includes(q) || menu.label.toLowerCase().includes(q),
            )
          : actions;
        return filteredActions.length > 0
          ? {
              ...menu,
              tabs: undefined,
              actions: filteredActions,
              enabledCount: actions.filter((a) => a.enabled).length,
              totalCount: actions.length,
            }
          : null;
      })
      .filter((m): m is NonNullable<typeof m> => m !== null);

    return ROLE_PERMISSION_SECTION_ORDER.map((section) => ({
      section,
      menus: menus.filter((m) => m.section === section),
    })).filter((g) => g.menus.length > 0);
  }, [role, hasEntitlement, searchQuery]);

  if (rolesQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (rolesQuery.isError) {
    return (
      <Panel>
        <ErrorState error={rolesQuery.error} onRetry={() => void rolesQuery.refetch()} />
      </Panel>
    );
  }

  if (!role) {
    return (
      <Panel>
        <EmptyState
          icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
          title="Peran tidak ditemukan"
          description="Peran yang Anda cari mungkin telah dihapus atau tidak tersedia di bisnis ini."
          action={
            <Link
              href={backHref}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-forest-700 px-3.5 text-sm font-medium text-paper hover:bg-forest-800"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Kembali ke daftar peran
            </Link>
          }
        />
      </Panel>
    );
  }

  const isLockedOwner = role.is_system && role.code === 'ORG_OWNER';
  const isEditableSystem = role.is_system && !isLockedOwner;
  const memberCount = role.member_count ?? 0;
  const permStats = countEffectiveRolePermissions(role.permission_codes, hasEntitlement);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Kembali ke daftar peran
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {canManage && !isLockedOwner && (
            <Button
              type="button"
              size="sm"
              iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => setEditOpen(true)}
            >
              Edit peran &amp; izin
            </Button>
          )}
          {canManage && isEditableSystem && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              iconLeft={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => setConfirmReset(true)}
            >
              Reset ke Bawaan
            </Button>
          )}
          {canManage && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              iconLeft={<Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => setCloneOpen(true)}
            >
              Duplikat ke peran baru
            </Button>
          )}
          {canManage && !role.is_system && (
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
              onClick={() => setConfirmDelete(true)}
            >
              Hapus Peran
            </Button>
          )}
        </div>
      </div>

      <Panel>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-2xl font-semibold text-ink">{role.name}</h2>
              {isLockedOwner ? (
                <Badge tone="forest">
                  <Lock className="mr-1 h-3 w-3" aria-hidden="true" />
                  Pemilik (terkunci permanen)
                </Badge>
              ) : role.is_system ? (
                <Badge tone="neutral">Bawaan (dapat diedit)</Badge>
              ) : (
                <Badge tone="forest">Peran Kustom</Badge>
              )}
              <Badge tone="neutral">
                <Users className="mr-1 h-3 w-3" aria-hidden="true" />
                {memberCount} staf
              </Badge>
            </div>
            <p className="font-mono text-xs text-ink-mute">Kode: {role.code}</p>
            <p className="text-sm text-ink-soft">
              {role.description || 'Belum ada ringkasan tanggung jawab untuk peran ini.'}
            </p>
          </div>
          <div className="rounded-xl border border-forest-200 bg-forest-50/55 px-4 py-3 text-right">
            <p className="text-xs font-medium text-forest-800">Hak Akses Aktif (Sesuai Paket)</p>
            <p className="font-mono text-2xl font-bold tabular-nums text-forest-900">
              {permStats.activeCount}
            </p>
            {permStats.hiddenByPlanCount > 0 && (
              <p className="mt-0.5 text-[11px] text-forest-800/80">
                +{permStats.hiddenByPlanCount} izin modul paket lain tersimpan aman
              </p>
            )}
          </div>
        </div>
      </Panel>

      {isLockedOwner && (
        <Alert tone="info">
          Peran <strong>Pemilik Bisnis</strong> memiliki seluruh hak akses operasional & pengaturan
          dan dikunci secara permanen agar akun pemilik tidak pernah kehilangan akses.
        </Alert>
      )}

      <Panel
        title="Rincian Hak Akses Menu & Tab"
        description="Menampilkan hak akses sesuai modul aktif pada paket langganan bisnis Anda. Menu atau tab tanpa akses otomatis disembunyikan bagi pemegang peran ini."
        actions={
          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari menu, tab, atau hak akses…"
              className="h-9 w-full rounded-lg border border-line-strong bg-white pl-8 pr-3 text-xs text-ink focus:border-forest-600 focus:outline-none"
            />
          </div>
        }
      >
        {groupedMatrix.length === 0 ? (
          <EmptyState
            compact
            icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
            title="Tidak ada menu yang cocok"
            description="Coba ubah kata kunci pencarian untuk melihat hak akses lainnya."
          />
        ) : (
          <div className="space-y-6">
            {groupedMatrix.map(({ section, menus }) => (
              <div key={section} className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-forest-800">
                  {section}
                </p>
                <div className="grid gap-3 lg:grid-cols-2">
                  {menus.map((menu) => (
                    <div
                      key={menu.id}
                      className={cn(
                        'rounded-xl border p-4',
                        menu.enabledCount > 0
                          ? 'border-forest-700/35 bg-white'
                          : 'border-line bg-paper/35 opacity-80',
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-ink">{menu.label}</p>
                          <p className="mt-0.5 text-xs text-ink-soft">{menu.description}</p>
                        </div>
                        {menu.enabledCount > 0 ? (
                          <Badge tone="forest">
                            {menu.enabledCount}/{menu.totalCount} aktif
                          </Badge>
                        ) : (
                          <Badge tone="neutral">
                            <EyeOff className="mr-1 h-3 w-3" aria-hidden="true" />
                            Disembunyikan
                          </Badge>
                        )}
                      </div>

                      {menu.tabs && menu.tabs.length > 0 ? (
                        <div className="mt-3 space-y-2">
                          {menu.tabs.map((tab) => (
                            <div
                              key={tab.id}
                              className={cn(
                                'rounded-lg border px-3 py-2',
                                tab.enabledCount > 0
                                  ? 'border-forest-200/80 bg-forest-50/35'
                                  : 'border-line bg-white/60',
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                                  <Layers className="h-3 w-3 text-forest-700" aria-hidden="true" />
                                  {tab.label}
                                </span>
                                <span className="font-mono text-[11px] text-ink-mute">
                                  {tab.enabledCount}/{tab.totalCount}
                                </span>
                              </div>
                              <ul className="mt-1.5 space-y-1">
                                {tab.actions.map((a) => (
                                  <li
                                    key={a.code}
                                    className={cn(
                                      'flex items-center gap-1.5 text-xs',
                                      a.enabled
                                        ? 'font-medium text-ink'
                                        : 'text-ink-mute line-through',
                                    )}
                                  >
                                    <CheckCircle2
                                      className={cn(
                                        'h-3.5 w-3.5 shrink-0',
                                        a.enabled ? 'text-forest-700' : 'text-line-strong',
                                      )}
                                      aria-hidden="true"
                                    />
                                    <span>{a.label}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <ul className="mt-3 space-y-1.5 border-t border-line pt-2.5">
                          {(menu.actions ?? []).map((a) => (
                            <li
                              key={a.code}
                              className={cn(
                                'flex items-center gap-1.5 text-xs',
                                a.enabled ? 'font-medium text-ink' : 'text-ink-mute line-through',
                              )}
                            >
                              <CheckCircle2
                                className={cn(
                                  'h-3.5 w-3.5 shrink-0',
                                  a.enabled ? 'text-forest-700' : 'text-line-strong',
                                )}
                                aria-hidden="true"
                              />
                              <span>{a.label}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Drawer
        open={editOpen}
        onClose={() => {
          if (!editSubmitting) setEditOpen(false);
        }}
        size="lg"
        title={`Ubah Peran — ${role.name}`}
        description="Perubahan hanya berlaku pada bisnis Anda sendiri dan langsung memperbarui akses staf terkait."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={editSubmitting}
              onClick={() => setEditOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="role-detail-edit-form"
              loading={editSubmitting}
              disabled={!editReady}
            >
              Simpan perubahan peran
            </Button>
          </>
        }
      >
        <RoleEditForm
          orgId={orgId}
          orgSlug={orgSlug}
          roleId={role.id}
          can={canCode}
          hasEntitlement={hasEntitlement}
          embedded
          formId="role-detail-edit-form"
          hideFooter
          onSubmittingChange={setEditSubmitting}
          onFormReadyChange={setEditReady}
          onSuccess={() => setEditOpen(false)}
          onCancel={() => setEditOpen(false)}
        />
      </Drawer>

      <Drawer
        open={cloneOpen}
        onClose={() => {
          if (!cloneSubmitting) setCloneOpen(false);
        }}
        size="lg"
        title={`Duplikat Peran — ${role.name}`}
        description="Buat peran kustom baru berdasarkan konfigurasi hak akses peran ini."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={cloneSubmitting}
              onClick={() => setCloneOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" form="role-detail-clone-form" loading={cloneSubmitting}>
              Simpan peran kustom
            </Button>
          </>
        }
      >
        <RoleCreateForm
          orgId={orgId}
          orgSlug={orgSlug}
          can={canCode}
          hasEntitlement={hasEntitlement}
          cloneFromId={role.id}
          embedded
          formId="role-detail-clone-form"
          hideFooter
          onSubmittingChange={setCloneSubmitting}
          onSuccess={() => setCloneOpen(false)}
          onCancel={() => setCloneOpen(false)}
        />
      </Drawer>

      <ConfirmDialog
        open={confirmDelete}
        tone="danger"
        title={`Hapus peran "${role.name}"?`}
        description="Peran kustom ini akan dihapus permanen dari organisasi. Tindakan ini tidak dapat dibatalkan."
        confirmLabel="Ya, hapus peran"
        loading={deleteMutation.isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => deleteMutation.mutate()}
      />

      <ConfirmDialog
        open={confirmReset}
        tone="primary"
        title={`Reset "${role.name}" ke izin bawaan?`}
        description="Seluruh hak akses peran bawaan ini akan dikembalikan ke konfigurasi standar Pawsnora dan langsung berlaku untuk staf terkait."
        confirmLabel="Ya, reset ke bawaan"
        loading={resetMutation.isPending}
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => resetMutation.mutate()}
      />
    </div>
  );
}
