'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Info, KeyRound, RefreshCw } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Alert } from '@/components/ui/feedback';
import { CheckboxField, Field, Input, Select } from '@/components/ui/field';
import { Badge } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import {
  type IntegrationProviderCode,
  PROVIDER_CONFIG_SPECS,
  PROVIDER_OPTIONS,
} from './integrations.constants';
import type { IntegrationCredentialItem } from './integrations.types';

const EDIT_FORM_ID = 'credential-edit-drawer-form';

function resolveProviderCode(raw: string): IntegrationProviderCode {
  return (PROVIDER_OPTIONS as readonly string[]).includes(raw)
    ? (raw as IntegrationProviderCode)
    : 'ACCOUNTING';
}

export function CredentialEditDrawer({
  orgId,
  orgSlug,
  credential,
  onClose,
}: {
  orgId: string;
  orgSlug?: string;
  credential: IntegrationCredentialItem | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [label, setLabel] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [rotateSecret, setRotateSecret] = useState(false);
  const [configValues, setConfigValues] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [copiedCallback, setCopiedCallback] = useState(false);
  const [pendingRotatePayload, setPendingRotatePayload] = useState<{
    label: string;
    is_active: boolean;
    config: Record<string, unknown>;
  } | null>(null);

  const providerCode = resolveProviderCode(credential?.provider ?? 'ACCOUNTING');
  const specs = PROVIDER_CONFIG_SPECS[providerCode];
  const coolpayCallbackPath = orgSlug ? `/api/v1/webhooks/payments/coolpay/${orgSlug}` : null;

  async function handleCopyCoolpayCallback() {
    if (!coolpayCallbackPath) return;
    try {
      await navigator.clipboard.writeText(coolpayCallbackPath);
      setCopiedCallback(true);
      toast.success('URL Callback CoolPay berhasil disalin.');
      window.setTimeout(() => setCopiedCallback(false), 2000);
    } catch {
      toast.error('Gagal menyalin otomatis. Silakan salin path secara manual.');
    }
  }

  useEffect(() => {
    if (!credential) return;
    setLabel(credential.label);
    setIsActive(credential.is_active);
    setRotateSecret(false);
    const defaults: Record<string, string> = {};
    for (const s of PROVIDER_CONFIG_SPECS[resolveProviderCode(credential.provider)]) {
      defaults[s.key] = s.type === 'select' ? (s.options?.[0]?.value ?? '') : '';
    }
    setConfigValues(defaults);
    setFieldErrors({});
    setErrMsg(null);
    setPendingRotatePayload(null);
  }, [credential]);

  const updateMut = useMutation({
    mutationFn: (body: { label: string; is_active: boolean; config?: Record<string, unknown> }) =>
      apiRequest<IntegrationCredentialItem>(`/integrations/credentials/${credential!.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        body,
      }),
    onSuccess: async (_res, vars) => {
      setPendingRotatePayload(null);
      toast.success(
        vars.config
          ? 'Rahasia kredensial berhasil dirotasi ke versi kunci baru.'
          : 'Perubahan kunci integrasi berhasil disimpan.',
      );
      await qc.invalidateQueries({ queryKey: ['integration-credentials', orgId] });
      onClose();
    },
    onError: (err) => {
      setPendingRotatePayload(null);
      setErrMsg(describeApiError(err, 'Gagal memperbarui kunci integrasi.'));
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!credential) return;
    const errors: Record<string, string> = {};
    const trimmedLabel = label.trim();
    if (trimmedLabel.length < 2) {
      errors.label = 'Nama label minimal 2 karakter.';
    }

    let cleanedConfig: Record<string, unknown> | undefined;
    if (rotateSecret) {
      cleanedConfig = {};
      for (const spec of specs) {
        const rawVal = (configValues[spec.key] ?? '').trim();
        if (spec.required && rawVal.length === 0) {
          errors[spec.key] = `${spec.label} wajib diisi untuk rotasi rahasia.`;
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
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    if (rotateSecret && cleanedConfig) {
      setPendingRotatePayload({
        label: trimmedLabel,
        is_active: isActive,
        config: cleanedConfig,
      });
      return;
    }

    updateMut.mutate({ label: trimmedLabel, is_active: isActive });
  }

  return (
    <>
      <Drawer
        open={Boolean(credential)}
        onClose={() => {
          if (!updateMut.isPending) onClose();
        }}
        size="md"
        title="Ubah / Rotasi Kunci Integrasi"
        description={
          credential
            ? `${formatEnumLabel(credential.provider)} · Versi saat ini ${credential.key_version}`
            : undefined
        }
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={updateMut.isPending}
              onClick={onClose}
            >
              Batal
            </Button>
            <Button type="submit" form={EDIT_FORM_ID} loading={updateMut.isPending}>
              {rotateSecret ? 'Rotasi & Simpan' : 'Simpan Perubahan'}
            </Button>
          </>
        }
      >
        {credential && (
          <form id={EDIT_FORM_ID} noValidate onSubmit={handleSubmit} className="space-y-4">
            {errMsg && <Alert tone="danger">{errMsg}</Alert>}

            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-paper/55 px-3.5 py-2.5 text-xs">
              <KeyRound className="h-4 w-4 text-forest-700" aria-hidden="true" />
              <span className="font-medium text-ink">{formatEnumLabel(credential.provider)}</span>
              <Badge tone="forest">{credential.key_version}</Badge>
              <span className="text-ink-mute">
                {credential.rotated_at
                  ? `Terakhir rotasi ${new Date(credential.rotated_at).toLocaleDateString('id-ID')}`
                  : 'Belum pernah dirotasi'}
              </span>
            </div>

            <Field label="Nama label" error={fieldErrors.label} required>
              <Input
                value={label}
                hasError={Boolean(fieldErrors.label)}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Nama label kredensial"
              />
            </Field>

            {providerCode === 'COOLPAY' && coolpayCallbackPath && (
              <div className="space-y-2 rounded-xl border border-forest-200 bg-forest-50/45 p-3 text-xs text-forest-950">
                <div className="flex items-start gap-2">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
                  <p className="leading-relaxed text-ink-soft">
                    Path Callback CoolPay (tempel pada{' '}
                    <strong className="text-ink">Dashboard CoolPay › Integrasi › Callback</strong>):
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-white px-2.5 py-1.5">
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
              </div>
            )}

            <CheckboxField
              name="cred-edit-active"
              label="Kunci integrasi aktif"
              description="Nonaktifkan sementara jika kunci ini sedang tidak digunakan tanpa menghapusnya."
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />

            <div className="rounded-xl border border-line bg-paper/45 p-3.5">
              <CheckboxField
                name="cred-edit-rotate"
                label="Rotasi rahasia (ganti kunci / token baru)"
                description="Kunci lama tidak pernah ditampilkan ulang. Centang untuk mengganti rahasia dan menaikkan versi kunci secara atomik."
                checked={rotateSecret}
                onChange={(e) => {
                  setRotateSecret(e.target.checked);
                  setFieldErrors({});
                }}
              />

              {rotateSecret && (
                <div className="mt-4 space-y-3 border-t border-line pt-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-forest-800">
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Masukkan nilai rahasia baru</span>
                  </div>
                  {specs.map((spec) => (
                    <Field
                      key={spec.key}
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
                          onChange={(e) =>
                            setConfigValues((prev) => ({ ...prev, [spec.key]: e.target.value }))
                          }
                        />
                      )}
                    </Field>
                  ))}
                </div>
              )}
            </div>
          </form>
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(pendingRotatePayload)}
        tone="danger"
        title="Rotasi rahasia kunci integrasi?"
        description={`Rahasia lama pada "${credential?.label ?? ''}" akan langsung ditimpa dengan kunci baru dan versi kunci akan dinaikkan. Pastikan kunci baru sudah valid pada penyedia layanan.`}
        confirmLabel="Ya, rotasi sekarang"
        loading={updateMut.isPending}
        onCancel={() => setPendingRotatePayload(null)}
        onConfirm={() => pendingRotatePayload && updateMut.mutate(pendingRotatePayload)}
      />
    </>
  );
}
