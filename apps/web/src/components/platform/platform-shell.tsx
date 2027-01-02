'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Globe, KeyRound, LogOut, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PageTransition } from '@/components/motion/page-transition';
import { GlobalNotificationsBell } from '@/components/notifications/global-notifications-bell';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/feedback';
import { Wordmark } from '@/components/ui/logo';
import { Badge } from '@/components/ui/panel';
import type { CurrentUser } from '@/components/workspace-shell.types';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';
import { PlatformAccessBlockedCard } from './platform-access-blocked-card';
import { PLATFORM_NAV_ITEMS } from './platform-console.constants';
import type { PlatformShellProps } from './platform-console.types';
import { PlatformMfaRequiredCard } from './platform-mfa-required-card';
import { PlatformMobileBottomNav } from './platform-mobile-bottom-nav';

let platformSidebarScrollTop = 0;

function readPlatformSidebarScroll(): number {
  if (platformSidebarScrollTop > 0) return platformSidebarScrollTop;
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.sessionStorage.getItem('pawsnora:platform-sidebar-scroll');
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function savePlatformSidebarScroll(scrollTop: number): void {
  platformSidebarScrollTop = scrollTop;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem('pawsnora:platform-sidebar-scroll', String(Math.round(scrollTop)));
  } catch {
    // Abaikan jika sessionStorage tidak tersedia
  }
}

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
  const [menuOpen, setMenuOpen] = useState(false);
  const [cmsOpen, setCmsOpen] = useState(() => pathname.startsWith('/platform/cms'));
  const navRef = useRef<HTMLElement | null>(null);
  const contentScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMenuOpen(false);
    if (pathname.startsWith('/platform/cms')) {
      setCmsOpen(true);
    }
    contentScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [pathname]);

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
  const user = meQuery.data;

  useEffect(() => {
    if (meQuery.isLoading || !isPlatformAdmin) return;
    const el = navRef.current;
    if (!el) return;
    const saved = readPlatformSidebarScroll();
    if (saved > 0) {
      el.scrollTop = saved;
    } else {
      const activeEl = el.querySelector<HTMLElement>('[aria-current="page"]');
      if (activeEl && typeof activeEl.scrollIntoView === 'function') {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [pathname, isPlatformAdmin, meQuery.isLoading]);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-paper-deep/95 backdrop-blur-sm">
      <div className="flex h-14 shrink-0 items-center justify-between px-5 lg:h-16">
        <Link href="/platform" className="touch-press shrink-0">
          <Wordmark />
        </Link>
        <button
          type="button"
          onClick={() => setMenuOpen(false)}
          aria-label="Tutup menu"
          className="touch-press inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-soft hover:bg-white/70 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="mx-3 rounded-xl border border-line/90 bg-white px-3.5 py-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-sm font-semibold text-ink">Konsol Pemilik SaaS</p>
          <Badge tone="forest">Admin</Badge>
        </div>
        <Link
          href="/"
          className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-forest-700 hover:text-forest-900"
        >
          <Globe className="h-3.5 w-3.5" aria-hidden="true" />
          Lihat Situs Publik
        </Link>
      </div>

      <nav
        ref={navRef}
        aria-label="Navigasi Konsol Pemilik SaaS"
        onScroll={(e) => savePlatformSidebarScroll(e.currentTarget.scrollTop)}
        className="mt-4 flex-1 space-y-1 overflow-y-auto px-3 pb-5"
      >
        <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-mute">
          Manajemen Platform
        </p>
        <ul className="space-y-0.5">
          {PLATFORM_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const hasChildren = 'children' in item && item.children.length > 0;
            const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);

            if (hasChildren) {
              return (
                <li key={item.href}>
                  <button
                    type="button"
                    onClick={() => setCmsOpen((v) => !v)}
                    aria-expanded={cmsOpen}
                    className={cn(
                      'touch-press group flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-all duration-150',
                      active
                        ? 'bg-forest-50/90 font-semibold text-forest-900'
                        : 'text-ink-soft hover:bg-white/75 hover:text-ink',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0',
                          active ? 'text-forest-700' : 'text-ink-mute group-hover:text-forest-700',
                        )}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <ChevronDown
                      className={cn(
                        'h-3.5 w-3.5 shrink-0 text-ink-mute transition-transform duration-200',
                        cmsOpen && 'rotate-180 text-forest-700',
                      )}
                      aria-hidden="true"
                    />
                  </button>
                  {cmsOpen && (
                    <ul className="mt-0.5 ml-4 space-y-0.5 border-l border-line-strong/70 pl-2.5">
                      {item.children.map((child) => {
                        const ChildIcon = child.icon;
                        const childActive =
                          pathname === child.href ||
                          (pathname === '/platform/cms' && child.href === '/platform/cms/articles') ||
                          (pathname === '/platform/cms/site' && child.href === '/platform/cms/profile');
                        return (
                          <li key={child.href}>
                            <Link
                              href={child.href}
                              scroll={false}
                              onClick={() => setMenuOpen(false)}
                              aria-current={childActive ? 'page' : undefined}
                              className={cn(
                                'touch-press flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] transition-all duration-150',
                                childActive
                                  ? 'bg-forest-700 font-medium text-white shadow-xs'
                                  : 'text-ink-soft hover:bg-white/80 hover:text-ink',
                              )}
                            >
                              <ChildIcon
                                className={cn(
                                  'h-3.5 w-3.5 shrink-0',
                                  childActive ? 'text-white' : 'text-ink-mute',
                                )}
                                aria-hidden="true"
                              />
                              <span className="truncate">{child.label}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            }

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  scroll={false}
                  onClick={() => setMenuOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'touch-press group flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-all duration-150',
                    active
                      ? 'bg-forest-700 font-medium text-white shadow-xs'
                      : 'text-ink-soft hover:bg-white/75 hover:text-ink',
                  )}
                >
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      active ? 'text-white' : 'text-ink-mute group-hover:text-forest-700',
                    )}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="shrink-0 border-t border-line/80 bg-white/70 p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-1.5">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest-700 text-xs font-semibold text-paper shadow-xs"
          >
            {user ? initials(user.full_name) : 'PA'}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-ink">
              {user?.full_name ?? 'Platform Admin'}
            </p>
            <p className="truncate text-xs text-ink-mute">{user?.email ?? ''}</p>
            <Link
              href="/me/security"
              className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-forest-700 hover:underline"
            >
              <KeyRound className="h-3 w-3" aria-hidden="true" />
              <span>Keamanan MFA</span>
            </Link>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => logoutMutation.mutate()}
            loading={logoutMutation.isPending}
            aria-label="Keluar"
            title="Keluar"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );

  if (meQuery.isLoading) {
    return (
      <div className="min-h-screen bg-paper p-6">
        <Skeleton className="mx-auto h-44 max-w-6xl w-full" />
      </div>
    );
  }

  if (!isPlatformAdmin) {
    return (
      <div className="min-h-screen bg-paper px-4 py-10">
        <div className="mx-auto max-w-2xl">
          <PlatformAccessBlockedCard />
        </div>
      </div>
    );
  }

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
        {sidebarContent}
      </aside>

      <div
        ref={contentScrollRef}
        className="flex min-w-0 flex-col lg:h-dvh lg:overflow-y-auto print:h-auto print:overflow-visible"
      >
        <header className="sticky top-0 z-20 flex h-14 items-center py-4 justify-between gap-2.5 border-b border-line/80 bg-paper/90 px-3.5 backdrop-blur-md sm:px-7 lg:h-16 print:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Buka menu"
              className="touch-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-white text-ink-soft shadow-xs hover:bg-paper-deep lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="truncate text-sm font-semibold text-ink lg:hidden">
              Konsol Pemilik SaaS
            </span>
            <span className="hidden truncate text-xs font-medium text-ink-mute lg:inline">
              Konsol Pemilik SaaS · {title}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
            <GlobalNotificationsBell isAuthenticated />
            <Badge tone="forest">Platform Admin</Badge>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 pt-5 pb-6 sm:px-6 sm:pt-7 lg:px-6 lg:pb-8 xl:px-8">
          {mfaBlocked ? (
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
      </div>

      <div className="print:hidden">
        <PlatformMobileBottomNav pathname={pathname} />
      </div>
    </div>
  );
}
