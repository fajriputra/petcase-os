'use client';

import { Suspense } from 'react';
import { VerifyEmailStatus } from '@/components/auth/verify-email-status';

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailStatus />
    </Suspense>
  );
}
