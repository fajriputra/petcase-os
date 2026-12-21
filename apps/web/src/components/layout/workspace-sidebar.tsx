'use client';

import { ArrowLeftRight, KeyRound, LogOut, X } from 'lucide-react';
import Link from 'next/link';
import { businessTypeLabel, initials } from '@/lib/format';
import { Wordmark } from '../ui/logo';
import { matchesPermissionRule } from '../ui/tab-bar.utils';
import { WORKSPACE_NAV_GROUPS } from '../workspace-shell.constants';
import type { CurrentUser, MyOrganizationSummary } from '../workspace-shell.types';
import { cn } from '@/lib/cn';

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
}: {
  orgSlug: string;
  activeOrg: MyOrganizationSummary;
  user: CurrentUser | undefined;
  entityLabel: string;
  branchSuffix: string;
  pathname: string;
  canSwitchOrg: boolean;
  can: (code: string) => boolean;
  hasEntitlement: (featureCode: string | undefined) => boolean;
  isLoggingOut: boolean;
  onSwitchOrgClick: () => void;
  onCloseMobile: () => void;
  onLogout: () => void;
}) {
  const visibleGroups = WORKSPACE_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) => matchesPermissionRule(item.permission, can) && hasEntitlement(item.entitlement),
    ),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="flex h-full flex-col bg-paper-deep/90">
      <div className="flex h-16 shrink-0 items-center justify-between px-5">
        <Wordmark />
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup menu"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-soft hover:bg-white/70 lg:hidden"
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

      <nav aria-label="Navigasi utama" className="mt-5 flex-1 space-y-5 overflow-y-auto px-3 pb-5">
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
                  const href = `/org/${orgSlug}/${item.path}`;
                  const active = pathname === href || pathname.startsWith(`${href}/`);
                  const Icon = item.icon;
                  return (
                    <li key={item.path}>
                      <Link
                        href={`${href}${branchSuffix}`}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'group relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-all',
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
            </div>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-line/80 bg-white/60 p-3">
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
              <span>Keamanan & MFA</span>
            </Link>
          </div>
          <button
            type="button"
            onClick={onLogout}
            disabled={isLoggingOut}
            aria-label="Keluar"
            title="Keluar"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-mute transition-colors hover:bg-paper-deep hover:text-ink disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
