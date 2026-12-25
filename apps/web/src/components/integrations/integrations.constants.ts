import type { SelectOption } from '@/components/ui/select.types';

export const INTEGRATIONS_TABS = [
  { id: 'credentials', label: 'Kunci Integrasi', permission: 'integration.credential.manage' },
  {
    id: 'whatsapp',
    label: 'WhatsApp Bisnis',
    permission: 'integration.whatsapp.manage',
    entitlement: 'module.whatsapp',
  },
  {
    id: 'webhooks',
    label: 'Notifikasi Sistem',
    permission: 'integration.webhook.manage',
    entitlement: 'module.webhooks',
  },
] as const;

export type IntegrationsTabId = (typeof INTEGRATIONS_TABS)[number]['id'];

export const PROVIDER_OPTIONS = [
  'MIDTRANS',
  'XENDIT',
  'WHATSAPP_CLOUD',
  'SMTP',
  'ACCOUNTING',
  'CUSTOM_WHATSAPP',
] as const;

export const PROVIDER_SELECT_OPTIONS: readonly SelectOption<(typeof PROVIDER_OPTIONS)[number]>[] = [
  { value: 'MIDTRANS', label: 'Midtrans (Pembayaran)' },
  { value: 'XENDIT', label: 'Xendit (Pembayaran)' },
  { value: 'WHATSAPP_CLOUD', label: 'WhatsApp Bisnis Resmi' },
  { value: 'SMTP', label: 'Layanan Email' },
  { value: 'ACCOUNTING', label: 'Software Akuntansi' },
  { value: 'CUSTOM_WHATSAPP', label: 'Layanan WhatsApp Kustom' },
];

export const WHATSAPP_ADAPTER_OPTIONS: readonly SelectOption<
  'WHATSAPP_CLOUD_OFFICIAL' | 'CUSTOM_WEBHOOK_GATEWAY'
>[] = [
  { value: 'WHATSAPP_CLOUD_OFFICIAL', label: 'WhatsApp Resmi (Rekomendasi)' },
  { value: 'CUSTOM_WEBHOOK_GATEWAY', label: 'Layanan WhatsApp Kustom' },
];

export const REENGAGEMENT_SEGMENT_OPTIONS: readonly SelectOption<string>[] = [
  { value: 'INACTIVE_30D', label: 'Belum Berkunjung > 30 Hari' },
  { value: 'VACCINE_DUE_7D', label: 'Booster Vaksin Jatuh Tempo <= 7 Hari' },
];
