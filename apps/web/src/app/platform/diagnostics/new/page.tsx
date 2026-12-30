'use client';

import { Suspense } from 'react';
import { GrantCreateForm } from '@/components/platform/grant-create-form';

export default function NewPlatformGrantPage() {
  return (
    <Suspense>
      <GrantCreateForm />
    </Suspense>
  );
}
