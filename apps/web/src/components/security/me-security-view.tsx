'use client';

import {
  browserSupportsWebAuthn,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
} from '@simplewebauthn/browser';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Fingerprint, KeyRound, ShieldCheck, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { PublicNavbar } from '@/components/public/public-navbar';
import { Button } from '@/components/ui/button';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type { MfaEnrollResult, UserPasskeyItem } from './security.types';

export function MeSecurityView() {
  const qc = useQueryClient();
  const [mfaDraft, setMfaDraft] = useState<MfaEnrollResult | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [deviceName, setDeviceName] = useState('');

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () =>
      (
        await apiRequest<{
          id: string;
          email: string;
          full_name: string;
          principal_type?: string;
          mfa_enabled: boolean;
        }>('/auth/me')
      ).data,
  });

  const passkeysQuery = useQuery({
    queryKey: ['auth', 'passkeys'],
    queryFn: async () => (await apiRequest<UserPasskeyItem[]>('/auth/passkeys')).data,
  });

  const enrollMfaMutation = useMutation({
    mutationFn: () => apiRequest<MfaEnrollResult>('/me/mfa/enroll', { method: 'POST', body: {} }),
    onSuccess: (res) => {
      setMfaDraft(res.data);
      toast.success(
        'Kunci autentikator TOTP berhasil dibuat. Masukkan 6 digit kode untuk konfirmasi.',
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const confirmMfaMutation = useMutation({
    mutationFn: () =>
      apiRequest('/me/mfa/confirm', { method: 'POST', body: { code: totpCode.trim() } }),
    onSuccess: () => {
      toast.success('Verifikasi dua langkah (MFA TOTP) aktif.');
      setMfaDraft(null);
      setTotpCode('');
      void qc.invalidateQueries({ queryKey: ['auth', 'me'] });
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
      toast.success('Passkey berhasil dihapus.');
      void qc.invalidateQueries({ queryKey: ['auth', 'passkeys'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="min-h-screen bg-paper">
      <PublicNavbar />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/select-org"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-forest-700 hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kembali ke Ruang Kerja</span>
            </Link>
            <h1 className="mt-2 font-display text-3xl text-ink">Profil Keamanan & Akses Akun</h1>
            <p className="mt-1 text-sm text-ink-soft">
              Kelola autentikasi dua langkah (TOTP), Passkey biometrik, dan hak privasi UU PDP.
            </p>
          </div>
          {meQuery.data && (
            <Badge tone={meQuery.data.mfa_enabled ? 'ok' : 'warn'}>
              {meQuery.data.mfa_enabled ? 'MFA TOTP Aktif' : 'MFA Belum Aktif'}
            </Badge>
          )}
        </div>

        {/* Kartu MFA TOTP */}
        <Panel
          title="Autentikasi Dua Langkah (TOTP)"
          description="Lindungi akun Anda dengan kode 6 digit dari aplikasi Google Authenticator atau Authy."
        >
          {meQuery.isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper/45 p-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest-50 text-forest-700">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      {meQuery.data?.full_name} ({meQuery.data?.email})
                    </p>
                    <p className="text-xs text-ink-soft">
                      Status MFA:{' '}
                      {meQuery.data?.mfa_enabled
                        ? 'Aktif dan melindungi sesi login Anda.'
                        : 'Belum diaktifkan.'}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  loading={enrollMfaMutation.isPending}
                  onClick={() => enrollMfaMutation.mutate()}
                  iconLeft={<KeyRound className="h-4 w-4" />}
                >
                  {meQuery.data?.mfa_enabled ? 'Atur Ulang TOTP' : 'Aktifkan MFA TOTP'}
                </Button>
              </div>

              {mfaDraft && (
                <div className="space-y-4 rounded-xl border border-forest-700/25 bg-forest-50/45 p-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-forest-800">
                      Langkah 1 — Salin Kunci Rahasia ke Aplikasi Autentikator
                    </p>
                    <p className="mt-2 rounded-lg border border-line bg-white px-3 py-2 font-mono text-sm font-semibold text-ink select-all">
                      {mfaDraft.secret}
                    </p>
                    <p className="mt-1.5 break-all font-mono text-[11px] text-ink-mute">
                      URI: {mfaDraft.otpauth_uri}
                    </p>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <Field label="Langkah 2 — Masukkan Kode 6 Digit" htmlFor="totp-code">
                        <Input
                          id="totp-code"
                          value={totpCode}
                          onChange={(e) => setTotpCode(e.target.value)}
                          placeholder="Contoh: 123456"
                          maxLength={6}
                        />
                      </Field>
                    </div>
                    <Button
                      type="button"
                      loading={confirmMfaMutation.isPending}
                      disabled={totpCode.trim().length < 6}
                      onClick={() => confirmMfaMutation.mutate()}
                    >
                      Konfirmasi & Aktifkan
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </Panel>

        {/* Kartu Passkey WebAuthn */}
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
                      onClick={() => deletePasskeyMutation.mutate(pk.id)}
                    >
                      Hapus
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Panel>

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
      </main>
    </div>
  );
}
