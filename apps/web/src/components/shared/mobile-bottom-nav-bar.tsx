'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMobileBottomNavSpacer } from '@/hooks/use-mobile-bottom-nav-spacer';
import { MobileBottomNavTab } from './mobile-bottom-nav-tab';
import type { MobileBottomNavBarProps } from './mobile-bottom-nav.types';

/**
 * Bilah navigasi bawah ala aplikasi mobile native (`< lg`), dirender melalui Portal ke `document.body`
 * dengan dukungan safe-area iOS/Android, indikator tab aktif, dan umpan balik tekan taktil.
 */
export function MobileBottomNavBar({ items, ariaLabel }: MobileBottomNavBarProps) {
  const [mounted, setMounted] = useState(false);

  useMobileBottomNavSpacer(items.length > 0);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || items.length === 0) return null;

  return createPortal(
    <nav
      aria-label={ariaLabel}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line/90 bg-white/95 shadow-[0_-6px_24px_rgba(23,33,29,0.08)] backdrop-blur-md lg:hidden print:hidden"
    >
      <div
        className="mx-auto grid max-w-lg items-stretch px-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] pt-1.5 md:max-w-2xl"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((item) => (
          <MobileBottomNavTab key={item.id} item={item} />
        ))}
      </div>
    </nav>,
    document.body,
  );
}
