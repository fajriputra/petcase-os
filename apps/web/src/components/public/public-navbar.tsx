'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LayoutDashboard, LogOut, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Wordmark } from '@/components/ui/logo';
import { useOptionalSession } from '@/hooks/use-optional-session';
import { apiRequest, clearBrowserSessionHint } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { PUBLIC_HEADER_NAV_ITEMS, PUBLIC_NAV_ITEMS } from './public.constants';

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

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="shrink-0">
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
                  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-forest-50 text-forest-800'
                    : 'text-ink-soft hover:bg-paper-deep hover:text-ink',
                )}
              >
                {Icon && (
                  <Icon className="h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
                )}
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          {user ? (
            <>
              <Link
                href={workspaceHref}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-sm font-medium text-white transition-colors hover:bg-forest-800"
              >
                <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{workspaceLabel}</span>
              </Link>
              <button
                type="button"
                disabled={logoutMutation.isPending}
                onClick={() => logoutMutation.mutate()}
                title="Keluar"
                aria-label="Keluar dari akun"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <Link
                href="/auth/login"
                className="whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink"
              >
                Masuk
              </Link>
              <Link
                href="/auth/register"
                className="hidden h-9 items-center whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-sm font-medium text-white transition-colors hover:bg-forest-800 sm:inline-flex"
              >
                Mulai Gratis
              </Link>
            </>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={mobileOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-ink lg:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Bar navigasi cepat untuk layar kecil/menengah */}
      <nav
        className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-t border-line/70 px-4 py-2 lg:hidden"
        aria-label="Navigasi cepat seluler"
      >
        {PUBLIC_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                active
                  ? item.urgent
                    ? 'border-danger-500/40 bg-danger-50 text-danger-600'
                    : 'border-forest-700/30 bg-forest-50 text-forest-800'
                  : item.urgent
                    ? 'border-danger-500/25 bg-white text-danger-600'
                    : 'border-line bg-white text-ink-soft',
              )}
            >
              {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Menu dropdown mobile */}
      {mobileOpen && (
        <div className="border-t border-line bg-white px-4 py-4 shadow-sm lg:hidden">
          <div className="grid gap-1">
            {PUBLIC_HEADER_NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-paper"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/app"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-paper"
            >
              Portal Pemilik Hewan
            </Link>
            <Link
              href="/help"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-paper"
            >
              Pusat Bantuan
            </Link>
          </div>
          <div className="mt-3 flex gap-2 border-t border-line pt-3">
            {user ? (
              <Link
                href={workspaceHref}
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-10 flex-1 items-center justify-center rounded-lg bg-forest-700 px-4 text-sm font-medium text-white"
              >
                {workspaceLabel}
              </Link>
            ) : (
              <Link
                href="/auth/register"
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-10 flex-1 items-center justify-center rounded-lg bg-forest-700 px-4 text-sm font-medium text-white"
              >
                Mulai Gratis 14 Hari
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
