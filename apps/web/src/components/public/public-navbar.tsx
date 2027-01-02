'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LayoutDashboard, LogOut, Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { GlobalNotificationsBell } from '@/components/notifications/global-notifications-bell';
import { Wordmark } from '@/components/ui/logo';
import { useOptionalSession } from '@/hooks/use-optional-session';
import { apiRequest, clearBrowserSessionHint } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { PUBLIC_HEADER_NAV_ITEMS } from './public.constants';
import { PublicMobileBottomNav } from './public-mobile-bottom-nav';
import { PublicMobileMenuDrawer } from './public-mobile-menu-drawer';

export function PublicNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const qc = useQueryClient();
  const [mobileOpen, setMobileOpen] = useState(false);

  const meQuery = useOptionalSession();

  const logoutMutation = useMutation({
    mutationFn: () => apiRequest('/auth/logout', { method: 'POST' }),
    onSettled: () => {
      clearBrowserSessionHint();
      qc.setQueryData(['me'], null);
      qc.clear();
      router.refresh();
    },
  });

  const user = meQuery.data;
  const isBusinessOrPlatform = Boolean(user && user.principal_type !== 'PORTAL_CUSTOMER');
  const workspaceHref =
    user?.principal_type === 'PORTAL_CUSTOMER'
      ? '/portal'
      : user?.principal_type === 'PLATFORM_ADMIN'
        ? '/platform'
        : '/select-org';
  const workspaceLabel =
    user?.principal_type === 'PORTAL_CUSTOMER'
      ? 'Portal Anabul'
      : user?.principal_type === 'PLATFORM_ADMIN'
        ? 'Konsol Pemilik SaaS'
        : 'Buka Ruang Kerja';
  const workspaceShortLabel = user?.principal_type === 'PLATFORM_ADMIN' ? 'Konsol' : 'Bisnis';
  const workspaceCompactLabel =
    user?.principal_type === 'PORTAL_CUSTOMER' ? 'Portal' : workspaceShortLabel;

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line/90 bg-paper/95 backdrop-blur-md transition-shadow print:hidden">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6 lg:h-16 xl:gap-2.5">
          <Link href="/" className="touch-press shrink-0">
            <Wordmark />
          </Link>

          <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Navigasi utama">
            {PUBLIC_HEADER_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'touch-press inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-2 text-[13px] font-medium transition-all duration-200 xl:px-2.5 xl:text-sm',
                    active
                      ? 'bg-forest-50 text-forest-800 shadow-2xs'
                      : 'text-ink-soft hover:bg-paper-deep hover:text-ink',
                  )}
                >
                  {Icon && (
                    <Icon
                      className={cn(
                        'hidden h-3.5 w-3.5 shrink-0 xl:inline',
                        item.urgent ? 'text-danger-600' : 'text-forest-700',
                      )}
                      aria-hidden="true"
                    />
                  )}
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 xl:gap-2">
            {user ? (
              <>
                <GlobalNotificationsBell isAuthenticated />
                <Link
                  href={workspaceHref}
                  className="touch-press inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-white transition-colors hover:bg-forest-800 sm:px-3.5 sm:text-sm lg:px-2.5 lg:text-[13px] xl:px-3.5 xl:text-sm"
                >
                  <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline lg:hidden xl:inline">{workspaceLabel}</span>
                  <span className="inline sm:hidden lg:inline xl:hidden">
                    {workspaceCompactLabel}
                  </span>
                </Link>
                <button
                  type="button"
                  disabled={logoutMutation.isPending}
                  onClick={() => logoutMutation.mutate()}
                  title="Keluar"
                  aria-label="Keluar dari akun"
                  className="touch-press hidden h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink sm:inline-flex"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/auth/login"
                  className="touch-press whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink sm:px-3 sm:py-2"
                >
                  Masuk
                </Link>
                <Link
                  href="/auth/register"
                  className="touch-press hidden h-9 items-center whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-sm font-medium text-white transition-colors hover:bg-forest-800 sm:inline-flex"
                >
                  Mulai Gratis
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu navigasi"
              aria-expanded={mobileOpen}
              className="touch-press inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-ink shadow-xs transition-colors hover:bg-paper-deep lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <PublicMobileMenuDrawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        isLoggedIn={Boolean(user)}
        workspaceHref={workspaceHref}
        workspaceLabel={workspaceLabel}
        isLoggingOut={logoutMutation.isPending}
        onLogout={() => logoutMutation.mutate()}
      />

      <PublicMobileBottomNav
        workspaceHref={workspaceHref}
        workspaceShortLabel={workspaceShortLabel}
        isBusinessOrPlatform={isBusinessOrPlatform}
      />
    </>
  );
}
