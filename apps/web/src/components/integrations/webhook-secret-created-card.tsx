'use client';

import Link from 'next/link';
import { Alert } from '@/components/ui/feedback';
import type { WebhookSecretCreatedCardProps } from './integrations.types';

export function WebhookSecretCreatedCard({ secret, backHref }: WebhookSecretCreatedCardProps) {
  return (
    <div className="space-y-4">
      <Alert tone="ok">
        <p className="font-semibold">
          Kunci verifikasi hanya ditampilkan sekali — harap salin dan simpan sekarang:
        </p>
        <code className="mt-2 block break-all rounded bg-white/80 p-2 font-mono text-xs text-ink">
          {secret}
        </code>
      </Alert>
      <div className="flex justify-end">
        <Link
          href={backHref}
          className="inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-paper hover:bg-forest-800"
        >
          Selesai &amp; kembali
        </Link>
      </div>
    </div>
  );
}
