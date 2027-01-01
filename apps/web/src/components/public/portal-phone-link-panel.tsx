'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Link2, Pencil, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { CodeInput, PhoneInput } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import {
  formatPortalVerifiedAt,
  isSamePortalPhone,
  resolvePortalPhoneLinkViewState,
} from '@/lib/portal-phone-link.utils';
import { toast } from '@/stores/toast.store';
import type {
  PortalDashboardPayload,
  PortalLinkPhoneResponse,
  PortalPhoneOtpRequestResponse,
} from './portal.types';

export interface PortalPhoneLinkPanelProps {
  profileEmail: string;
  savedPhone: string | null;
  phoneVerifiedAt?: string | null;
}

export function PortalPhoneLinkPanel({
  profileEmail,
  savedPhone,
  phoneVerifiedAt,
}: PortalPhoneLinkPanelProps) {
  const qc = useQueryClient();
  const [editingPhone, setEditingPhone] = useState(false);
  const [phoneInput, setPhoneInput] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSentInfo, setOtpSentInfo] = useState<{
    phone: string;
    targetLabel: string;
  } | null>(null);

  const viewState = resolvePortalPhoneLinkViewState({
    savedPhone,
    phoneVerifiedAt,
    isEditingPhone: editingPhone,
    currentPhoneInput: phoneInput,
  });

  const requestPhoneOtpMutation = useMutation({
    mutationFn: (targetPhone: string) =>
      apiRequest<PortalPhoneOtpRequestResponse>('/portal/me/link-phone/request-otp', {
        method: 'POST',
        body: { phone: targetPhone },
      }),
    onSuccess: (res) => {
      const targetLabel = res.data.delivery_target_label || `email ${profileEmail}`;
      setOtpSentInfo({ phone: res.data.phone, targetLabel });
      const mins = Math.max(1, Math.round(res.data.expires_in_seconds / 60));
      toast.success(
        `Kode OTP 6 digit telah dikirim ke ${targetLabel} untuk verifikasi ${res.data.phone} (berlaku ${mins} menit).`,
      );
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal meminta kode OTP verifikasi telepon.')),
  });

  const linkPhoneMutation = useMutation({
    mutationFn: (vars: { phone: string; otp?: string }) => {
      const cleanOtp = vars.otp?.trim();
      return apiRequest<PortalLinkPhoneResponse>('/portal/me/link-phone', {
        method: 'POST',
        body: {
          phone: vars.phone.trim(),
          ...(cleanOtp ? { otp_code: cleanOtp } : {}),
        },
      });
    },
    onSuccess: (res) => {
      toast.success(
        res.data.phone_verified
          ? res.data.newly_linked_count > 0
            ? `Nomor HP terverifikasi & ditautkan! ${res.data.newly_linked_count} data klinik baru terhubung.`
            : 'Nomor HP terverifikasi & sinkronisasi klinik berhasil diperbarui.'
          : `Nomor tersimpan. ${res.data.newly_linked_count} data klinik yang emailnya cocok terhubung.`,
      );
      setPhoneInput('');
      setOtpCode('');
      setOtpSentInfo(null);
      setEditingPhone(false);
      qc.setQueryData<PortalDashboardPayload>(['portal', 'me', 'dashboard'], (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          profile: {
            ...prev.profile,
            phone: res.data.phone,
            phone_verified_at: res.data.phone_verified
              ? isSamePortalPhone(prev.profile.phone, res.data.phone)
                ? (prev.profile.phone_verified_at ?? new Date().toISOString())
                : new Date().toISOString()
              : null,
          },
        };
      });
      void qc.invalidateQueries({ queryKey: ['portal', 'me'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menautkan nomor telepon.')),
  });

  const trimmedPhone = phoneInput.trim();
  const trimmedOtp = otpCode.trim();
  const isOtpInvalidLength = trimmedOtp.length > 0 && trimmedOtp.length < 6;
  const isReenteringSameVerifiedPhone =
    viewState.isVerified && isSamePortalPhone(viewState.savedPhone, trimmedPhone);
  const canRequestOtp =
    trimmedPhone.length >= 6 &&
    !isReenteringSameVerifiedPhone &&
    !requestPhoneOtpMutation.isPending;
  const canSubmitPhoneLink =
    trimmedPhone.length >= 6 && !isOtpInvalidLength && !linkPhoneMutation.isPending;
  const verifiedAtLabel = formatPortalVerifiedAt(phoneVerifiedAt);

  return (
    <Panel
      title="Tautkan Nomor HP ke Klinik / Petshop"
      description={
        viewState.showVerifiedSummary
          ? 'Nomor HP Anda telah terverifikasi OTP dan aktif menyinkronkan riwayat anabul dari klinik & petshop mitra.'
          : 'Menautkan langsung akan menghubungkan data klinik dengan email terverifikasi & nomor HP yang cocok. Jika catatan klinik hanya menyimpan nomor HP tanpa email, verifikasi dengan kode OTP 6 digit.'
      }
      actions={
        viewState.isVerified ? (
          <Badge tone="ok">
            <ShieldCheck className="mr-1 h-3 w-3" aria-hidden="true" />
            Nomor Terverifikasi
          </Badge>
        ) : undefined
      }
    >
      {viewState.showVerifiedSummary && viewState.savedPhone ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-mono text-sm font-semibold text-ink">{viewState.savedPhone}</p>
                <p className="text-xs text-emerald-900/80">
                  {verifiedAtLabel
                    ? `Terverifikasi OTP · ${verifiedAtLabel}`
                    : 'Terverifikasi OTP · Sinkronisasi klinik aktif'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={linkPhoneMutation.isPending}
              iconLeft={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => linkPhoneMutation.mutate({ phone: viewState.savedPhone! })}
            >
              Sinkronkan Ulang Klinik
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={linkPhoneMutation.isPending}
              iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => {
                setPhoneInput('');
                setOtpCode('');
                setOtpSentInfo(null);
                setEditingPhone(true);
              }}
            >
              Ganti Nomor HP
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {editingPhone && viewState.savedPhone && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/50 px-3 py-2 text-xs text-emerald-950">
              <span>
                Nomor terverifikasi saat ini:{' '}
                <strong className="font-mono">{viewState.savedPhone}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setEditingPhone(false);
                  setPhoneInput('');
                  setOtpCode('');
                  setOtpSentInfo(null);
                }}
                className="inline-flex items-center gap-1 font-semibold text-forest-700 hover:underline"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Batal
              </button>
            </div>
          )}

          {viewState.showUnverifiedSavedBanner && viewState.savedPhone && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/90 bg-amber-50/60 px-3 py-2 text-xs text-amber-950">
              <span>
                Nomor tersimpan:{' '}
                <strong className="font-mono text-ink">{viewState.savedPhone}</strong> (belum
                terverifikasi OTP)
              </span>
              <button
                type="button"
                onClick={() => setPhoneInput(viewState.savedPhone ?? '')}
                className="font-semibold text-forest-700 hover:underline"
              >
                Verifikasi nomor ini
              </button>
            </div>
          )}

          <div className="flex flex-col gap-2 sm:flex-row">
            <PhoneInput
              value={phoneInput}
              onValueChange={(next) => {
                setPhoneInput(next);
                if (otpSentInfo && next.trim() !== otpSentInfo.phone) {
                  setOtpSentInfo(null);
                }
              }}
              placeholder={
                editingPhone ? 'Masukkan nomor HP baru' : viewState.savedPhone || 'Contoh: 081234567890'
              }
            />
            <Button
              type="button"
              variant="secondary"
              loading={requestPhoneOtpMutation.isPending}
              disabled={!canRequestOtp}
              iconLeft={<KeyRound className="h-4 w-4" aria-hidden="true" />}
              onClick={() => requestPhoneOtpMutation.mutate(trimmedPhone)}
              className="shrink-0"
            >
              Minta Kode OTP
            </Button>
          </div>

          {isReenteringSameVerifiedPhone && (
            <p className="text-xs font-medium text-forest-800">
              Nomor ini sudah terverifikasi pada akun Anda. Klik <strong>Batal</strong> lalu pilih{' '}
              <strong>Sinkronkan Ulang Klinik</strong> tanpa perlu OTP ulang.
            </p>
          )}

          {otpSentInfo && (
            <p className="rounded-lg border border-forest-200 bg-forest-50/70 px-3 py-2 text-xs text-forest-900">
              Kode OTP 6 digit telah dikirim ke{' '}
              <strong className="font-mono">{otpSentInfo.targetLabel}</strong> untuk verifikasi
              nomor <strong className="font-mono">{otpSentInfo.phone}</strong>. Masukkan 6 digit
              kode di bawah lalu klik <strong>Verifikasi &amp; Tautkan</strong>.
            </p>
          )}

          <div className="flex flex-col gap-2 sm:flex-row">
            <CodeInput
              mode="otp"
              autoComplete="one-time-code"
              value={otpCode}
              invalid={isOtpInvalidLength}
              onValueChange={setOtpCode}
              placeholder={otpSentInfo ? 'Masukkan 6 digit OTP' : 'OTP 6 digit (opsional)'}
              className="text-left placeholder:tracking-normal"
            />
            <Button
              type="button"
              loading={linkPhoneMutation.isPending}
              disabled={!canSubmitPhoneLink}
              iconLeft={<Link2 className="h-4 w-4" aria-hidden="true" />}
              onClick={() =>
                linkPhoneMutation.mutate({
                  phone: trimmedPhone,
                  otp: trimmedOtp || undefined,
                })
              }
              className="shrink-0"
            >
              {trimmedOtp.length === 6 ? 'Verifikasi & Tautkan' : 'Tautkan'}
            </Button>
          </div>

          {isOtpInvalidLength && (
            <p className="text-xs font-medium text-danger-600">
              Kode OTP harus terdiri dari tepat 6 digit angka, atau kosongkan untuk penautan berbasis
              email terverifikasi.
            </p>
          )}
        </div>
      )}
    </Panel>
  );
}
