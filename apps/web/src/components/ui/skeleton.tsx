import { cn } from '@/lib/cn';

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('skeleton-shimmer rounded-lg bg-paper-deep', className)}
    />
  );
}
