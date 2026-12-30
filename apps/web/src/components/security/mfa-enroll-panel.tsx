'use client';

import { Button } from '@/components/ui/button';
import { CodeInput, Field } from '@/components/ui/field';
import { QrCodeImage } from '@/components/ui/qr-code-image';
import type { MfaEnrollPanelProps } from './security.types';

export function MfaEnrollPanel({
  draft,
  totpCode,
  confirming,
  onCodeChange,
  onConfirm,
}: MfaEnrollPanelProps) {
  return (
    <div className="space-y-4 rounded-xl border border-forest-700/25 bg-forest-50/45 p-5">
      <div className="grid gap-5 md:grid-cols-[210px_minmax(0,1fr)] md:items-center">
        <div className="flex flex-col items-center rounded-xl border border-line bg-white p-3">
          <QrCodeImage value={draft.otpauth_uri} size={184} alt="QR Code Autentikator MFA TOTP" />
          <span className="mt-2 text-center text-[11px] text-ink-mute">
            Pindai via Google Authenticator / Authy
          </span>
        </div>

        <div className="space-y-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-forest-800">
              Langkah 1 — Pindai QR Code atau Salin Kunci Manual
            </p>
            <p className="mt-2 rounded-lg border border-line bg-white px-3 py-2 font-mono text-sm font-semibold text-ink select-all">
              {draft.secret}
            </p>
            <p className="mt-1.5 break-all font-mono text-[11px] text-ink-mute">
              URI: {draft.otpauth_uri}
            </p>
          </div>

          {draft.recovery_codes && draft.recovery_codes.length > 0 && (
            <div className="rounded-lg border border-amber-300/70 bg-amber-50/70 p-3">
              <p className="text-xs font-semibold text-amber-950">
                Simpan Kode Pemulihan Darurat (hanya tampil sekali):
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5 font-mono text-[11px] text-amber-950">
                {draft.recovery_codes.map((rc) => (
                  <span key={rc} className="rounded bg-white px-2 py-0.5 select-all">
                    {rc}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Field label="Langkah 2 — Masukkan Kode 6 Digit" htmlFor="totp-code">
            <CodeInput
              mode="otp"
              id="totp-code"
              autoComplete="one-time-code"
              value={totpCode}
              onValueChange={onCodeChange}
              placeholder="Contoh: 123456"
              className="placeholder:tracking-normal"
            />
          </Field>
        </div>
        <Button
          type="button"
          loading={confirming}
          disabled={totpCode.trim().length < 6}
          onClick={onConfirm}
        >
          Konfirmasi &amp; Aktifkan
        </Button>
      </div>
    </div>
  );
}
