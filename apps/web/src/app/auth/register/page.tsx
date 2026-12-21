'use client';

import { Suspense } from 'react';
import { RegisterFormContent } from '@/components/auth/register-form-content';

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterFormContent />
    </Suspense>
  );
}
