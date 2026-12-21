'use client';

import { Suspense } from 'react';
import { SelectOrgContent } from '@/components/auth/select-org-content';

export default function SelectOrgPage() {
  return (
    <Suspense fallback={null}>
      <SelectOrgContent />
    </Suspense>
  );
}
