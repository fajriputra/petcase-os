import { Suspense } from 'react';
import { PlatformTenantsView } from '@/components/platform/platform-tenants-view';

export default function PlatformTenantsPage() {
  return (
    <Suspense>
      <PlatformTenantsView />
    </Suspense>
  );
}
