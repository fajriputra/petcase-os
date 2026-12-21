'use client';

import { Skeleton } from '@/components/ui/feedback';

export function SelectOrgLoadingState() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Skeleton className="h-36 w-full" />
      <Skeleton className="h-36 w-full" />
    </div>
  );
}
