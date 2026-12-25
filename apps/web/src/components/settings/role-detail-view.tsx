'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  EyeOff,
  Layers,
  Lock,
  Pencil,
  Search,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  ROLE_PERMISSION_MENU_MATRIX,
  ROLE_PERMISSION_SECTION_ORDER,
} from '@/components/settings/role-permissions-matrix.constants';
import { countEffectiveRolePermissions } from '@/components/settings/role-permissions-matrix.utils';
import type { RoleDetailViewProps, RoleRow } from '@/components/settings/settings.types';
import { Alert, EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { tenantQueryKey } from '@/lib/query-keys';

export function RoleDetailView({
  orgId,
  orgSlug,
  roleId,
  canManage,
  hasEntitlement,
}: RoleDetailViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const backHref = `/org/${orgSlug}/settings/roles`;

  const rolesQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'roles'),
    queryFn: async () => (await apiRequest<RoleRow[]>('/roles', { organizationId: orgId })).data,
    retry: false,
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
            <Link
              href={`/org/${orgSlug}/settings/roles/${role.id}/edit`}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-sm font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit peran & izin
            </Link>
          )}
          {canManage && (
            <Link
              href={`/org/${orgSlug}/settings/roles/new?cloneFrom=${role.id}`}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3.5 text-sm font-medium text-ink transition-colors hover:bg-paper"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Duplikat ke peran baru
            </Link>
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
    </div>
  );
}
