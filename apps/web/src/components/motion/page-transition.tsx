'use client';

import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';
import type { PageTransitionProps } from './motion.types';

/**
 * Transisi masuk halus saat berpindah halaman atau tab utama.
 */
export function PageTransition({ children, className }: PageTransitionProps) {
  const pathname = usePathname();
  return (
    <div key={pathname} className={cn('animate-page-enter', className)}>
      {children}
    </div>
  );
}
