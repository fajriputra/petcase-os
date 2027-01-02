'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { usePublicSiteConfig } from '@/hooks/use-public-site-config';
import { cn } from '@/lib/cn';
import { getWebEnv } from '@/lib/env';
import type { WhatsappFloatingButtonProps } from './whatsapp-floating-button.types';
import {
  buildAdminWhatsappHref,
  resolveAdminWhatsappDigits,
  shouldHideFloatingWhatsapp,
} from './whatsapp-floating-button.utils';

export function WhatsappFloatingButton({ className }: WhatsappFloatingButtonProps) {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isHidden = shouldHideFloatingWhatsapp(pathname);
  const envWa = getWebEnv().NEXT_PUBLIC_ADMIN_WHATSAPP_NUMBER;
  const hasEnvWa = Boolean(resolveAdminWhatsappDigits(envWa, null));
  const siteConfig = usePublicSiteConfig(mounted && !isHidden && !hasEnvWa);

  if (isHidden) {
    return null;
  }

  const siteWa = mounted ? siteConfig.data?.site_profile?.support_whatsapp : undefined;
  const phoneDigits = resolveAdminWhatsappDigits(envWa, siteWa);

  if (!phoneDigits) {
    return null;
  }

  const href = buildAdminWhatsappHref(phoneDigits, pathname);

  return (
    <div
      className={cn(
        'fixed bottom-[5.25rem] right-4 z-40 flex items-center gap-2.5 lg:bottom-6 lg:right-6 print:hidden',
        className,
      )}
    >
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat Admin Pawsnora via WhatsApp"
        title="Chat Admin Pawsnora via WhatsApp"
        className="group relative inline-flex items-center gap-2.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#25D366] focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
      >
        <span className="pointer-events-none hidden select-none items-center gap-1.5 rounded-full border border-line bg-white/95 px-3.5 py-2 text-xs font-semibold text-ink shadow-md backdrop-blur-sm transition-all duration-200 group-hover:-translate-x-0.5 group-hover:border-[#25D366]/50 group-hover:text-forest-800 lg:inline-flex">
          <span className="h-2 w-2 rounded-full bg-[#25D366]" aria-hidden="true" />
          <span>Chat Admin Pawsnora</span>
        </span>

        <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg shadow-[#25D366]/35 transition-transform duration-200 group-hover:scale-105 group-active:scale-95">
          <span
            className="pawsnora-wa-pulse-ring pointer-events-none absolute inset-0 rounded-full bg-[#25D366]/45"
            aria-hidden="true"
          />
          <span
            className="pawsnora-wa-pulse-ring-delayed pointer-events-none absolute inset-0 rounded-full bg-[#25D366]/30"
            aria-hidden="true"
          />
          <svg
            viewBox="0 0 32 32"
            fill="currentColor"
            aria-hidden="true"
            className="relative h-7 w-7"
          >
            <path d="M16.01 3.2c-7.07 0-12.81 5.74-12.81 12.8 0 2.26.59 4.46 1.71 6.4L3.1 29l6.78-1.78a12.76 12.76 0 0 0 6.13 1.56h.01c7.06 0 12.8-5.74 12.8-12.8 0-3.42-1.33-6.64-3.75-9.05A12.72 12.72 0 0 0 16.01 3.2Zm0 23.42h-.01a10.6 10.6 0 0 1-5.41-1.48l-.39-.23-4.02 1.06 1.07-3.92-.25-.4a10.6 10.6 0 0 1-1.63-5.65c0-5.86 4.77-10.63 10.64-10.63 2.84 0 5.51 1.11 7.52 3.12a10.56 10.56 0 0 1 3.11 7.52c0 5.86-4.77 10.61-10.63 10.61Zm5.83-7.96c-.32-.16-1.89-.93-2.18-1.04-.29-.11-.5-.16-.72.16-.21.32-.82 1.04-1.01 1.25-.19.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.59-.95-.85-1.59-1.89-1.78-2.21-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.72-1.73-.98-2.37-.26-.62-.52-.54-.72-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.12 1.09-1.12 2.66s1.15 3.09 1.31 3.3c.16.21 2.26 3.45 5.47 4.84.76.33 1.36.53 1.82.68.77.24 1.46.21 2.01.13.61-.09 1.89-.77 2.15-1.52.27-.75.27-1.39.19-1.52-.08-.13-.29-.21-.61-.37Z" />
          </svg>
        </span>
      </a>
    </div>
  );
}
