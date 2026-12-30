import { Suspense } from 'react';
import { PetParentPortalView } from '@/components/public/pet-parent-portal-view';

export default function PetParentPortalPage() {
  return (
    <Suspense fallback={null}>
      <PetParentPortalView />
    </Suspense>
  );
}
