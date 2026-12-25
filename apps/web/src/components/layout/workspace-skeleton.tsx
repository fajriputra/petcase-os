import { Skeleton } from '../ui/feedback';

export function WorkspaceSkeleton() {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[264px_1fr]">
      <div className="hidden border-r border-line bg-paper-deep/60 p-5 lg:block">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="mt-7 h-16 w-full" />
        <div className="mt-8 space-y-2.5">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
      </div>
      <div className="px-4 py-8 sm:px-8 sm:py-10">
        <Skeleton className="h-9 w-64 max-w-full" />
        <Skeleton className="mt-3 h-4 w-96 max-w-full" />
        <Skeleton className="mt-8 h-48 w-full" />
      </div>
    </div>
  );
}
