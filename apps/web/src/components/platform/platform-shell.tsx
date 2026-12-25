'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Globe, KeyRound, LogOut } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { PageTransition } from '@/components/motion/page-transition';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/feedback';
import { Wordmark } from '@/components/ui/logo';
import { Badge } from '@/components/ui/panel';
import type { CurrentUser } from '@/components/workspace-shell.types';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { PlatformAccessBlockedCard } from './platform-access-blocked-card';
import { PLATFORM_NAV_ITEMS } from './platform-console.constants';
import type { PlatformShellProps } from './platform-console.types';
import { PlatformMfaRequiredCard } from './platform-mfa-required-card';
import { PlatformMobileBottomNav } from './platform-mobile-bottom-nav';

export function PlatformShell({
  title,
  description,
  actions,
  mfaBlocked,
  children,
}: PlatformShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();

  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: async () => (await apiRequest<CurrentUser>('/me')).data,
    retry: false,
  });

  const logoutMutation = useMutation({
    mutationFn: () => apiRequest('/auth/logout', { method: 'POST' }),
    onSettled: () => {
      queryClient.clear();
      router.replace('/auth/login');
    },
  });

  const isPlatformAdmin = meQuery.data?.principal_type === 'PLATFORM_ADMIN';

  return (
    <div className="min-h-screen bg-paper">
      <header className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur-md print:hidden">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2.5 px-3.5 sm:px-6 lg:h-16">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link href="/platform" className="touch-press shrink-0">
              <Wordmark />
            </Link>
            <Badge tone="forest" className="hidden sm:inline-flex">
              Konsol Pemilik SaaS
            </Badge>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Link
              href="/"
              title="Lihat Situs Publik"
              aria-label="Lihat Situs Publik"
              className="touch-press inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-white px-2 text-xs font-medium text-ink-soft hover:bg-paper-deep hover:text-ink sm:px-2.5"
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Lihat Situs Publik</span>
            </Link>
            <Link
              href="/me/security"
              title="Keamanan MFA"
              aria-label="Keamanan MFA"
              className="touch-press inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-white px-2 text-xs font-medium text-ink-soft hover:bg-paper-deep hover:text-ink sm:px-2.5"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Keamanan MFA</span>
            </Link>
            <Button
              size="sm"
              variant="ghost"
              iconLeft={<LogOut className="h-3.5 w-3.5" />}
              onClick={() => logoutMutation.mutate()}
              loading={logoutMutation.isPending}
              aria-label="Keluar"
            >
              <span className="hidden sm:inline">Keluar</span>
            </Button>
          </div>
        </div>

        {/* Sub-navigasi desktop (`lg+`); di mobile digantikan oleh Bottom Navigation Bar */}
        {isPlatformAdmin && (
          <nav
            aria-label="Navigasi Konsol Pemilik SaaS"
            className="hidden border-t border-line/70 bg-paper/55 lg:block"
          >
            <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-1.5 sm:px-6">
              {PLATFORM_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'touch-press inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-150',
                      active
                        ? 'bg-forest-700 text-white shadow-xs'
                        : 'text-ink-soft hover:bg-white hover:text-ink',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        )}
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-3.5 py-5 sm:px-6 sm:py-6">
        {meQuery.isLoading ? (
          <Skeleton className="h-44 w-full" />
        ) : !isPlatformAdmin ? (
          <PlatformAccessBlockedCard />
        ) : mfaBlocked ? (
          <PlatformMfaRequiredCard />
        ) : (
          <PageTransition className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">
                  {title}
                </h1>
                {description && <p className="mt-1 text-sm text-ink-soft">{description}</p>}
              </div>
              {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
            </div>
            {children}
          </PageTransition>
        )}
      </main>

      {isPlatformAdmin && <PlatformMobileBottomNav pathname={pathname} />}
    </div>
  );
}
