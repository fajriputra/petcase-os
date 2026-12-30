'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { Skeleton } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { type CurrentUser, type MyOrganizationSummary } from '@/components/workspace-shell';
import { apiRequest } from '@/lib/api-client';
import {
  entitlementLabel,
  firstName,
  formatLongDate,
  greetingForHour,
  subscriptionStatusLabel,
} from '@/lib/format';
import { DashboardRolePerspectives } from '@/components/dashboard/dashboard-role-perspectives';
import type {
  SubscriptionBrief,
  UsageSummary,
} from '@/components/dashboard/dashboard.types';
import { tenantQueryKey } from '@/lib/query-keys';
import { cn } from '@/lib/cn';

export function DashboardPageContent({
  org,
  user,
  activeBranchCode,
  can,
  hasEntitlement,
}: {
  org: MyOrganizationSummary;
  user: CurrentUser | undefined;
  activeBranchCode: string | undefined;
  can: (permission: string) => boolean;
  hasEntitlement: (featureCode: string | undefined) => boolean;
}) {
  const orgId = org.organization_id;
  const branchSuffix = activeBranchCode ? `?branch=${encodeURIComponent(activeBranchCode)}` : '';
  const activeBranch = org.branches.find((b) => b.code === activeBranchCode) ?? org.branches[0];

  const usageQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'subscription-usage'),
    queryFn: async () =>
      (await apiRequest<UsageSummary>('/subscription/usage', { organizationId: orgId })).data,
    enabled: can('org.billing.read'),
    retry: false,
  });

  const subQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'subscription-current'),
    queryFn: async () =>
      (await apiRequest<SubscriptionBrief>('/subscription/current', { organizationId: orgId }))
        .data,
    enabled: can('org.billing.read'),
    retry: false,
  });

  const booleanModules = org.entitlements.filter((e) => e.entitlement_type === 'BOOLEAN');
  const enabledModules = booleanModules.filter((e) => e.is_enabled);
  const now = new Date();
  const greeting = `${greetingForHour(now, org.timezone)}${user ? `, ${firstName(user.full_name)}` : ''}`;

  const branchUsed = usageQuery.data?.branches.used ?? org.branches.length;
  const branchLimit = usageQuery.data?.branches.limit ?? null;
  const staffUsed = usageQuery.data?.staff.used ?? null;
  const staffLimit = usageQuery.data?.staff.limit ?? null;

  return (
    <div className="space-y-8">
      {/* Pita sapaan & konteks hari ini */}
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-5">
        <div>
          <p className="font-display text-2xl text-ink">{greeting}</p>
          <p className="mt-1 text-sm text-ink-soft">
            {formatLongDate(now, org.timezone)} · Fokus cabang{' '}
            <span className="font-medium text-ink">{activeBranch?.name ?? '—'}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {org.roles.map((r, i) => (
            <Badge key={`${r.role_code}-${r.branch_id ?? i}`} tone="forest">
              {r.role_name}
            </Badge>
          ))}
        </div>
      </div>

      {/* Perspektif Dasbor Peran */}
      <DashboardRolePerspectives
        orgSlug={org.slug}
        branchSuffix={branchSuffix}
        defaultRoleCode={org.roles[0]?.role_code}
        can={can}
        hasEntitlement={hasEntitlement}
      />

      {/* Ringkasan metrik nyata dari API (tanpa angka rekaan) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-line bg-white p-5">
          <div className="flex items-center justify-between text-ink-mute">
            <span className="text-xs font-medium uppercase tracking-[0.06em]">Cabang aktif</span>
            <Building2 className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-3 font-display text-3xl tabular-nums text-ink">
            {branchUsed}
            {branchLimit !== null && (
              <span className="text-base font-sans font-normal text-ink-mute">
                {' '}
                / {branchLimit}
              </span>
            )}
          </p>
          <p className="mt-1 text-xs text-ink-mute">
            Cakupan akun: {org.branch_scope_mode === 'ALL_BRANCHES' ? 'Semua cabang' : 'Terpilih'}
          </p>
        </div>

        {can('org.billing.read') && (
          <div className="rounded-lg border border-line bg-white p-5">
            <div className="flex items-center justify-between text-ink-mute">
              <span className="text-xs font-medium uppercase tracking-[0.06em]">Anggota staf</span>
              <Users className="h-4 w-4" aria-hidden="true" />
            </div>
            <p className="mt-3 font-display text-3xl tabular-nums text-ink">
              {usageQuery.isLoading ? (
                <Skeleton className="h-8 w-16" />
              ) : staffUsed !== null ? (
                <>
                  {staffUsed}
                  {staffLimit !== null && (
                    <span className="text-base font-sans font-normal text-ink-mute">
                      {' '}
                      / {staffLimit}
                    </span>
                  )}
                </>
              ) : (
                '—'
              )}
            </p>
            <p className="mt-1 text-xs text-ink-mute">
              {usageQuery.isError ? 'Data belum dapat dimuat' : 'Staf aktif & diundang'}
            </p>
          </div>
        )}

        <div className="rounded-lg border border-line bg-white p-5">
          <div className="flex items-center justify-between text-ink-mute">
            <span className="text-xs font-medium uppercase tracking-[0.06em]">Modul aktif</span>
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-3 font-display text-3xl tabular-nums text-ink">
            {enabledModules.length}
            <span className="text-base font-sans font-normal text-ink-mute">
              {' '}
              / {booleanModules.length}
            </span>
          </p>
          <p className="mt-1 text-xs text-ink-mute">Ditegakkan oleh entitlement server</p>
        </div>

        {can('org.billing.read') && (
          <div className="rounded-lg border border-line bg-white p-5">
            <div className="flex items-center justify-between text-ink-mute">
              <span className="text-xs font-medium uppercase tracking-[0.06em]">
                Paket langganan
              </span>
              <CreditCard className="h-4 w-4" aria-hidden="true" />
            </div>
            <p className="mt-3 truncate font-display text-xl text-ink">
              {subQuery.isLoading ? (
                <Skeleton className="h-7 w-32" />
              ) : (
                (subQuery.data?.plan.name ?? 'Akses staf')
              )}
            </p>
            <p className="mt-1.5 text-xs text-forest-700">
              {subQuery.data ? subscriptionStatusLabel(subQuery.data.status) : org.status}
            </p>
          </div>
        )}
      </div>

      {/* Dua kolom utama: Cabang & Modul aktif */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          title="Cabang yang dapat Anda akses"
          description="Setiap perubahan cabang tetap terikat pada URL tab agar aman dipakai di banyak tab."
          actions={
            can('org.branch.manage') ? (
              <Link
                href={`/org/${org.slug}/settings/branches${branchSuffix}`}
                className="inline-flex items-center gap-1 text-xs font-medium text-forest-700 hover:underline underline-offset-4"
              >
                <span>Kelola cabang</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : undefined
          }
          flush
        >
          <ul className="divide-y divide-line">
            {org.branches.map((branch) => {
              const isActive = branch.id === activeBranch?.id;
              return (
                <li
                  key={branch.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:flex-nowrap sm:gap-4 sm:px-5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-ink">
                      <span className="truncate">{branch.name}</span>
                      {isActive && <Badge tone="forest">Aktif di tab ini</Badge>}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-ink-mute">Kode: {branch.code}</p>
                  </div>
                  <Badge tone={branch.is_active ? 'ok' : 'neutral'}>
                    {branch.is_active ? 'Beroperasi' : 'Nonaktif'}
                  </Badge>
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel
          title="Modul aktif pada paket Anda"
          description="Penambahan modul dilakukan melalui menu Langganan & modul."
          actions={
            can('org.billing.read') ? (
              <Link
                href={`/org/${org.slug}/settings/subscription${branchSuffix}`}
                className="inline-flex items-center gap-1 text-xs font-medium text-forest-700 hover:underline underline-offset-4"
              >
                <span>Atur paket</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : undefined
          }
        >
          <div className="flex flex-wrap gap-2">
            {org.entitlements
              .filter((e) => e.entitlement_type === 'BOOLEAN')
              .map((e) => (
                <span
                  key={e.feature_code}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium',
                    e.is_enabled
                      ? 'border-forest-200 bg-forest-50 text-forest-800'
                      : 'border-line bg-paper/60 text-ink-mute line-through',
                  )}
                >
                  {e.is_enabled && <CheckCircle2 className="h-3.5 w-3.5 text-forest-700" />}
                  {entitlementLabel(e.feature_code)}
                </span>
              ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
