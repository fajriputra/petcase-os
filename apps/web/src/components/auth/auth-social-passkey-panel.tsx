'use client';

import {
  browserSupportsWebAuthn,
  startAuthentication,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Fingerprint, Globe } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import {
  buildTrialQueryString,
  loadTrialIntent,
  saveTrialIntent,
  type TrialBillingInterval,
  type TrialPlanCode,
} from '@/lib/trial-intent';
import { toast } from '@/stores/toast.store';

export function AuthSocialPasskeyPanel({
  emailHint,
  accountType = 'business',
  showPasskey = true,
  planCode,
  billingInterval,
}: {
  emailHint?: string;
  accountType?: 'business' | 'pet_parent';
  showPasskey?: boolean;
  planCode?: TrialPlanCode;
  billingInterval?: TrialBillingInterval;
}) {
  const router = useRouter();
  const qc = useQueryClient();

  const googleMutation = useMutation({
    mutationFn: async () => {
      if (accountType === 'business' && (planCode || billingInterval)) {
        saveTrialIntent({ planCode, billingInterval });
      }
      const urlRes = (
        await apiRequest<{
          configured: boolean;
          authorization_url: string | null;
          sandbox_enabled: boolean;
        }>(`/auth/oauth/google/url?account_type=${accountType}`)
      ).data;

      if (urlRes.configured && urlRes.authorization_url) {
        window.location.href = urlRes.authorization_url;
        return null;
      }

      if (urlRes.sandbox_enabled) {
        const email =
          emailHint?.trim() ||
          (accountType === 'pet_parent'
            ? 'pawrent.google@petcare.local'
            : 'owner.google@petcare.local');
        const res = await apiRequest<{ user: { principal_type?: string } }>(
          '/auth/oauth/google/callback',
          {
            method: 'POST',
            body: {
              email,
              full_name:
                accountType === 'pet_parent' ? 'Pemilik Anabul Google' : 'Pemilik Bisnis Google',
              account_type: accountType,
              transport: 'COOKIE',
            },
          },
        );
        return res.data;
      }

      throw new Error('Integrasi Google OAuth belum dikonfigurasi pada server ini.');
    },
    onSuccess: (data) => {
      if (!data) return;
      qc.clear();
      toast.success('Berhasil masuk dengan akun Google.');
      if (data.user.principal_type === 'PORTAL_CUSTOMER') {
        router.replace('/portal');
      } else {
        const intent = loadTrialIntent();
        router.replace(`/select-org${buildTrialQueryString(intent)}`);
      }
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal masuk dengan Google.')),
  });

  const passkeyMutation = useMutation({
    mutationFn: async () => {
      const opts = (
        await apiRequest<{
          challenge: string;
          allow_credentials: Array<{ id: string }>;
          webauthn_options: PublicKeyCredentialRequestOptionsJSON;
        }>('/auth/passkeys/login/options', {
          method: 'POST',
          body: { email: emailHint?.trim() || undefined },
        })
      ).data;

      if (!browserSupportsWebAuthn()) {
        throw new Error('Peramban atau perangkat Anda belum mendukung Passkey WebAuthn.');
      }

      const assertion = await startAuthentication({
        optionsJSON: opts.webauthn_options,
      });

      const res = await apiRequest<{ user: { principal_type?: string } }>(
        '/auth/passkeys/login/verify',
        {
          method: 'POST',
          body: {
            credential_id: assertion.id,
            challenge: opts.challenge,
            assertion_response: assertion,
            transport: 'COOKIE',
          },
        },
      );
      return res.data;
    },
    onSuccess: (data) => {
      qc.clear();
      toast.success('Berhasil masuk dengan Passkey.');
      router.replace(data.user.principal_type === 'PORTAL_CUSTOMER' ? '/portal' : '/select-org');
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal masuk dengan Passkey.')),
  });

  return (
    <div className="mt-5 space-y-2.5">
      <div className="relative flex items-center py-1">
        <div className="flex-1 border-t border-line" />
        <span className="px-3 text-xs text-ink-mute">atau lanjutkan lebih cepat</span>
        <div className="flex-1 border-t border-line" />
      </div>
      <div className={cn('grid gap-2', showPasskey ? 'sm:grid-cols-2' : 'grid-cols-1')}>
        <Button
          type="button"
          variant="secondary"
          size="md"
          loading={googleMutation.isPending}
          iconLeft={<Globe className="h-4 w-4 text-forest-700" />}
          onClick={() => googleMutation.mutate()}
        >
          Lanjutkan dengan Google
        </Button>
        {showPasskey && (
          <Button
            type="button"
            variant="secondary"
            size="md"
            loading={passkeyMutation.isPending}
            iconLeft={<Fingerprint className="h-4 w-4 text-forest-700" />}
            onClick={() => passkeyMutation.mutate()}
          >
            Masuk dengan Passkey
          </Button>
        )}
      </div>
    </div>
  );
}
