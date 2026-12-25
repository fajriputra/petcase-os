'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { RouteProgressBar } from '@/components/motion/route-progress-bar';
import { WhatsappFloatingButton } from '@/components/shared/whatsapp-floating-button';
import { ToastViewport } from '@/components/ui/toast';
import { createAppQueryClient } from '@/lib/query-keys';

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => createAppQueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      <RouteProgressBar />
      {children}
      <WhatsappFloatingButton />
      <ToastViewport />
    </QueryClientProvider>
  );
}
