'use client';

import { StatusPageShell } from '@/components/shared/status-page-shell';

export default function AppErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <StatusPageShell
      variant="5xx"
      referenceId={error?.digest ?? null}
      onRetry={() => reset()}
    />
  );
}
