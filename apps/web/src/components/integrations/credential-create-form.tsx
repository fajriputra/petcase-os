'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Info, Lock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import {
  type IntegrationProviderCode,
  PROVIDER_CONFIG_SPECS,
  PROVIDER_SELECT_OPTIONS,
} from './integrations.constants';

function buildDefaultConfig(provider: IntegrationProviderCode): Record<string, string> {
  const specs = PROVIDER_CONFIG_SPECS[provider];
  const initial: Record<string, string> = {};
  for (const field of specs) {
    initial[field.key] = field.type === 'select' ? (field.options?.[0]?.value ?? '') : '';
  }
  return initial;
}

export function CredentialCreateForm({
  orgId,
  orgSlug,
  embedded = false,
  formId,
  hideFooter = false,
  onSubmittingChange,
  onSuccess,
  onCancel,
}: {
  orgId: string;
  orgSlug: string;
  embedded?: boolean;
  formId?: string;
  hideFooter?: boolean;
  onSubmittingChange?: (submitting: boolean) => void;
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const backHref = `/org/${orgSlug}/settings/integrations/credentials`;
  const [provider, setProvider] = useState<IntegrationProviderCode>('COOLPAY');
  const [label, setLabel] = useState('');
  const [configValues, setConfigValues] = useState<Record<string, string>>(() =>
    buildDefaultConfig('COOLPAY'),
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [copiedCallback, setCopiedCallback] = useState(false);

  const specs = PROVIDER_CONFIG_SPECS[provider];
  const coolpayCallbackPath = `/api/v1/webhooks/payments/coolpay/${orgSlug}`;

  async function handleCopyCoolpayCallback() {
    try {
      await navigator.clipboard.writeText(coolpayCallbackPath);
      setCopiedCallback(true);
      toast.success('URL Callback CoolPay berhasil disalin.');
      window.setTimeout(() => setCopiedCallback(false), 2000);
    } catch {
      toast.error('Gagal menyalin otomatis. Silakan salin path secara manual.');
    }
  }

  const createMut = useMutation({
    mutationFn: async (payload: {
      provider: IntegrationProviderCode;
      label: string;
      config: Record<string, unknown>;
    }) => {
      await apiRequest('/integrations/credentials', {
        method: 'POST',
        organizationId: orgId,
        body: payload,
      });
    },
    onSuccess: async () => {
      setErrMsg(null);
      toast.success('Kunci integrasi berhasil disimpan terenkripsi (AES-256-GCM).');
      await qc.invalidateQueries({ queryKey: ['integration-credentials', orgId] });
      if (onSuccess) {
        onSuccess();
      } else {
        router.push(backHref);
      }
    },
    onError: (e: unknown) => setErrMsg(describeApiError(e, 'Gagal menyimpan kunci integrasi.')),
  });

  useEffect(() => {
    onSubmittingChange?.(createMut.isPending);
    return () => onSubmittingChange?.(false);
  }, [createMut.isPending, onSubmittingChange]);

  function handleProviderChange(next: IntegrationProviderCode) {
    setProvider(next);
    setConfigValues(buildDefaultConfig(next));
    setFieldErrors({});
    setErrMsg(null);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const errors: Record<string, string> = {};
    const trimmedLabel = label.trim();
    if (trimmedLabel.length < 2) {
      errors.label = 'Nama label minimal 2 karakter.';
    }

    const cleanedConfig: Record<string, unknown> = {};
    for (const spec of specs) {
      const rawVal = (configValues[spec.key] ?? '').trim();
      if (spec.required && rawVal.length === 0) {
        errors[spec.key] = `${spec.label} wajib diisi.`;
      } else if (rawVal.length > 0) {
        if (spec.key === 'port') {
          const portNum = Number(rawVal);
          if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
            errors[spec.key] = 'Port SMTP harus angka antara 1–65535.';
          } else {
            cleanedConfig[spec.key] = portNum;
          }
        } else {
          cleanedConfig[spec.key] = rawVal;
        }
      }
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    createMut.mutate({
      provider,
      label: trimmedLabel,
      config: cleanedConfig,
    });
  }

  const formBody = (
    <form id={formId} noValidate className="space-y-4" onSubmit={handleSubmit}>
      {errMsg && <Alert tone="danger">{errMsg}</Alert>}

      <Field label="Penyedia layanan" required>
        <Select
          placeholder="Pilih layanan…"
          value={provider}
          options={PROVIDER_SELECT_OPTIONS}
          onChange={(e) => handleProviderChange(e.target.value as IntegrationProviderCode)}
        />
      </Field>

      <Field label="Nama label" error={fieldErrors.label} required>
        <Input
          value={label}
          hasError={Boolean(fieldErrors.label)}
          onChange={(e) => {
            setLabel(e.target.value);
            if (fieldErrors.label) setFieldErrors((p) => ({ ...p, label: '' }));
          }}
          placeholder={
            provider === 'WHATSAPP_CLOUD'
              ? 'WhatsApp Resmi Cabang Pusat'
              : provider === 'BITESHIP'
                ? 'Biteship Pengiriman Toko'
                : `${PROVIDER_SELECT_OPTIONS.find((o) => o.value === provider)?.label.split(' ')[0] ?? 'Kunci'} Utama`
          }
        />
      </Field>

      <div className="space-y-3 rounded-xl border border-line bg-paper/45 p-3.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-forest-800">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Parameter Rahasia (Terenkripsi AES-256-GCM)</span>
        </div>

        {specs.map((spec) => (
          <Field
            key={`${provider}-${spec.key}`}
            label={spec.label}
            required={spec.required}
            hint={spec.hint}
            error={fieldErrors[spec.key]}
          >
            {spec.type === 'select' && spec.options ? (
              <Select
                value={configValues[spec.key] ?? ''}
                options={spec.options}
                onChange={(e) =>
                  setConfigValues((prev) => ({ ...prev, [spec.key]: e.target.value }))
                }
              />
            ) : (
              <Input
                type={spec.type}
                placeholder={spec.placeholder}
                value={configValues[spec.key] ?? ''}
                hasError={Boolean(fieldErrors[spec.key])}
                onChange={(e) => {
                  setConfigValues((prev) => ({ ...prev, [spec.key]: e.target.value }));
                  if (fieldErrors[spec.key]) setFieldErrors((p) => ({ ...p, [spec.key]: '' }));
                }}
              />
            )}
          </Field>
        ))}
      </div>

      {provider === 'COOLPAY' && (
        <div className="space-y-2.5 rounded-xl border border-forest-200 bg-forest-50/45 p-3.5 text-xs text-forest-950">
          <div className="flex items-start gap-2">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
            <div className="space-y-1 leading-relaxed">
              <p className="font-semibold text-ink">
                URL Callback CoolPay (Pelunasan Otomatis POS &amp; Toko Online)
              </p>
              <p className="text-ink-soft">
                Daftarkan path callback berikut di{' '}
                <strong className="text-ink">Dashboard CoolPay › Integrasi › Callback</strong>{' '}
                (tambahkan domain API Pawsnora di depannya):
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-white px-3 py-2">
            <code className="break-all font-mono text-[11px] font-semibold text-ink select-all">
              {coolpayCallbackPath}
            </code>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              iconLeft={
                copiedCallback ? (
                  <Check className="h-3.5 w-3.5 text-forest-700" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )
              }
              onClick={() => void handleCopyCoolpayCallback()}
            >
              {copiedCallback ? 'Tersalin' : 'Salin'}
            </Button>
          </div>
          <p className="leading-relaxed text-[11px] text-ink-soft">
            <strong>Opsional:</strong> Tanpa akun CoolPay, cabang Anda tetap dapat menggunakan{' '}
            <strong>QRIS Statis Cabang</strong> (atur di menu{' '}
            <strong>Pengaturan › Cabang</strong>) dan <strong>Bayar di Lokasi</strong>.
          </p>
        </div>
      )}

      {!hideFooter && (
        <FormPageActions
          cancelHref={backHref}
          onCancel={onCancel}
          submitLabel="Simpan kunci"
          loading={createMut.isPending}
        />
      )}
    </form>
  );

  if (embedded) return formBody;

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke integrasi"
      title="Simpan kunci integrasi"
      description="Kunci akses layanan pihak ketiga disimpan terenkripsi dan tidak pernah ditampilkan ulang."
    >
      {formBody}
    </FormPageLayout>
  );
}
