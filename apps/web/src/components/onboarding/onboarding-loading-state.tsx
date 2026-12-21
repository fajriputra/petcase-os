'use client';

import { Skeleton } from '@/components/ui/feedback';
import { Wordmark } from '@/components/ui/logo';

export function OnboardingLoadingState() {
  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Wordmark />
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-4 px-6 py-12">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-44 w-full" />
      </main>
    </div>
  );
}
