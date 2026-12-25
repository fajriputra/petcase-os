'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Wordmark } from '@/components/ui/logo';
import { cn } from '@/lib/cn';
import { AUTH_SHELL_CONFIGS, type AuthShellVariant } from './auth.constants';
import { AuthGuestGuard } from './auth-guest-guard';

/**
 * Bingkai halaman autentikasi: panel kiri adaptif sesuai konteks (login / bisnis / pemilik hewan)
 * dan area formulir rapi di kanan. Secara bawaan melindungi rute tamu agar user yang sudah masuk
 * langsung dialihkan ke ruang kerja atau Portal Anabul.
 */
export function AuthShell({
  children,
  wide = false,
  variant = 'login',
  guestOnly = true,
}: {
  children: ReactNode;
  wide?: boolean;
  variant?: AuthShellVariant;
  guestOnly?: boolean;
}) {
  const cfg = AUTH_SHELL_CONFIGS[variant];
  const isPetParent = variant === 'pet_parent';

  const content = (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside
        className={cn(
          'bg-ruled relative hidden flex-col justify-between overflow-hidden px-10 py-9 text-paper transition-colors duration-300 lg:flex xl:px-12',
          isPetParent ? 'bg-forest-800' : 'bg-forest-950',
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="rounded-lg focus-visible:outline-none">
            <Wordmark tone="light" />
          </Link>
          <span
            className={cn(
              'rounded-full border px-3 py-1 text-[11px] font-semibold',
              isPetParent
                ? 'border-clay-500/40 bg-clay-500/25 text-paper'
                : 'border-paper/20 bg-paper/10 text-forest-200',
            )}
          >
            {isPetParent
              ? 'Portal Anabul'
              : variant === 'business'
                ? 'Mitra Bisnis'
                : 'Akses Terpadu'}
          </span>
        </div>

        <div className="max-w-lg py-6">
          <p
            className={cn(
              'font-mono text-xs uppercase tracking-[0.12em]',
              isPetParent ? 'text-clay-50' : 'text-forest-200',
            )}
          >
            {cfg.eyebrow}
          </p>
          <h2 className="mt-3 font-display text-[32px] leading-[1.12] tracking-tight text-paper xl:text-[36px]">
            {cfg.headline}
          </h2>
          <p className="mt-3.5 text-sm leading-relaxed text-paper/75">{cfg.description}</p>

          <div className="mt-7 space-y-3">
            {cfg.cards.map((card) => (
              <div
                key={card.title}
                className={cn(
                  'rounded-xl border p-4',
                  isPetParent
                    ? 'border-paper/20 bg-forest-900/45'
                    : 'border-paper/15 bg-paper/[0.06]',
                )}
              >
                <span
                  className={cn(
                    'inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                    isPetParent ? 'bg-clay-500/30 text-paper' : 'bg-forest-700/80 text-forest-100',
                  )}
                >
                  {card.badge}
                </span>
                <p className="mt-2 text-sm font-semibold text-paper">{card.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-paper/70">{card.body}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs text-paper/50">{cfg.footer}</p>
      </aside>

      <main className="flex flex-col bg-paper px-5 py-6 sm:px-10 sm:py-8">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="rounded-lg lg:hidden">
            <Wordmark />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink-soft transition-colors hover:border-line-strong hover:text-ink lg:ml-auto"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kembali ke Beranda</span>
          </Link>
        </div>
        <div className="flex flex-1 items-center py-4">
          <div
            className={cn('mx-auto w-full animate-fade-up', wide ? 'max-w-xl' : 'max-w-[430px]')}
          >
            {children}
          </div>
        </div>
      </main>
    </div>
  );

  return guestOnly ? <AuthGuestGuard>{content}</AuthGuestGuard> : content;
}
