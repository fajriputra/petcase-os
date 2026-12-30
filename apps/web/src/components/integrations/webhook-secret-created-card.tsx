'use client';

import { Check, Code2, Copy } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { toast } from '@/stores/toast.store';
import type { WebhookSecretCreatedCardProps } from './integrations.types';

export function WebhookSecretCreatedCard({
  secret,
  backHref,
  onDone,
  hideAction = false,
}: WebhookSecretCreatedCardProps & { onDone?: () => void; hideAction?: boolean }) {
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  const hmacSnippet = `import crypto from 'node:crypto';

function verifyPetcareWebhook(rawBody, signatureHeader, secret) {
  const parts = Object.fromEntries(
    signatureHeader.split(',').map((kv) => kv.split('=')),
  );
  const expected = crypto
    .createHmac('sha256', secret)
    .update(\`\${parts.t}.\${rawBody}\`)
    .digest('hex');
  return crypto.timingSafeEqual(
    Buffer.from(parts.v1 || '', 'hex'),
    Buffer.from(expected, 'hex'),
  );
}`;

  async function copyText(text: string, kind: 'secret' | 'snippet') {
    try {
      await navigator.clipboard.writeText(text);
      if (kind === 'secret') {
        setCopiedSecret(true);
        toast.success('Signing secret berhasil disalin ke clipboard.');
        setTimeout(() => setCopiedSecret(false), 2500);
      } else {
        setCopiedSnippet(true);
        toast.success('Cuplikan verifikasi HMAC berhasil disalin.');
        setTimeout(() => setCopiedSnippet(false), 2500);
      }
    } catch {
      toast.error('Gagal menyalin otomatis. Silakan salin teks secara manual.');
    }
  }

  return (
    <div className="space-y-4">
      <Alert tone="ok">
        <p className="font-semibold">
          Signing secret hanya ditampilkan sekali — harap salin dan simpan di brankas server Anda:
        </p>
        <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-ok-600/20 bg-white/90 p-2.5">
          <code className="min-w-0 flex-1 break-all font-mono text-xs text-ink">{secret}</code>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            iconLeft={
              copiedSecret ? (
                <Check className="h-3.5 w-3.5 text-ok-600" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )
            }
            onClick={() => void copyText(secret, 'secret')}
          >
            {copiedSecret ? 'Tersalin' : 'Salin'}
          </Button>
        </div>
      </Alert>

      <div className="rounded-xl border border-line bg-paper/55 p-3.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
            <Code2 className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
            <span>Contoh Verifikasi Header X-PetCare-Signature (HMAC-SHA256)</span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            iconLeft={
              copiedSnippet ? (
                <Check className="h-3.5 w-3.5 text-ok-600" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )
            }
            onClick={() => void copyText(hmacSnippet, 'snippet')}
          >
            {copiedSnippet ? 'Tersalin' : 'Salin Kode'}
          </Button>
        </div>
        <pre className="overflow-x-auto rounded-lg bg-ink p-3 font-mono text-[11px] leading-relaxed text-paper">
          <code>{hmacSnippet}</code>
        </pre>
      </div>

      {!hideAction && (
        <div className="flex justify-end">
          {onDone ? (
            <Button type="button" onClick={onDone}>
              Selesai &amp; tutup
            </Button>
          ) : (
            <Link
              href={backHref}
              className="inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-paper hover:bg-forest-800"
            >
              Selesai &amp; kembali
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
