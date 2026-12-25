'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ApiClientError, apiRequest, describeApiError } from '@/lib/api-client';
import { useBranchRealtime } from '@/hooks/use-branch-realtime';
import { cn } from '@/lib/cn';
import { businessEntityLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { PageHeader } from '../ui/panel';
import { matchesPermissionRule } from '../ui/tab-bar.utils';
import { WORKSPACE_NAV_GROUPS } from '../workspace-shell.constants';
import type {
  CurrentUser,
  MyOrganizationSummary,
  WorkspaceShellProps,
} from '../workspace-shell.types';
import { EmailVerificationBanner } from './email-verification-banner';
import { SubscriptionStatusBanner } from './subscription-status-banner';
import { WorkspaceAccessDenied } from './workspace-access-denied';
import { WorkspaceOrgNotFound } from './workspace-org-not-found';
import { WorkspaceSidebar } from './workspace-sidebar';
import { WorkspaceSkeleton } from './workspace-skeleton';
import { WorkspaceTopbar } from './workspace-topbar';

export function WorkspaceShellInner({
  orgSlug,
  title,
  description,
  actions,
  permission,
  entitlement,
  children,
}: WorkspaceShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);

  const orgsQuery = useQuery({
    queryKey: ['me', 'organizations'],
    queryFn: async () => (await apiRequest<MyOrganizationSummary[]>('/me/organizations')).data,
    retry: (count, err) => !(err instanceof ApiClientError && err.isUnauthenticated) && count < 2,
    retryDelay: 1500,
  });
  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: async () => (await apiRequest<CurrentUser>('/me')).data,
    retry: (count, err) => !(err instanceof ApiClientError && err.isUnauthenticated) && count < 2,
    retryDelay: 1500,
  });

  const logoutMutation = useMutation({
    mutationFn: () => apiRequest('/auth/logout', { method: 'POST' }),
    onSettled: () => {
      queryClient.clear();
      router.replace('/auth/login');
    },
  });

  const resendMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ sent: boolean; already_verified: boolean }>('/auth/resend-verification', {
        method: 'POST',
        body: {},
      }),
    onSuccess: (res) => {
      if (res.data.already_verified) {
        toast.info('Email Anda sudah terverifikasi.');
        void queryClient.invalidateQueries({ queryKey: ['me'] });
        return;
      }
      toast.success(
        res.data.sent
          ? 'Email verifikasi dikirim. Periksa kotak masuk Anda.'
          : 'Email belum dapat dikirim. Coba lagi beberapa saat lagi.',
      );
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengirim email verifikasi.')),
  });

  useEffect(() => {
    if (orgsQuery.error instanceof ApiClientError && orgsQuery.error.isUnauthenticated) {
      queryClient.clear();
      router.replace('/auth/login?reason=expired');
    }
  }, [orgsQuery.error, queryClient, router]);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const activeOrg = orgsQuery.data?.find((o) => o.slug === orgSlug);
  const queryBranchCode = searchParams.get('branch');
  const activeBranch = activeOrg
    ? (activeOrg.branches.find((b) => b.code === queryBranchCode) ?? activeOrg.branches[0])
    : undefined;

  useBranchRealtime(activeOrg?.organization_id, activeBranch?.id);

  if (orgsQuery.isLoading) {
    return <WorkspaceSkeleton />;
  }

  if (orgsQuery.isError || !activeOrg) {
    return <WorkspaceOrgNotFound />;
  }

  const branchSuffix = activeBranch ? `?branch=${encodeURIComponent(activeBranch.code)}` : '';

  function changeBranch(code: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set('branch', code);
    router.replace(`${pathname}?${params.toString()}`);
  }

  const user = meQuery.data;
  const entityLabel = businessEntityLabel(activeOrg.business_type);
  const resolvedDescription =
    typeof description === 'function' ? description(entityLabel) : description;
  const effectivePermissions =
    activeBranch?.id && activeOrg.permissions_by_branch?.[activeBranch.id]
      ? activeOrg.permissions_by_branch[activeBranch.id]
      : (activeOrg.org_wide_permissions ?? activeOrg.permissions ?? []);
  const permissionSet = new Set(effectivePermissions);
  const can = (code: string) => permissionSet.has(code);

  const entitlementMap = new Map(
    (activeOrg.entitlements ?? []).map((e) => [e.feature_code, e.is_enabled]),
  );
  const hasEntitlement = (featureCode: string | undefined) => {
    if (!featureCode) return true;
    const enabled = entitlementMap.get(featureCode);
    return enabled === undefined ? true : enabled;
  };

  const matchedNavItem = WORKSPACE_NAV_GROUPS.flatMap((g) => g.items).find((item) => {
    const href = `/org/${orgSlug}/${item.path}`;
    return pathname === href || pathname.startsWith(`${href}/`);
  });
  const effectiveEntitlement = entitlement ?? matchedNavItem?.entitlement;
  const effectivePermission = permission ?? matchedNavItem?.permission;

  const hasPermissionAccess = matchesPermissionRule(effectivePermission, can);
  const hasEntitlementAccess = hasEntitlement(effectiveEntitlement);
  const hasPageAccess = hasPermissionAccess && hasEntitlementAccess;
  const canSwitchOrg = (orgsQuery.data?.length ?? 0) > 1 || Boolean(user?.can_create_organization);

  return (
    <div className="min-h-screen bg-paper lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
      {menuOpen && (
        <div
          className="fixed inset-0 z-30 animate-fade-in bg-ink/40 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 w-[264px] border-r border-line transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:w-auto lg:translate-x-0',
          menuOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <WorkspaceSidebar
          orgSlug={orgSlug}
          activeOrg={activeOrg}
          user={user}
          entityLabel={entityLabel}
          branchSuffix={branchSuffix}
          pathname={pathname}
          canSwitchOrg={canSwitchOrg}
          can={can}
          hasEntitlement={hasEntitlement}
          isLoggingOut={logoutMutation.isPending}
          onSwitchOrgClick={() => queryClient.clear()}
          onCloseMobile={() => setMenuOpen(false)}
          onLogout={() => logoutMutation.mutate()}
        />
      </aside>

      <div className="flex min-w-0 flex-col">
        <WorkspaceTopbar
          orgName={activeOrg.name}
          branches={activeOrg.branches}
          activeBranchCode={activeBranch?.code ?? ''}
          activeBranchName={activeBranch?.name ?? '—'}
          onOpenMenu={() => setMenuOpen(true)}
          onChangeBranch={changeBranch}
        />

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-7 sm:py-7">
          {user && !user.email_verified_at && (
            <EmailVerificationBanner
              email={user.email}
              isPending={resendMutation.isPending}
              onResend={() => resendMutation.mutate()}
            />
          )}

          <SubscriptionStatusBanner
            orgSlug={orgSlug}
            branchSuffix={branchSuffix}
            pathname={pathname}
            subscription={activeOrg.subscription}
            canManageBilling={can('org.billing.read')}
          />

          {hasPageAccess ? (
            <>
              <PageHeader title={title} description={resolvedDescription} actions={actions} />
              <div className="animate-fade-up">
                {children({
                  org: activeOrg,
                  user,
                  activeBranchId: activeBranch?.id,
                  activeBranchCode: activeBranch?.code,
                  can,
                  hasEntitlement,
                })}
              </div>
            </>
          ) : (
            <WorkspaceAccessDenied
              orgSlug={orgSlug}
              branchSuffix={branchSuffix}
              entityLabel={entityLabel}
              title={title}
              reason={!hasEntitlementAccess ? 'entitlement' : 'permission'}
              canManageBilling={can('org.billing.read')}
            />
          )}
        </main>
      </div>
    </div>
  );
}
