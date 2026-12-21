'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { VerifyEmailError } from '@/components/auth/verify-email-error';
import { VerifyEmailLoading } from '@/components/auth/verify-email-loading';
import { VerifyEmailMissingToken } from '@/components/auth/verify-email-missing-token';
import { VerifyEmailSuccess } from '@/components/auth/verify-email-success';
import { apiRequest } from '@/lib/api-client';

export function VerifyEmailStatus() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const token = searchParams.get('token')?.trim() ?? '';
  const startedRef = useRef(false);

  const verifyMutation = useMutation({
    mutationFn: (rawToken: string) =>
      apiRequest<{ verified: boolean }>('/auth/verify-email', {
        method: 'POST',
        body: { token: rawToken },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });

  useEffect(() => {
    if (!token || startedRef.current) return;
    startedRef.current = true;
    verifyMutation.mutate(token);
  }, [token, verifyMutation]);

  if (!token) return <VerifyEmailMissingToken />;
  if (verifyMutation.isPending || verifyMutation.isIdle) return <VerifyEmailLoading />;
  if (verifyMutation.isError) return <VerifyEmailError error={verifyMutation.error} />;
  return <VerifyEmailSuccess />;
}
