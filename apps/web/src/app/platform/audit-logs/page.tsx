import { Suspense } from 'react';
import { PlatformAuditLogsView } from '@/components/platform/platform-audit-logs-view';

export default function PlatformAuditLogsPage() {
  return (
    <Suspense>
      <PlatformAuditLogsView />
    </Suspense>
  );
}
