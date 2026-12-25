'use client';

import {
  ArrowRight,
  HelpCircle,
  Info,
  LayoutDashboard,
  LogIn,
  LogOut,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { cn } from '@/lib/cn';
import { PUBLIC_HEADER_NAV_ITEMS } from './public.constants';
import { PUBLIC_MOBILE_DRAWER_EXTRA_LINKS } from './public-mobile-nav.constants';
import type { PublicMobileMenuDrawerProps } from './public-mobile-nav.types';

/**
 * Drawer navigasi lengkap full axis-Y untuk layar seluler halaman publik Pawsnora.
 */
export function PublicMobileMenuDrawer({
  open,
  onClose,
  isLoggedIn,
  workspaceHref,
  workspaceLabel,
  isLoggingOut,
  onLogout,
}: PublicMobileMenuDrawerProps) {
  const pathname = usePathname();

  return (
    <Drawer
      open={open}
      size="sm"
      title="Menu Pawsnora"
      description="Akses direktori mitra, panduan perawatan anabul, hingga pendaftaran bisnis."
      onClose={onClose}
      footer={
        isLoggedIn ? (
          <div className="flex w-full items-center gap-2">
            <Link
              href={workspaceHref}
              onClick={onClose}
              className="touch-press inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-forest-700 px-4 text-sm font-medium text-white hover:bg-forest-800"
            >
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              <span>{workspaceLabel}</span>
            </Link>
            <Button
              type="button"
              variant="secondary"
              size="md"
              loading={isLoggingOut}
              iconLeft={<LogOut className="h-4 w-4" />}
              onClick={() => {
                onClose();
                onLogout();
              }}
            >
              Keluar
            </Button>
          </div>
        ) : (
          <div className="flex w-full items-center gap-2">
            <Link
              href="/auth/login"
              onClick={onClose}
              className="touch-press inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3.5 text-sm font-medium text-ink hover:bg-paper-deep"
            >
              <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Masuk</span>
            </Link>
            <Link
              href="/auth/register"
              onClick={onClose}
              className="touch-press inline-flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-sm font-medium text-white hover:bg-forest-800"
            >
              <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Mulai Gratis</span>
            </Link>
          </div>
        )
      }
    >
      <div className="space-y-5">
        <div>
          <p className="px-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-mute">
            Jelajahi Layanan
          </p>
          <div className="mt-2 space-y-1">
            {PUBLIC_HEADER_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  className={cn(
                    'touch-press flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                    active ? 'bg-forest-50 text-forest-800' : 'text-ink hover:bg-paper',
                  )}
                >
                  <span className="inline-flex items-center gap-2.5">
                    {Icon && (
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0',
                          item.urgent ? 'text-danger-600' : 'text-forest-700',
                        )}
                        aria-hidden="true"
                      />
                    )}
                    <span>{item.label}</span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        </div>

        <div className="border-t border-line pt-4">
          <p className="px-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-mute">
            Informasi &amp; Bantuan
          </p>
          <div className="mt-2 space-y-1">
            {PUBLIC_MOBILE_DRAWER_EXTRA_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  className="touch-press flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-paper"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="h-4 w-4 text-forest-700" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
                </Link>
              );
            })}
            <Link
              href="/help"
              onClick={onClose}
              className="touch-press flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-paper"
            >
              <span className="inline-flex items-center gap-2.5">
                <HelpCircle className="h-4 w-4 text-forest-700" aria-hidden="true" />
                <span>Pusat Bantuan</span>
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
            </Link>
            <Link
              href="/about"
              onClick={onClose}
              className="touch-press flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-paper"
            >
              <span className="inline-flex items-center gap-2.5">
                <Info className="h-4 w-4 text-forest-700" aria-hidden="true" />
                <span>Tentang Pawsnora</span>
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </Drawer>
  );
}
