'use client';

import { useEffect } from 'react';

let activeBottomNavCount = 0;

/**
 * Mengaktifkan padding bawah otomatis pada `<body>` di layar mobile (`< lg`)
 * selama Bottom Navbar terpasang agar konten halaman & footer tidak tertutup bar navigasi.
 */
export function useMobileBottomNavSpacer(enabled = true) {
  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    activeBottomNavCount += 1;
    document.body.dataset.mobileBottomNav = 'true';
    return () => {
      activeBottomNavCount = Math.max(0, activeBottomNavCount - 1);
      if (activeBottomNavCount === 0) {
        delete document.body.dataset.mobileBottomNav;
      }
    };
  }, [enabled]);
}
