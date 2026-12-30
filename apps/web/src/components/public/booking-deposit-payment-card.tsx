'use client';

import { useMutation } from '@tanstack/react-query';
import {
  CalendarPlus,
  CheckCircle2,
  Clock,
  ExternalLink,
  QrCode,
  Upload,
} from 'lucide-react';
import { type ChangeEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Badge } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { buildGoogleCalendarUrl } from '@/lib/calendar-links';
import { formatMoney } from '@/lib/format';
import { resolveApiMediaUrl } from '@/lib/media-url';
import { toast } from '@/stores/toast.store';
import type { PublicBookingItem, PublicDirectoryBranch } from './public.types';

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_PROOF_BYTES = 5 * 1024 * 1024;

interface BookingDepositPaymentCardProps {
  booking: PublicBookingItem;
  customerPhone: string;
  profile: PublicDirectoryBranch;
  onUpdated: (next: PublicBookingItem) => void;
}

export function BookingDepositPaymentCard({
  booking,
  customerPhone,
  profile,
  onUpdated,
}: BookingDepositPaymentCardProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [phoneInput, setPhoneInput] = useState(customerPhone);
  const [senderNote, setSenderNote] = useState(booking.deposit_sender_note ?? '');

  const uploadMutation = useMutation({
    mutationFn: (payload: { filename: string; mime_type: string; data_url: string }) =>
      apiRequest<PublicBookingItem>(
        `/public/bookings/${encodeURIComponent(booking.booking_code)}/deposit-proof`,
        {
          method: 'POST',
          body: {
            customer_phone: phoneInput.trim(),
            filename: payload.filename,
            mime_type: payload.mime_type,
            data_url: payload.data_url,
            note: senderNote.trim() || undefined,
          },
        },
      ),
    onSuccess: (res) => {
      toast.success('Bukti transfer DP berhasil dikirim! Menunggu verifikasi staf cabang.');
      onUpdated(res.data);
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengunggah bukti DP booking.')),
  });

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!phoneInput.trim()) {
      toast.error('Masukkan nomor WhatsApp pemesan terlebih dahulu.');
      return;
    }
    if (!ALLOWED_MIME.has(file.type)) {
      toast.error('Format bukti bayar harus JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > MAX_PROOF_BYTES) {
      toast.error('Ukuran file bukti bayar maksimal 5 MB.');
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

  const qris = booking.deposit_qris_instruction;
  const resolvedProof = booking.deposit_payment_proof_url
    ? resolveApiMediaUrl(booking.deposit_payment_proof_url)
    : null;
  const dpAmount = booking.deposit_required_amount ?? qris?.amount ?? '0';

  return (
    <div className="space-y-4 rounded-2xl border border-forest-300 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold text-ink">{booking.booking_code}</span>
            <Badge tone={resolvedProof ? 'forest' : 'warn'}>
              {resolvedProof ? 'Bukti DP Terkirim · Menunggu Verifikasi' : 'Menunggu Pembayaran DP'}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-ink-soft">
            Booking <strong>{booking.service_name_snapshot}</strong> untuk{' '}
            <strong>{booking.pet_name}</strong> berhasil dibuat. Selesaikan DP via QRIS Statis{' '}
            {qris?.merchant_name ?? profile.branch_name} agar jadwal segera dikonfirmasi.
          </p>
        </div>

        <a
          href={buildGoogleCalendarUrl({
            title: `Booking ${booking.service_name_snapshot}: ${booking.pet_name} (${profile.branch_name})`,
            startsAt: booking.requested_start_at,
            location: [profile.branch_name, profile.address, profile.city]
              .filter(Boolean)
              .join(', '),
            details: `Kode Booking: ${booking.booking_code} · Layanan: ${booking.service_name_snapshot} untuk ${booking.pet_name}`,
          })}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-forest-700/30 bg-forest-50 px-3 text-xs font-semibold text-forest-800 hover:bg-forest-100"
        >
          <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Simpan ke Kalender</span>
        </a>
      </div>

      <div className="grid gap-4 md:grid-cols-12">
        {/* QRIS Statis Cabang */}
        <div className="flex flex-col items-center justify-center rounded-xl border border-line bg-paper/45 p-4 text-center md:col-span-5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
            <QrCode className="h-4 w-4 text-forest-700" aria-hidden="true" />
            <span>QRIS Statis {qris?.merchant_name ?? profile.branch_name}</span>
          </div>
          <p className="mt-1 font-mono text-lg font-bold text-forest-800">
            {formatMoney(dpAmount)}
          </p>

          {qris?.static_qris_url ? (
            <img
              src={qris.static_qris_url}
              alt={`QRIS DP ${profile.branch_name}`}
              className="mt-3 max-h-52 rounded-lg border border-line bg-white p-2 shadow-2xs"
            />
          ) : (
            <p className="mt-3 rounded-lg border border-warn-500/35 bg-warn-50 px-3 py-2 text-[11px] text-warn-800">
              Gambar QRIS statis cabang belum diunggah. Silakan hubungi cabang ({profile.phone ?? '-'})
              untuk detail transfer DP lalu unggah bukti bayarnya di samping.
            </p>
          )}
        </div>

        {/* Form Unggah Bukti DP */}
        <div className="flex flex-col justify-between space-y-3 rounded-xl border border-line bg-paper/30 p-4 md:col-span-7">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handleFileChange}
          />

          {resolvedProof ? (
            <div className="space-y-3">
              <div className="flex items-start gap-3 rounded-xl border border-forest-200 bg-forest-50/55 p-3">
                <a
                  href={resolvedProof}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0"
                >
                  <img
                    src={resolvedProof}
                    alt={`Bukti DP ${booking.booking_code}`}
                    className="h-16 w-16 rounded-lg border border-line bg-white object-cover"
                  />
                </a>
                <div className="min-w-0 flex-1 text-xs">
                  <p className="inline-flex items-center gap-1.5 font-semibold text-forest-800">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Bukti pembayaran DP terkirim</span>
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-warn-700">
                    <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Menunggu verifikasi staf cabang. Anda akan menerima konfirmasi via WA.</span>
                  </p>
                  {booking.deposit_sender_note && (
                    <p className="mt-0.5 text-[11px] text-ink-soft">
                      Pengirim: {booking.deposit_sender_note}
                    </p>
                  )}
                  <a
                    href={resolvedProof}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-forest-700 hover:underline"
                  >
                    <span>Lihat gambar penuh</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-ink-mute">Salah unggah gambar?</span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={uploadMutation.isPending}
                  iconLeft={<Upload className="h-3.5 w-3.5" />}
                  onClick={() => fileRef.current?.click()}
                >
                  Ganti Foto Bukti DP
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <p className="text-xs font-semibold text-ink">Unggah Bukti Transfer DP (QRIS)</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink-soft">
                  Setelah memindai QRIS dan membayar sebesar{' '}
                  <strong>{formatMoney(dpAmount)}</strong>, unggah tangkapan layar bukti bayar
                  (JPG/PNG/WebP, maks. 5 MB).
                </p>
              </div>

              <div className="space-y-2">
                <Input
                  placeholder="Nomor WhatsApp pemesan (untuk verifikasi)"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                />
                <Input
                  placeholder="Nama pengirim / catatan transfer (opsional)"
                  maxLength={200}
                  value={senderNote}
                  onChange={(e) => setSenderNote(e.target.value)}
                />
              </div>

              <Button
                type="button"
                size="sm"
                className="w-full"
                loading={uploadMutation.isPending}
                iconLeft={<Upload className="h-3.5 w-3.5" />}
                onClick={() => fileRef.current?.click()}
              >
                Pilih &amp; Kirim Bukti DP
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
