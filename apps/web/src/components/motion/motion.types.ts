import type { ReactNode } from 'react';

export type RevealVariant = 'up' | 'fade' | 'scale';

export interface RevealOnScrollProps {
  children: ReactNode;
  variant?: RevealVariant;
  delayMs?: number;
  className?: string;
}

export interface PageTransitionProps {
  children: ReactNode;
  className?: string;
}
