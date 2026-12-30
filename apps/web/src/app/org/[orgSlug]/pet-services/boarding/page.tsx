'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function PetServicesBoardingLegacyRedirectPage() {
  const params = useParams<{ orgSlug: string }>();
  const router = useRouter();

  useEffect(() => {
    if (params.orgSlug) {
      router.replace(`/org/${params.orgSlug}/pet-services/boarding-rooms`);
    }
  }, [params.orgSlug, router]);

  return (
    <div className="flex min-h-[40vh] items-center justify-center p-8 text-sm text-ink-mute">
      Mengalihkan ke Kamar &amp; Zona Penitipan…
    </div>
  );
}
