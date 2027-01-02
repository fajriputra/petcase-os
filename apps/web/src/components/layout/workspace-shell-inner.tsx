'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PageTransition } from '@/components/motion/page-transition';
import { useBranchRealtime } from '@/hooks/use-branch-realtime';
import {
  ApiClientError,
  apiRequest,
  describeApiError,
  setActiveWorkspaceContext,
} from '@/lib/api-client';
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
import {
  createEntitlementChecker,
  evaluateWorkspaceNavAccess,
  filterWorkspaceNavGroups,
  findLongestMatchingNavItem,
} from '../workspace-shell.utils';
import { EmailVerificationBanner } from './email-verification-banner';
import { SubscriptionStatusBanner } from './subscription-status-banner';
import { WorkspaceAccessDenied } from './workspace-access-denied';
import { WorkspaceMobileBottomNav } from './workspace-mobile-bottom-nav';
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
  wide = false,
  children,
}: WorkspaceShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);
  const contentScrollRef = useRef<HTMLDivElement | null>(null);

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
    contentScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const activeOrg = orgsQuery.data?.find((o) => o.slug === orgSlug);
  const queryBranchCode = searchParams.get('branch');
  const activeBranch = activeOrg
    ? (activeOrg.branches.find((b) => b.code === queryBranchCode) ?? activeOrg.branches[0])
    : undefined;

  setActiveWorkspaceContext(activeOrg?.organization_id ?? null, activeBranch?.id);
  useEffect(() => () => setActiveWorkspaceContext(null, null), []);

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

  const hasEntitlement = createEntitlementChecker(activeOrg.entitlements);
  const visibleGroups = filterWorkspaceNavGroups(WORKSPACE_NAV_GROUPS, can, hasEntitlement);

  const matchedNavItem = findLongestMatchingNavItem(pathname, orgSlug, WORKSPACE_NAV_GROUPS);
  const activeNavPath = findLongestMatchingNavItem(pathname, orgSlug, visibleGroups)?.path;
  const navAccess =
    permission === undefined && entitlement === undefined && matchedNavItem
      ? evaluateWorkspaceNavAccess(matchedNavItem, can, hasEntitlement)
      : (() => {
          const effectiveEntitlement = entitlement ?? matchedNavItem?.entitlement;
          const effectivePermission = permission ?? matchedNavItem?.permission;
          if (effectiveEntitlement && !hasEntitlement(effectiveEntitlement)) {
            return { allowed: false, deniedReason: 'entitlement' as const };
          }
          if (!matchesPermissionRule(effectivePermission, can)) {
            return { allowed: false, deniedReason: 'permission' as const };
          }
          return { allowed: true, deniedReason: null };
        })();

  const hasPageAccess = navAccess.allowed;
  const deniedReason = navAccess.deniedReason ?? 'permission';
  const canSwitchOrg = (orgsQuery.data?.length ?? 0) > 1 || Boolean(user?.can_create_organization);

  return (
    <div className="min-h-screen bg-paper lg:grid lg:h-dvh lg:grid-cols-[232px_minmax(0,1fr)] xl:grid-cols-[272px_minmax(0,1fr)] lg:overflow-hidden print:block print:h-auto print:overflow-visible print:bg-white">
      {menuOpen && (
        <div
          className="fixed inset-0 z-[55] animate-fade-in bg-ink/45 backdrop-blur-[2px] lg:hidden print:hidden"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-[60] h-full w-[280px] max-w-[86vw] border-r border-line shadow-2xl transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:static lg:z-auto lg:h-dvh lg:w-auto lg:max-w-none lg:translate-x-0 lg:shadow-none print:hidden',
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

      <div
        ref={contentScrollRef}
        className="flex min-w-0 flex-col lg:h-dvh lg:overflow-y-auto print:h-auto print:overflow-visible"
      >
        <WorkspaceTopbar
          orgName={activeOrg.name}
          branches={activeOrg.branches}
          activeBranchCode={activeBranch?.code ?? ''}
          activeBranchName={activeBranch?.name ?? '—'}
          onOpenMenu={() => setMenuOpen(true)}
          onChangeBranch={changeBranch}
        />

        <main
          className={cn(
            'mx-auto w-full flex-1 px-4 py-4 sm:px-6 sm:py-7 lg:px-6 xl:px-8 print:max-w-none print:p-0',
            wide ? 'max-w-[1440px]' : 'max-w-6xl',
          )}
        >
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
            <PageTransition>
              <PageHeader title={title} description={resolvedDescription} actions={actions} />
              <div key={activeBranch?.id ?? 'org'}>
                {children({
                  org: activeOrg,
                  user,
                  activeBranchId: activeBranch?.id,
                  activeBranchCode: activeBranch?.code,
                  can,
                  hasEntitlement,
                })}
              </div>
            </PageTransition>
          ) : (
            <WorkspaceAccessDenied
              orgSlug={orgSlug}
              branchSuffix={branchSuffix}
              entityLabel={entityLabel}
              title={title}
              reason={deniedReason}
              canManageBilling={can('org.billing.read')}
            />
          )}
        </main>
      </div>

      <div className="print:hidden">
        <WorkspaceMobileBottomNav
          orgSlug={orgSlug}
          branchSuffix={branchSuffix}
          activeNavPath={activeNavPath}
          visibleGroups={visibleGroups}
          menuOpen={menuOpen}
          onOpenMenu={() => setMenuOpen(true)}
        />
      </div>
    </div>
  );
}
