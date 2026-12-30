'use client';

import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, Clock, ExternalLink, Upload } from 'lucide-react';
import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { resolveApiMediaUrl } from '@/lib/media-url';
import { toast } from '@/stores/toast.store';
import type { StorefrontOrder, StorefrontPaymentProofUploaderProps } from './public.types';

export function StorefrontPaymentProofUploader({
  orderNumber,
  customerPhone,
  existingProofUrl,
  existingProofUploadedAt,
  existingProofNote,
  onUploaded,
}: StorefrontPaymentProofUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const trimmedPropPhone = customerPhone?.trim() ?? '';
  const hasUsablePropPhone = Boolean(trimmedPropPhone && !trimmedPropPhone.includes('*'));
  const [manualPhone, setManualPhone] = useState(hasUsablePropPhone ? trimmedPropPhone : '');
  const [note, setNote] = useState(existingProofNote ?? '');
  const [proofUrl, setProofUrl] = useState<string | null>(existingProofUrl ?? null);
  const [uploadedAt, setUploadedAt] = useState<string | null>(existingProofUploadedAt ?? null);
  const [showReplaceForm, setShowReplaceForm] = useState(false);

  const effectiveCustomerPhone = hasUsablePropPhone ? trimmedPropPhone : manualPhone.trim();

  useEffect(() => {
    if (hasUsablePropPhone) {
      setManualPhone(trimmedPropPhone);
    }
  }, [hasUsablePropPhone, trimmedPropPhone]);

  // Sinkronkan bukti bayar jika dimuat ulang dari server setelah refresh halaman
  useEffect(() => {
    if (existingProofUrl) {
      setProofUrl(existingProofUrl);
    }
    if (existingProofUploadedAt) {
      setUploadedAt(existingProofUploadedAt);
    }
    if (existingProofNote && !note) {
      setNote(existingProofNote);
    }
  }, [existingProofNote, existingProofUploadedAt, existingProofUrl, note]);

  const uploadMutation = useMutation({
    mutationFn: (payload: { filename: string; mime_type: string; data_url: string }) =>
      apiRequest<StorefrontOrder>(
        `/public/storefront/orders/${encodeURIComponent(orderNumber)}/payment-proof`,
        {
          method: 'POST',
          body: {
            ...payload,
            customer_phone: effectiveCustomerPhone || undefined,
            note: note.trim() || undefined,
          },
        },
      ),
    onSuccess: (res) => {
      const nextInstr = res.data.payment_instruction;
      setProofUrl(nextInstr?.payment_proof_url ?? null);
      setUploadedAt(nextInstr?.payment_proof_uploaded_at ?? new Date().toISOString());
      setShowReplaceForm(false);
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
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handleFileSelected}
      />

      {resolvedProof ? (
        <div className="space-y-3">
          <div className="flex items-start gap-3 rounded-xl border border-forest-200 bg-forest-50/55 p-3">
            <a href={resolvedProof} target="_blank" rel="noopener noreferrer" className="shrink-0">
              <img
                src={resolvedProof}
                alt={`Bukti bayar ${orderNumber}`}
                className="h-16 w-16 rounded-lg border border-line bg-white object-cover"
              />
            </a>
            <div className="min-w-0 flex-1 text-xs">
              <p className="inline-flex items-center gap-1.5 font-semibold text-forest-800">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Bukti pembayaran terkirim</span>
              </p>
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-warn-600">
                <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Menunggu verifikasi kasir cabang (otomatis terupdate real-time).</span>
              </p>
              {uploadedAt && (
                <p className="mt-0.5 text-[11px] text-ink-mute">
                  Diunggah {formatDateTime(uploadedAt)}
                </p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <a
                  href={resolvedProof}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-forest-700 hover:underline"
                >
                  <span>Lihat gambar penuh</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => setShowReplaceForm((prev) => !prev)}
                  className="text-[11px] font-medium text-ink-soft hover:text-ink hover:underline"
                >
                  {showReplaceForm ? 'Batal ganti' : 'Ganti foto bukti'}
                </button>
              </div>
            </div>
          </div>

          {showReplaceForm && (
            <div className="space-y-2">
              {!hasUsablePropPhone && (
                <Input
                  type="tel"
                  placeholder={
                    trimmedPropPhone
                      ? `No. WhatsApp pemesan (${trimmedPropPhone})`
                      : 'No. WhatsApp pemesan (untuk verifikasi)'
                  }
                  aria-label="Nomor WhatsApp pemesan"
                  value={manualPhone}
                  onChange={(e) => setManualPhone(e.target.value)}
                />
              )}
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  placeholder="Nama pengirim / catatan transfer (opsional)"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={uploadMutation.isPending}
                  iconLeft={<Upload className="h-3.5 w-3.5" />}
                  onClick={() => fileInputRef.current?.click()}
                >
                  Pilih Foto Baru
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          <div>
            <p className="text-xs font-semibold text-ink">Unggah Bukti Pembayaran QRIS Statis</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-ink-soft">
              Setelah scan &amp; transfer, unggah tangkapan layar bukti bayar agar kasir cabang
              segera memverifikasi pesanan Anda.
            </p>
          </div>
          {!hasUsablePropPhone && (
            <Input
              type="tel"
              placeholder={
                trimmedPropPhone
                  ? `No. WhatsApp pemesan (${trimmedPropPhone})`
                  : 'No. WhatsApp pemesan (untuk verifikasi)'
              }
              aria-label="Nomor WhatsApp pemesan"
              value={manualPhone}
              onChange={(e) => setManualPhone(e.target.value)}
            />
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              placeholder="Nama pengirim (opsional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <Button
              type="button"
              size="sm"
              loading={uploadMutation.isPending}
              iconLeft={<Upload className="h-3.5 w-3.5" />}
              onClick={() => fileInputRef.current?.click()}
            >
              Pilih &amp; Kirim Bukti
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
