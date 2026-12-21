import { Suspense } from 'react';
import { GoogleOAuthCallbackView } from '@/components/auth/google-oauth-callback-view';
import { AuthShell } from '@/components/auth/auth-shell';
import { Skeleton } from '@/components/ui/feedback';

export default function GoogleOAuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <AuthShell guestOnly={false} variant="login">
          <Skeleton className="h-56 w-full rounded-2xl" />
        </AuthShell>
      }
    >
      <GoogleOAuthCallbackView />
    </Suspense>
  );
}
