'use client';

import {
  Check,
  Clock,
  Copy,
  QrCode,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Skeleton } from '@/components/ui/feedback';
import { Field, Select } from '@/components/ui/field';
import { Badge } from '@/components/ui/panel';
import { QrCodeImage } from '@/components/ui/qr-code-image';
import {
  useCreateCheckinQrToken,
  useRevokeCheckinQrToken,
} from '@/hooks/use-portal-personal-pets';
import { cn } from '@/lib/cn';
import type { PortalCheckinQrToken, PortalUnifiedPetItem } from '@/lib/portal-pets.types';
import { formatCountdownMmSs, getRemainingSeconds } from '@/lib/portal-pets.utils';
import { toast } from '@/stores/toast.store';

export interface PortalCheckinQrDrawerProps {
  open: boolean;
  onClose: () => void;
  pets: readonly PortalUnifiedPetItem[];
  initialSelectedUserPetId?: string | null;
}

export function PortalCheckinQrDrawer({
  open,
  onClose,
  pets,
  initialSelectedUserPetId = null,
}: PortalCheckinQrDrawerProps) {
  const [selectedUserPetId, setSelectedUserPetId] = useState<string>('');
  const [shareCrossClinicSummary, setShareCrossClinicSummary] = useState(false);
  const [token, setToken] = useState<PortalCheckinQrToken | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);

  const createQrMutation = useCreateCheckinQrToken();
  const revokeQrMutation = useRevokeCheckinQrToken();
  const createMutateRef = useRef(createQrMutation.mutate);
  createMutateRef.current = createQrMutation.mutate;

  const personalPets = useMemo(
    () =>
      pets
        .filter((p) => Boolean(p.user_pet_id))
        .map((p) => ({
          userPetId: p.user_pet_id!,
          label: `${p.name} (${p.species_label ?? p.species_name})`,
        })),
    [pets],
  );

  const generateToken = useCallback((petId: string, shareSummary: boolean) => {
    setCopied(false);
    createMutateRef.current(
      {
        selected_user_pet_id: petId || null,
        share_cross_clinic_summary: shareSummary,
      },
      {
        onSuccess: (created) => {
          setToken(created);
          setNowMs(Date.now());
        },
      },
    );
  }, []);

  // Inisialisasi saat drawer dibuka
  useEffect(() => {
    if (!open) return;
    const defaultPetId = initialSelectedUserPetId ?? '';
    setSelectedUserPetId(defaultPetId);
    setShareCrossClinicSummary(false);
    setToken(null);
    generateToken(defaultPetId, false);
  }, [open, initialSelectedUserPetId, generateToken]);

  // Countdown per detik selama drawer terbuka dan token aktif
  useEffect(() => {
    if (!open || !token) return;
    setNowMs(Date.now());
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [open, token]);

  const remainingSeconds = token ? getRemainingSeconds(token.expires_at, nowMs) : 0;
  const isExpired = Boolean(token) && remainingSeconds <= 0;
  const isExpiringSoon = Boolean(token) && remainingSeconds > 0 && remainingSeconds <= 60;

  async function handleCopyCode() {
    if (!token?.token_code) return;
    try {
      await navigator.clipboard.writeText(token.token_code);
      setCopied(true);
      toast.success(`Kode ${token.token_code} berhasil disalin.`);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Gagal menyalin kode ke clipboard.');
    }
  }

  function handleSelectPet(nextPetId: string) {
    setSelectedUserPetId(nextPetId);
    generateToken(nextPetId, shareCrossClinicSummary);
  }

  function handleToggleShare(nextShare: boolean) {
    setShareCrossClinicSummary(nextShare);
    generateToken(selectedUserPetId, nextShare);
  }

  function handleRevoke() {
    if (!token || revokeQrMutation.isPending) return;
    revokeQrMutation.mutate(token.id, {
      onSuccess: () => {
        setToken(null);
      },
    });
  }

  const petSelectOptions = useMemo(
    () => [
      { value: '', label: 'Semua Profil Anabul Saya' },
      ...personalPets.map((p) => ({ value: p.userPetId, label: p.label })),
    ],
    [personalPets],
  );

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="md"
      title="Tunjukkan QR Check-In Klinik"
      description="Tunjukkan kode QR 10 menit ini ke resepsionis klinik mitra untuk pendaftaran cepat walk-in tanpa mengetik ulang data anabul."
      footer={
        <>
          {token && !isExpired && (
            <Button
              type="button"
              variant="ghost"
              loading={revokeQrMutation.isPending}
              iconLeft={<ShieldOff className="h-4 w-4 text-danger-600" aria-hidden="true" />}
              onClick={handleRevoke}
            >
              Batalkan Kode
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            loading={createQrMutation.isPending}
            iconLeft={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
            onClick={() => generateToken(selectedUserPetId, shareCrossClinicSummary)}
          >
            Buat Ulang QR
          </Button>
          <Button type="button" variant="primary" onClick={onClose}>
            Tutup
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Kartu QR Utama */}
        <div className="flex flex-col items-center rounded-2xl border border-forest-700/20 bg-gradient-to-b from-forest-50/65 to-white p-5 text-center shadow-2xs">
          <div className="flex w-full items-center justify-between gap-2 pb-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest-800">
              <QrCode className="h-4 w-4" aria-hidden="true" />
              <span>QR Check-In Universal</span>
            </span>

            {token && (
              <Badge tone={isExpired ? 'danger' : isExpiringSoon ? 'warn' : 'ok'}>
                <Clock className="mr-1 h-3 w-3" aria-hidden="true" />
                {isExpired
                  ? 'Kedaluwarsa (00:00)'
                  : `Berlaku ${formatCountdownMmSs(remainingSeconds)}`}
              </Badge>
            )}
          </div>

          {createQrMutation.isPending && !token ? (
            <div className="flex flex-col items-center gap-3 py-6">
              <Skeleton className="h-[212px] w-[212px] rounded-xl" />
              <Skeleton className="h-6 w-48" />
            </div>
          ) : token ? (
            <>
              <div className="relative">
                <div className={cn('transition-opacity', isExpired && 'opacity-25')}>
                  <QrCodeImage
                    value={token.qr_payload || token.token_code}
                    size={212}
                    alt={`Kode QR Check-In ${token.token_code}`}
                    className="shadow-sm"
                  />
                </div>
                {isExpired && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-white/80 p-3 backdrop-blur-[1px]">
                    <p className="text-xs font-semibold text-danger-600">
                      Kode QR sudah kedaluwarsa
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      loading={createQrMutation.isPending}
                      iconLeft={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() => generateToken(selectedUserPetId, shareCrossClinicSummary)}
                    >
                      Buat Kode QR Baru
                    </Button>
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <span className="rounded-xl border border-line bg-paper px-4 py-2 font-mono text-lg font-bold tracking-[0.12em] text-ink sm:text-xl">
                  {token.token_code}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={isExpired}
                  iconLeft={
                    copied ? (
                      <Check className="h-3.5 w-3.5 text-ok-600" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )
                  }
                  onClick={handleCopyCode}
                >
                  {copied ? 'Tersalin' : 'Salin'}
                </Button>
              </div>

              <p className="mt-2 max-w-sm text-xs leading-relaxed text-ink-soft">
                Resepsionis dapat memindai QR di atas atau mengetikkan kode{' '}
                <strong className="font-mono text-ink">{token.token_code}</strong> pada tombol{' '}
                <strong>Pindai QR Pawrent</strong>.
              </p>
            </>
          ) : (
            <div className="space-y-3 py-8">
              <p className="text-sm text-ink-soft">
                Kode QR belum aktif atau baru saja dibatalkan.
              </p>
              <Button
                type="button"
                size="sm"
                loading={createQrMutation.isPending}
                iconLeft={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => generateToken(selectedUserPetId, shareCrossClinicSummary)}
              >
                Buat Kode QR Baru
              </Button>
            </div>
          )}
        </div>

        {/* Pilihan Anabul Opsional */}
        {personalPets.length > 0 && (
          <Field
            label="Fokuskan untuk anabul tertentu (opsional)"
            htmlFor="qr-pet-selector"
            hint="Memilih anabul akan langsung memperbarui kode QR di atas."
          >
            <Select
              id="qr-pet-selector"
              value={selectedUserPetId}
              options={petSelectOptions}
              disabled={createQrMutation.isPending}
              onChange={(e) => handleSelectPet(e.target.value)}
            />
          </Field>
        )}

        {/* Persetujuan Opt-In UU PDP */}
        <section className="rounded-2xl border border-forest-200 bg-forest-50/55 p-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={shareCrossClinicSummary}
              disabled={createQrMutation.isPending}
              onChange={(e) => handleToggleShare(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded accent-forest-700"
            />
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-semibold leading-snug text-ink sm:text-[13px]">
                Bagikan ringkasan riwayat vaksin &amp; alergi dari klinik lain untuk kunjungan ini
              </p>
              <p className="text-[11.5px] leading-relaxed text-ink-soft">
                Persetujuan eksplisit (UU PDP): jika diaktifkan, klinik tujuan dapat melihat
                ringkasan alergi dan tanggal vaksinasi lintas klinik secara hanya-baca selama kode
                berlaku.
              </p>
            </div>
          </label>

          <div className="mt-3 flex items-start gap-2 rounded-xl border border-forest-700/15 bg-white px-3 py-2.5 text-[11px] leading-relaxed text-forest-900">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
            <span>
              <strong>Privasi Terjaga:</strong> Catatan SOAP dokter, diagnosis medis, resep obat,
              dan tagihan dari klinik lain <strong>TIDAK pernah dibagikan</strong> melalui QR
              Check-In ini.
            </span>
          </div>
        </section>
      </div>
    </Drawer>
  );
}
