'use client';

import { Check, Copy, Download } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Badge } from '@/components/ui/panel';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type { SupplierEdiItem } from './intelligence.types';

export function EdiPayloadDrawer({
  message,
  onClose,
}: {
  message: SupplierEdiItem | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const formattedJson = message ? JSON.stringify(message.payload ?? {}, null, 2) : '';

  async function handleCopy() {
    if (!formattedJson) return;
    try {
      await navigator.clipboard.writeText(formattedJson);
      setCopied(true);
      toast.success('Payload JSON EDI disalin ke papan klip.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Gagal menyalin JSON.');
    }
  }

  function handleDownload() {
    if (!message || !formattedJson) return;
    const blob = new Blob([formattedJson], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const safeName = message.document_number.replace(/[^a-zA-Z0-9._-]/g, '_');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success(`File ${safeName}.json berhasil diunduh.`);
  }

  return (
    <Drawer
      open={Boolean(message)}
      onClose={onClose}
      size="lg"
      title={message ? `Dokumen EDI · ${message.document_number}` : 'Pratinjau Payload JSON EDI'}
      description="Struktur payload elektronik standar pertukaran data dengan pemasok."
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>
            Tutup
          </Button>
          <Button
            type="button"
            variant="secondary"
            iconLeft={
              copied ? <Check className="h-4 w-4 text-ok-600" /> : <Copy className="h-4 w-4" />
            }
            onClick={() => void handleCopy()}
          >
            {copied ? 'Tersalin' : 'Salin JSON'}
          </Button>
          <Button
            type="button"
            iconLeft={<Download className="h-4 w-4" />}
            onClick={handleDownload}
          >
            Unduh JSON
          </Button>
        </>
      }
    >
      {message && (
        <div className="space-y-4">
          <div className="grid gap-2.5 rounded-xl border border-line bg-paper/45 p-3.5 text-xs sm:grid-cols-2">
            <div>
              <p className="text-[11px] text-ink-mute">Pemasok</p>
              <p className="font-medium text-ink">{message.supplier_name ?? '—'}</p>
            </div>
            <div>
              <p className="text-[11px] text-ink-mute">Purchase Order Terkait</p>
              <p className="font-mono font-medium text-ink">{message.po_number ?? '—'}</p>
            </div>
            <div>
              <p className="text-[11px] text-ink-mute">Arah & Jenis</p>
              <div className="mt-0.5 flex flex-wrap gap-1.5">
                <Badge tone={message.direction === 'OUTBOUND' ? 'forest' : 'ok'}>
                  {formatEnumLabel(message.direction)}
                </Badge>
                <Badge tone="neutral">{formatEnumLabel(message.message_type)}</Badge>
              </div>
            </div>
            <div>
              <p className="text-[11px] text-ink-mute">Status & Waktu Catat</p>
              <p className="mt-0.5 text-ink">
                <span className="font-medium">{formatEnumLabel(message.status)}</span> ·{' '}
                {formatDateTime(message.created_at)}
              </p>
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-mute">
              Isi Payload JSON
            </p>
            <pre className="max-h-[55vh] overflow-auto rounded-xl border border-line bg-ink/[0.03] p-4 font-mono text-xs leading-relaxed text-ink">
              {formattedJson}
            </pre>
          </div>
        </div>
      )}
    </Drawer>
  );
}
