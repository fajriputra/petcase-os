'use client';

import { ArrowLeftRight, ChevronDown, KeyRound, LogOut, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { businessTypeLabel, initials } from '@/lib/format';
import { Wordmark } from '../ui/logo';
import { WORKSPACE_NAV_GROUPS } from '../workspace-shell.constants';
import type { WorkspaceNavItem, WorkspaceSidebarProps } from '../workspace-shell.types';
import { filterWorkspaceNavGroups, findLongestMatchingNavItem } from '../workspace-shell.utils';

const sidebarScrollByOrg = new Map<string, number>();
const expandedGroupsByOrg = new Map<string, Record<string, boolean>>();

function readStoredSidebarScroll(orgSlug: string): number {
  const mem = sidebarScrollByOrg.get(orgSlug);
  if (typeof mem === 'number') return mem;
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.sessionStorage.getItem(`pawsnora:sidebar-scroll:${orgSlug}`);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveStoredSidebarScroll(orgSlug: string, scrollTop: number): void {
  sidebarScrollByOrg.set(orgSlug, scrollTop);
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(`pawsnora:sidebar-scroll:${orgSlug}`, String(Math.round(scrollTop)));
  } catch {
    // Abaikan jika sessionStorage tidak tersedia
  }
}

function itemHasActivePath(item: WorkspaceNavItem, activeNavPath: string | undefined): boolean {
  if (!activeNavPath) return false;
  if (item.path === activeNavPath) return true;
  return Boolean(item.children?.some((child) => child.path === activeNavPath));
}

export function WorkspaceSidebar({
  orgSlug,
  activeOrg,
  user,
  entityLabel,
  branchSuffix,
  pathname,
  canSwitchOrg,
  can,
  hasEntitlement,
  isLoggingOut,
  onSwitchOrgClick,
  onCloseMobile,
  onLogout,
}: WorkspaceSidebarProps) {
  const visibleGroups = filterWorkspaceNavGroups(WORKSPACE_NAV_GROUPS, can, hasEntitlement);
  const activeNavPath = findLongestMatchingNavItem(pathname, orgSlug, visibleGroups)?.path;
  const navRef = useRef<HTMLElement | null>(null);

  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>(
    () => expandedGroupsByOrg.get(orgSlug) ?? {},
  );

  useEffect(() => {
    if (!activeNavPath) return;
    const toOpen: Record<string, boolean> = {};
    for (const group of visibleGroups) {
      for (const item of group.items) {
        if (item.children?.length && itemHasActivePath(item, activeNavPath)) {
          toOpen[item.path] = true;
        }
      }
    }
    if (Object.keys(toOpen).length > 0) {
      setExpandedMap((prev) => {
        const next = { ...prev, ...toOpen };
        expandedGroupsByOrg.set(orgSlug, next);
        return next;
      });
    }
  }, [activeNavPath, orgSlug]);

  // Pulihkan posisi scroll sidebar secara sinkron saat navigasi agar posisi menu tidak melompat ke atas
  useLayoutEffect(() => {
    const el = navRef.current;
    if (!el) return;
    const saved = readStoredSidebarScroll(orgSlug);
    if (saved > 0) {
      el.scrollTop = saved;
    } else if (activeNavPath) {
      const activeEl = el.querySelector<HTMLElement>('[aria-current="page"]');
      if (activeEl && typeof activeEl.scrollIntoView === 'function') {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [orgSlug, pathname]);

  const toggleExpand = (path: string, currentlyOpen: boolean) => {
    setExpandedMap((prev) => {
      const next = { ...prev, [path]: !currentlyOpen };
      expandedGroupsByOrg.set(orgSlug, next);
      return next;
    });
  };

  return (
    <div className="flex h-full flex-col bg-paper-deep/95 backdrop-blur-sm">
      <div className="flex h-14 shrink-0 items-center justify-between px-5 pt-[env(safe-area-inset-top)] lg:h-16">
        <Wordmark />
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup menu"
          className="touch-press inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-soft hover:bg-white/70 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="mx-3 rounded-xl border border-line/90 bg-white px-3.5 py-3 shadow-xs">
        <p className="truncate text-sm font-semibold text-ink">{activeOrg.name}</p>
        <p className="mt-0.5 truncate text-xs text-ink-mute">
          {businessTypeLabel(activeOrg.business_type)}
        </p>
        {canSwitchOrg && (
          <Link
            href="/select-org?chosen=1"
            onClick={onSwitchOrgClick}
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-forest-700 transition-colors hover:text-forest-900"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
            Ganti bisnis
          </Link>
        )}
      </div>

      <nav
        ref={navRef}
        aria-label="Navigasi utama"
        onScroll={(e) => saveStoredSidebarScroll(orgSlug, e.currentTarget.scrollTop)}
        className="mt-4 flex-1 space-y-4 overflow-y-auto px-3 pb-5"
      >
        {visibleGroups.map((group, gi) => {
          const groupLabel = group.dynamicLabel ? entityLabel : group.label;
          return (
            <div key={gi}>
              {groupLabel && (
                <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-mute">
                  {groupLabel}
                </p>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const hasChildren = Boolean(item.children && item.children.length > 0);
                  const containsActive = itemHasActivePath(item, activeNavPath);

                  if (hasChildren) {
                    const isOpen = expandedMap[item.path] ?? containsActive;
                    return (
                      <li key={item.path}>
                        <button
                          type="button"
                          onClick={() => toggleExpand(item.path, isOpen)}
                          aria-expanded={isOpen}
                          className={cn(
                            'touch-press group flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-all duration-150',
                            containsActive
                              ? 'bg-forest-50/90 font-semibold text-forest-900'
                              : 'text-ink-soft hover:bg-white/75 hover:text-ink',
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <Icon
                              className={cn(
                                'h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105',
                                containsActive
                                  ? 'text-forest-700'
                                  : 'text-ink-mute group-hover:text-forest-700',
                              )}
                              aria-hidden="true"
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          <ChevronDown
                            className={cn(
                              'h-3.5 w-3.5 shrink-0 text-ink-mute transition-transform duration-200',
                              isOpen && 'rotate-180 text-forest-700',
                            )}
                            aria-hidden="true"
                          />
                        </button>

                        {isOpen && (
                          <ul className="mt-0.5 ml-4 space-y-0.5 border-l border-line-strong/70 pl-2.5">
                            {item.children!.map((child, childIndex) => {
                              const childHref = `/org/${orgSlug}/${child.path}`;
                              const childActive =
                                activeNavPath === child.path ||
                                (activeNavPath === item.path && childIndex === 0);
                              const ChildIcon = child.icon;
                              return (
                                <li key={child.path}>
                                  <Link
                                    href={`${childHref}${branchSuffix}`}
                                    scroll={false}
                                    onClick={onCloseMobile}
                                    aria-current={childActive ? 'page' : undefined}
                                    className={cn(
                                      'touch-press group relative flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] transition-all duration-150',
                                      childActive
                                        ? 'bg-forest-700 font-medium text-white shadow-xs'
                                        : 'text-ink-soft hover:bg-white/80 hover:text-ink',
                                    )}
                                  >
                                    <ChildIcon
                                      className={cn(
                                        'h-3.5 w-3.5 shrink-0',
                                        childActive
                                          ? 'text-white'
                                          : 'text-ink-mute group-hover:text-forest-700',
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

                  const href = `/org/${orgSlug}/${item.path}`;
                  const active = activeNavPath === item.path;
                  return (
                    <li key={item.path}>
                      <Link
                        href={`${href}${branchSuffix}`}
                        scroll={false}
                        onClick={onCloseMobile}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'touch-press group relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-all duration-150',
                          active
                            ? 'bg-forest-700 font-medium text-white shadow-xs'
                            : 'text-ink-soft hover:bg-white/75 hover:text-ink',
                        )}
                      >
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105',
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
            </div>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-line/80 bg-white/70 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-3 rounded-lg px-2 py-1.5">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest-700 text-xs font-semibold text-paper shadow-xs"
          >
            {user ? initials(user.full_name) : '··'}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-ink">
              {user?.full_name ?? 'Memuat…'}
            </p>
            <p className="truncate text-xs text-ink-mute">{user?.email ?? ''}</p>
            <Link
              href="/me/security"
              className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-forest-700 hover:underline"
            >
              <KeyRound className="h-3 w-3" aria-hidden="true" />
              <span>Keamanan &amp; MFA</span>
            </Link>
          </div>
          <button
            type="button"
            onClick={onLogout}
            disabled={isLoggingOut}
            aria-label="Keluar"
            title="Keluar"
            className="touch-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-mute transition-colors hover:bg-paper-deep hover:text-ink disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
