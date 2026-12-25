'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

/**
 * Indikator progres tipis di bagian atas layar setiap kali berpindah rute (seperti aplikasi native).
 */
export function RouteProgressBar() {
  const pathname = usePathname();
  const prevPathRef = useRef<string>(pathname);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (prevPathRef.current === pathname) return;
    prevPathRef.current = pathname;
    setActive(true);
    const timer = window.setTimeout(() => setActive(false), 380);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[130] h-[2.5px] overflow-hidden bg-forest-100/60 print:hidden"
    >
      <div className="h-full w-full origin-left animate-progress-bar bg-gradient-to-r from-forest-500 via-forest-700 to-clay-500" />
    </div>
  );
}
