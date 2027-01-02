'use client';

import {
  browserSupportsWebAuthn,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
} from '@simplewebauthn/browser';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Fingerprint, KeyRound, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PublicNavbar } from '@/components/public/public-navbar';
import { CalendarSyncPanel } from '@/components/shared/calendar-sync-panel';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { ApiClientError, apiRequest, hasBrowserSessionHint } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { MfaEnrollPanel } from './mfa-enroll-panel';
import type { MfaEnrollResult, SecurityMeProfile, UserPasskeyItem } from './security.types';

export function MeSecurityView() {
  const qc = useQueryClient();
  const [sessionChecked, setSessionChecked] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [mfaDraft, setMfaDraft] = useState<MfaEnrollResult | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [confirmResetMfa, setConfirmResetMfa] = useState(false);
  const [pendingDeletePasskey, setPendingDeletePasskey] = useState<UserPasskeyItem | null>(null);

  useEffect(() => {
    setHasSession(hasBrowserSessionHint());
    setSessionChecked(true);
  }, []);

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    enabled: hasSession,
    retry: false,
    queryFn: async () => (await apiRequest<SecurityMeProfile>('/auth/me')).data,
  });

  const isAuthenticated = hasSession && !meQuery.isError && Boolean(meQuery.data);

  const passkeysQuery = useQuery({
    queryKey: ['auth', 'passkeys'],
    enabled: isAuthenticated,
    retry: false,
    queryFn: async () => (await apiRequest<UserPasskeyItem[]>('/auth/passkeys')).data,
  });

  const enrollMfaMutation = useMutation({
    mutationFn: () => apiRequest<MfaEnrollResult>('/me/mfa/enroll', { method: 'POST', body: {} }),
    onSuccess: (res) => {
      setConfirmResetMfa(false);
      setMfaDraft(res.data);
      toast.success(
        'QR Code & kunci aplikasi autentikator berhasil dibuat. Pindai lalu masukkan kode 6 digit.',
      );
    },
    onError: (e: Error) => {
      setConfirmResetMfa(false);
      toast.error(e.message);
    },
  });

  const confirmMfaMutation = useMutation({
    mutationFn: () =>
      apiRequest('/me/mfa/confirm', { method: 'POST', body: { code: totpCode.trim() } }),
    onSuccess: () => {
      toast.success('Verifikasi dua langkah (MFA) aktif & sesi langsung terverifikasi.');
      setMfaDraft(null);
      setTotpCode('');
      void qc.invalidateQueries({ queryKey: ['auth', 'me'] });
      void qc.invalidateQueries({ queryKey: ['me'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const registerPasskeyMutation = useMutation({
    mutationFn: async () => {
      if (!browserSupportsWebAuthn()) {
        throw new Error('Peramban atau perangkat Anda belum mendukung pendaftaran Passkey.');
      }
      const opts = (
        await apiRequest<{
          challenge: string;
          webauthn_options: PublicKeyCredentialCreationOptionsJSON;
        }>('/auth/passkeys/register/options', {
          method: 'POST',
          body: {},
        })
      ).data;
      const attestation = await startRegistration({
        optionsJSON: opts.webauthn_options,
      });
      return apiRequest<UserPasskeyItem>('/auth/passkeys/register/verify', {
        method: 'POST',
        body: {
          challenge: opts.challenge,
          attestation_response: attestation,
          device_name: deviceName.trim() || 'Perangkat Peramban Ini',
        },
      });
    },
    onSuccess: () => {
      toast.success('Passkey berhasil didaftarkan untuk login cepat.');
      setDeviceName('');
      void qc.invalidateQueries({ queryKey: ['auth', 'passkeys'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deletePasskeyMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/auth/passkeys/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setPendingDeletePasskey(null);
      toast.success('Passkey berhasil dihapus.');
      void qc.invalidateQueries({ queryKey: ['auth', 'passkeys'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const backHref =
    meQuery.data?.principal_type === 'PLATFORM_ADMIN'
      ? '/platform'
      : meQuery.data?.principal_type === 'PORTAL_CUSTOMER'
        ? '/portal'
        : '/select-org';
  const backLabel =
    meQuery.data?.principal_type === 'PLATFORM_ADMIN'
      ? 'Kembali ke Konsol Pemilik SaaS'
      : meQuery.data?.principal_type === 'PORTAL_CUSTOMER'
        ? 'Kembali ke Portal Anabul'
        : 'Kembali ke Ruang Kerja';

  const isUnauthenticated =
    !hasSession ||
    (meQuery.isError && meQuery.error instanceof ApiClientError && meQuery.error.isUnauthenticated);
  const profile = meQuery.data;

  return (
    <div className="min-h-screen bg-paper">
      <PublicNavbar />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        {!sessionChecked || (hasSession && meQuery.isLoading) ? (
          <Skeleton className="h-44 w-full" />
        ) : isUnauthenticated ? (
          <div className="mx-auto max-w-md rounded-2xl border border-line bg-white px-6 py-10 text-center shadow-xs">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-forest-50 text-forest-700">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="font-display text-2xl text-ink">Masuk untuk Mengelola Keamanan Akun</h1>
            <p className="mt-2 text-sm text-ink-soft">
              Sesi Anda belum aktif atau telah berakhir. Masuk terlebih dahulu untuk mengelola
              verifikasi dua langkah (MFA), Passkey biometrik, dan hak privasi akun Anda.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <Link
                href="/auth/login"
                className="touch-press inline-flex h-10 items-center justify-center rounded-lg bg-forest-700 px-5 text-sm font-medium text-white hover:bg-forest-800"
              >
                Masuk ke Akun
              </Link>
              <Link
                href="/"
                className="touch-press inline-flex h-10 items-center justify-center rounded-lg border border-line-strong bg-white px-4 text-sm font-medium text-ink hover:bg-paper-deep"
              >
                Kembali ke Beranda
              </Link>
            </div>
          </div>
        ) : meQuery.isError || !profile ? (
          <div className="space-y-4">
            <ErrorState error={meQuery.error} onRetry={() => void meQuery.refetch()} />
            <div className="flex justify-center">
              <Link
                href="/auth/login"
                className="touch-press inline-flex h-10 items-center justify-center rounded-lg border border-line-strong bg-white px-4 text-sm font-medium text-ink hover:bg-paper-deep"
              >
                Masuk Ulang ke Akun
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <Link
                  href={backHref}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-forest-700 hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{backLabel}</span>
                </Link>
                <h1 className="mt-2 font-display text-3xl text-ink">
                  Profil Keamanan & Akses Akun
                </h1>
                <p className="mt-1 text-sm text-ink-soft">
                  Kelola verifikasi dua langkah (MFA), Passkey biometrik, sinkronisasi kalender, dan
                  hak privasi UU PDP.
                </p>
              </div>
              <Badge tone={profile.mfa_enabled ? 'ok' : 'warn'}>
                {profile.mfa_enabled ? 'Verifikasi 2 Langkah Aktif' : 'MFA Belum Aktif'}
              </Badge>
            </div>

            <Panel
              title="Verifikasi Dua Langkah (Aplikasi Autentikator)"
              description="Lindungi akun Anda dengan kode 6 digit dari aplikasi Google Authenticator atau Authy."
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper/45 p-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest-50 text-forest-700">
                      <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        {profile.full_name} ({profile.email})
                      </p>
                      <p className="text-xs text-ink-soft">
                        Status MFA:{' '}
                        {profile.mfa_enabled
                          ? 'Aktif dan melindungi sesi login Anda.'
                          : 'Belum diaktifkan.'}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    loading={enrollMfaMutation.isPending}
                    onClick={() => {
                      if (profile.mfa_enabled) {
                        setConfirmResetMfa(true);
                      } else {
                        enrollMfaMutation.mutate();
                      }
                    }}
                    iconLeft={<KeyRound className="h-4 w-4" />}
                  >
                    {profile.mfa_enabled ? 'Atur Ulang Autentikator' : 'Aktifkan Verifikasi 2 Langkah'}
                  </Button>
                </div>

                {mfaDraft && (
                  <MfaEnrollPanel
                    draft={mfaDraft}
                    totpCode={totpCode}
                    confirming={confirmMfaMutation.isPending}
                    onCodeChange={setTotpCode}
                    onConfirm={() => confirmMfaMutation.mutate()}
                  />
                )}
              </div>
            </Panel>

            <Panel
              title="Passkey (Login Tanpa Kata Sandi)"
              description="Daftarkan perangkat ini untuk masuk cepat menggunakan biometrik atau kunci keamanan."
            >
              <div className="space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex-1">
                    <Field label="Nama Perangkat Passkey" htmlFor="passkey-device">
                      <Input
                        id="passkey-device"
                        value={deviceName}
                        onChange={(e) => setDeviceName(e.target.value)}
                        placeholder="Mis. Laptop Kasir Utama atau HP Pemilik"
                      />
                    </Field>
                  </div>
                  <Button
                    type="button"
                    loading={registerPasskeyMutation.isPending}
                    onClick={() => registerPasskeyMutation.mutate()}
                    iconLeft={<Fingerprint className="h-4 w-4" />}
                  >
                    Tambah Passkey
                  </Button>
                </div>

                {passkeysQuery.isLoading ? (
                  <Skeleton className="h-20 w-full" />
                ) : (passkeysQuery.data ?? []).length === 0 ? (
                  <EmptyState
                    icon={<Fingerprint className="h-5 w-5" aria-hidden="true" />}
                    title="Belum ada Passkey terdaftar"
                    description="Tambahkan Passkey agar Anda bisa login satu klik tanpa mengetik kata sandi."
                  />
                ) : (
                  <div className="divide-y divide-line rounded-xl border border-line bg-white">
                    {(passkeysQuery.data ?? []).map((pk) => (
                      <div
                        key={pk.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-ink">{pk.device_name}</p>
                          <p className="text-xs text-ink-mute">
                            Ditambahkan {formatDateTime(pk.created_at)}
                            {pk.last_used_at
                              ? ` · Terakhir dipakai ${formatDateTime(pk.last_used_at)}`
                              : ''}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          iconLeft={<Trash2 className="h-4 w-4 text-danger-600" />}
                          onClick={() => setPendingDeletePasskey(pk)}
                        >
                          Hapus
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Panel>

            <CalendarSyncPanel
              audience={profile?.principal_type === 'PORTAL_CUSTOMER' ? 'pet_parent' : 'staff'}
              returnPath="/me/security"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-5">
              <div>
                <p className="text-sm font-semibold text-ink">
                  Hak Privasi & Penghapusan Akun (UU PDP)
                </p>
                <p className="text-xs text-ink-soft">
                  Anda dapat mengajukan penghapusan akun permanen mandiri kapan saja.
                </p>
              </div>
              <Link
                href="/account-deletion"
                className="inline-flex h-9 items-center rounded-lg border border-danger-500/40 bg-danger-50 px-3.5 text-xs font-medium text-danger-600 hover:bg-danger-100"
              >
                Kelola Penghapusan Akun
              </Link>
            </div>
            <ConfirmDialog
              open={confirmResetMfa}
              onCancel={() => {
                if (!enrollMfaMutation.isPending) setConfirmResetMfa(false);
              }}
              onConfirm={() => enrollMfaMutation.mutate()}
              loading={enrollMfaMutation.isPending}
              tone="danger"
              title="Atur ulang aplikasi autentikator?"
              description="QR Code dan kunci rahasia baru akan dibuat. Aplikasi autentikator lama Anda akan digantikan setelah kode 6 digit dari autentikator baru berhasil dikonfirmasi."
              confirmLabel="Ya, atur ulang autentikator"
            />
            <ConfirmDialog
              open={Boolean(pendingDeletePasskey)}
              onCancel={() => setPendingDeletePasskey(null)}
              onConfirm={() => {
                if (pendingDeletePasskey) deletePasskeyMutation.mutate(pendingDeletePasskey.id);
              }}
              loading={deletePasskeyMutation.isPending}
              tone="danger"
              title="Hapus Passkey ini?"
              description={
                pendingDeletePasskey
                  ? `Passkey "${pendingDeletePasskey.device_name}" akan dicabut permanen dan tidak dapat lagi dipakai untuk login cepat ke akun ini.`
                  : null
              }
              confirmLabel="Ya, hapus Passkey"
            />
          </>
        )}
      </main>
    </div>
  );
}
