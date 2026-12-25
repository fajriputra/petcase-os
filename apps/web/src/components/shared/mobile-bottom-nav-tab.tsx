'use client';

import Link from 'next/link';
import { cn } from '@/lib/cn';
import type { MobileBottomNavTabProps } from './mobile-bottom-nav.types';

/**
 * Item tab tunggal pada Mobile Bottom Navigation Bar dengan indikator pil aktif dan animasi pop halus.
 */
export function MobileBottomNavTab({ item }: MobileBottomNavTabProps) {
  const Icon = item.icon;
  const active = Boolean(item.active);
  const urgent = Boolean(item.urgent);

  const innerContent = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'absolute top-0 h-[3px] w-7 rounded-full transition-all duration-200',
          active
            ? urgent
              ? 'scale-x-100 bg-danger-600 opacity-100'
              : 'scale-x-100 bg-forest-700 opacity-100'
            : 'scale-x-0 bg-transparent opacity-0',
        )}
      />

      <span
        className={cn(
          'relative mt-1 flex h-8 w-12 items-center justify-center rounded-full transition-colors duration-200',
          active
            ? urgent
              ? 'animate-nav-pop bg-danger-50 text-danger-600'
              : 'animate-nav-pop bg-forest-50 text-forest-800'
            : urgent
              ? 'text-danger-600/85 group-hover:bg-danger-50/60'
              : 'text-ink-mute group-hover:bg-paper group-hover:text-ink',
        )}
      >
        <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.25 : 1.9} aria-hidden="true" />
        {urgent && !active && (
          <span aria-hidden="true" className="absolute right-2.5 top-1.5 flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-danger-500 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-danger-600" />
          </span>
        )}
        {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
          <span className="absolute right-1.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-clay-500 px-1 text-[9px] font-bold text-white">
            {item.badgeCount > 99 ? '99+' : item.badgeCount}
          </span>
        )}
      </span>

      <span
        className={cn(
          'mt-0.5 max-w-full truncate px-0.5 text-[10.5px] leading-tight transition-colors duration-200',
          active
            ? urgent
              ? 'font-semibold text-danger-600'
              : 'font-semibold text-forest-800'
            : urgent
              ? 'font-medium text-danger-600/85'
              : 'font-medium text-ink-soft',
        )}
      >
        {item.label}
      </span>
    </>
  );

  const sharedClass =
    'group touch-press relative flex min-w-0 flex-col items-center justify-center rounded-xl py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600';

  if (item.href) {
    return (
      <Link href={item.href} aria-current={active ? 'page' : undefined} className={sharedClass}>
        {innerContent}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={item.onClick}
      aria-pressed={active || undefined}
      className={sharedClass}
    >
      {innerContent}
    </button>
  );
}
