import { Suspense } from 'react';
import { GoogleCalendarCallbackView } from '@/components/shared/google-calendar-callback-view';
import { Skeleton } from '@/components/ui/feedback';

export default function GoogleCalendarCallbackPage() {
  return (
    <Suspense fallback={<Skeleton className="mx-auto mt-20 h-44 max-w-md" />}>
      <GoogleCalendarCallbackView />
    </Suspense>
  );
}
