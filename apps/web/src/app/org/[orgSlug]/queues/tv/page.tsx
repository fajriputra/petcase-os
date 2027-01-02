import { Suspense } from 'react';
import { QueueTvPageClient } from '@/components/scheduling/queue-tv-page-client';

export default async function QueueTvPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[#0d2219] text-sm text-emerald-100">
          Memuat Layar TV Ruang Tunggu…
        </div>
      }
    >
      <QueueTvPageClient orgSlug={orgSlug} />
    </Suspense>
  );
}
