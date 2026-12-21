import { Suspense } from 'react';
import { DiscoverDirectoryView } from '@/components/public/discover-directory-view';

export default function DiscoverPage() {
  return (
    <Suspense fallback={null}>
      <DiscoverDirectoryView />
    </Suspense>
  );
}
