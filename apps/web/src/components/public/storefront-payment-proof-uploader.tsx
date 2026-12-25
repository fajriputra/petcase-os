'use client';

import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink, Upload } from 'lucide-react';
import { type ChangeEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { resolveApiMediaUrl } from '@/lib/media-url';
import { toast } from '@/stores/toast.store';
import type { StorefrontOrder, StorefrontPaymentProofUploaderProps } from './public.types';

export function StorefrontPaymentProofUploader({
  orderNumber,
  existingProofUrl,
  existingProofUploadedAt,
  existingProofNote,
  onUploaded,
}: StorefrontPaymentProofUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [note, setNote] = useState(existingProofNote ?? '');
  const [proofUrl, setProofUrl] = useState<string | null>(existingProofUrl ?? null);
  const [uploadedAt, setUploadedAt] = useState<string | null>(existingProofUploadedAt ?? null);

  const uploadMutation = useMutation({
    mutationFn: (payload: { filename: string; mime_type: string; data_url: string }) =>
      apiRequest<StorefrontOrder>(
        `/public/storefront/orders/${encodeURIComponent(orderNumber)}/payment-proof`,
        {
          method: 'POST',
          body: {
            ...payload,
            note: note.trim() || undefined,
          },
        },
      ),
    onSuccess: (res) => {
      const nextInstr = res.data.payment_instruction;
      setProofUrl(nextInstr?.payment_proof_url ?? null);
      setUploadedAt(nextInstr?.payment_proof_uploaded_at ?? new Date().toISOString());
      toast.success('Bukti pembayaran QRIS Statis berhasil dikirim! Menunggu verifikasi kasir.');
      onUploaded?.(res.data);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengunggah bukti pembayaran.')),
  });

  function handleFileSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Format bukti bayar harus JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Ukuran file maksimal 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      uploadMutation.mutate({
        filename: file.name,
        mime_type: file.type,
        data_url: dataUrl,
      });
    };
    reader.readAsDataURL(file);
  }

  const resolvedProof = proofUrl ? resolveApiMediaUrl(proofUrl) : null;

  return (
    <div className="space-y-3 rounded-xl border border-line bg-white p-3.5 text-left">
      <p className="text-xs font-semibold text-ink">Unggah Bukti Pembayaran QRIS Statis</p>
      <p className="text-[11px] leading-relaxed text-ink-soft">
        Setelah melakukan transfer/scan QRIS Statis, unggah tangkapan layar bukti bayar agar kasir
        cabang dapat segera mengonfirmasi pesanan Anda.
      </p>

      {resolvedProof && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-forest-200 bg-forest-50/50 p-2.5">
          <img
            src={resolvedProof}
            alt={`Bukti bayar ${orderNumber}`}
            className="h-14 w-14 rounded-md border border-line bg-white object-cover"
          />
          <div className="min-w-0 flex-1 text-xs">
            <p className="inline-flex items-center gap-1 font-semibold text-forest-800">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bukti pembayaran telah diterima</span>
            </p>
            {uploadedAt && (
              <p className="text-[11px] text-ink-mute">Diunggah {formatDateTime(uploadedAt)}</p>
            )}
            <a
              href={resolvedProof}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-forest-700 hover:underline"
            >
              <span>Lihat gambar penuh</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          placeholder="Nama pengirim / catatan transfer (opsional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={handleFileSelected}
        />
        <Button
          type="button"
          size="sm"
          variant={resolvedProof ? 'secondary' : 'primary'}
          loading={uploadMutation.isPending}
          iconLeft={<Upload className="h-3.5 w-3.5" />}
          onClick={() => fileInputRef.current?.click()}
        >
          {resolvedProof ? 'Ganti Bukti Bayar' : 'Pilih & Kirim Bukti'}
        </Button>
      </div>
    </div>
  );
}
