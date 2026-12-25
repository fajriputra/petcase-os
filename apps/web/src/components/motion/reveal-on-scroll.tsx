'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { REVEAL_HIDDEN_CLASSES, REVEAL_VISIBLE_CLASSES } from './motion.constants';
import type { RevealOnScrollProps } from './motion.types';

/**
 * Wrapper animasi masuk berbasis IntersectionObserver yang ringan (CSS GPU transform),
 * ramah aksesibilitas (`prefers-reduced-motion`), dan halus di desktop maupun mobile.
 */
export function RevealOnScroll({
  children,
  variant = 'up',
  delayMs = 0,
  className,
}: RevealOnScrollProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (
      typeof window === 'undefined' ||
      typeof IntersectionObserver === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '0px 0px -48px 0px', threshold: 0.06 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={cn(
        'transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[opacity,transform]',
        visible ? REVEAL_VISIBLE_CLASSES : REVEAL_HIDDEN_CLASSES[variant],
        className,
      )}
    >
      {children}
    </div>
  );
}
