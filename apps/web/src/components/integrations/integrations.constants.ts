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
  'BITESHIP',
  'ACCOUNTING',
  'CUSTOM_WHATSAPP',
] as const;

export type IntegrationProviderCode = (typeof PROVIDER_OPTIONS)[number];

export const PROVIDER_SELECT_OPTIONS: readonly SelectOption<IntegrationProviderCode>[] = [
  { value: 'MIDTRANS', label: 'Midtrans (Pembayaran)' },
  { value: 'XENDIT', label: 'Xendit (Pembayaran)' },
  { value: 'WHATSAPP_CLOUD', label: 'WhatsApp Cloud Resmi (Meta)' },
  { value: 'SMTP', label: 'Layanan Email (SMTP)' },
  { value: 'BITESHIP', label: 'Biteship (Pengiriman Kurir)' },
  { value: 'ACCOUNTING', label: 'Software Akuntansi' },
  { value: 'CUSTOM_WHATSAPP', label: 'Gateway WhatsApp Kustom' },
];

export interface ProviderFieldSpec {
  key: string;
  label: string;
  placeholder: string;
  type: 'text' | 'password' | 'select';
  required?: boolean;
  hint?: string;
  options?: readonly SelectOption<string>[];
}

export const PROVIDER_CONFIG_SPECS: Readonly<
  Record<IntegrationProviderCode, readonly ProviderFieldSpec[]>
> = {
  MIDTRANS: [
    {
      key: 'server_key',
      label: 'Server Key',
      placeholder: 'SB-Mid-server-... atau Mid-server-...',
      type: 'password',
      required: true,
    },
    {
      key: 'client_key',
      label: 'Client Key',
      placeholder: 'SB-Mid-client-... (opsional)',
      type: 'text',
    },
    {
      key: 'environment',
      label: 'Lingkungan',
      placeholder: 'Pilih lingkungan…',
      type: 'select',
      options: [
        { value: 'SANDBOX', label: 'Sandbox (Uji Coba)' },
        { value: 'PRODUCTION', label: 'Produksi (Live)' },
      ],
    },
  ],
  XENDIT: [
    {
      key: 'secret_key',
      label: 'Secret API Key',
      placeholder: 'xnd_development_... atau xnd_production_...',
      type: 'password',
      required: true,
    },
    {
      key: 'webhook_token',
      label: 'Callback Verification Token',
      placeholder: 'Token verifikasi webhook Xendit (opsional)',
      type: 'password',
    },
  ],
  WHATSAPP_CLOUD: [
    {
      key: 'access_token',
      label: 'Permanent Access Token (Meta)',
      placeholder: 'EAAG... (disimpan terenkripsi sebagai access_token)',
      type: 'password',
      required: true,
      hint: 'Token System User dari Meta Business Manager dengan izin whatsapp_business_messaging.',
    },
    {
      key: 'phone_number_id',
      label: 'Phone Number ID',
      placeholder: '109876543210987',
      type: 'text',
      required: true,
    },
    {
      key: 'waba_id',
      label: 'WhatsApp Business Account ID (WABA)',
      placeholder: 'Opsional',
      type: 'text',
    },
  ],
  SMTP: [
    { key: 'host', label: 'SMTP Host', placeholder: 'smtp.gmail.com', type: 'text', required: true },
    { key: 'port', label: 'SMTP Port', placeholder: '587', type: 'text', required: true },
    {
      key: 'username',
      label: 'Username / Email SMTP',
      placeholder: 'notifikasi@klinikanda.id',
      type: 'text',
      required: true,
    },
    {
      key: 'password',
      label: 'App Password / SMTP Password',
      placeholder: 'Kata sandi aplikasi SMTP',
      type: 'password',
      required: true,
    },
    {
      key: 'from_email',
      label: 'Alamat Pengirim (From)',
      placeholder: 'Klinik Hewan <no-reply@klinikanda.id>',
      type: 'text',
    },
  ],
  BITESHIP: [
    {
      key: 'api_key',
      label: 'Biteship API Key',
      placeholder: 'biteship_live.... atau biteship_test....',
      type: 'password',
      required: true,
    },
  ],
  ACCOUNTING: [
    {
      key: 'api_key',
      label: 'API Key / Access Token',
      placeholder: 'Masukkan kunci API akuntansi',
      type: 'password',
      required: true,
    },
    {
      key: 'base_url',
      label: 'Endpoint Base URL',
      placeholder: 'https://api.akuntansi-anda.id (opsional)',
      type: 'text',
    },
  ],
  CUSTOM_WHATSAPP: [
    {
      key: 'api_key',
      label: 'Gateway API Key',
      placeholder: 'API Key Evolution API / WAHA',
      type: 'password',
      required: true,
    },
    {
      key: 'gateway_url',
      label: 'URL Server Gateway',
      placeholder: 'https://wa-gateway.klinikanda.id (opsional)',
      type: 'text',
    },
  ],
};

export const WHATSAPP_ADAPTER_OPTIONS: readonly SelectOption<
  'WHATSAPP_CLOUD_OFFICIAL' | 'CUSTOM_WEBHOOK_GATEWAY'
>[] = [
  { value: 'WHATSAPP_CLOUD_OFFICIAL', label: 'WhatsApp Cloud Resmi (Meta)' },
  { value: 'CUSTOM_WEBHOOK_GATEWAY', label: 'Gateway Scan QR / Kustom (Evolution / WAHA)' },
];

export const NOTIFICATION_CHANNEL_OPTIONS: readonly SelectOption<string>[] = [
  { value: 'WHATSAPP', label: 'WhatsApp' },
  { value: 'EMAIL', label: 'Email' },
  { value: 'IN_APP', label: 'Notifikasi Aplikasi' },
  { value: 'SMS', label: 'SMS' },
  { value: 'PUSH', label: 'Push Mobile' },
];

export const TEMPLATE_VARIABLE_CHIPS = [
  { token: '{{customer_name}}', label: 'Nama Pelanggan' },
  { token: '{{pet_name}}', label: 'Nama Anabul' },
  { token: '{{branch_name}}', label: 'Nama Cabang' },
  { token: '{{appointment_time}}', label: 'Jadwal Kunjungan' },
  { token: '{{vaccine_name}}', label: 'Nama Vaksin' },
] as const;

export const REENGAGEMENT_SEGMENT_OPTIONS: readonly SelectOption<
  'INACTIVE' | 'VACCINE_DUE' | 'ALL'
>[] = [
  { value: 'INACTIVE', label: 'Pelanggan Tidak Aktif (Melebihi Ambang Hari)' },
  { value: 'VACCINE_DUE', label: 'Booster Vaksin Jatuh Tempo (≤ 7 Hari)' },
  { value: 'ALL', label: 'Semua Kandidat (Tidak Aktif + Booster Vaksin)' },
];

export const WIB_RUN_HOUR_OPTIONS: readonly SelectOption<string>[] = Array.from(
  { length: 13 },
  (_, idx) => {
    const hour = idx + 8;
    const label = `${String(hour).padStart(2, '0')}:00 WIB`;
    return { value: String(hour), label };
  },
);

export const QUIET_HOUR_OPTIONS: readonly SelectOption<string>[] = Array.from(
  { length: 24 },
  (_, hour) => ({
    value: String(hour),
    label: `${String(hour).padStart(2, '0')}:00 WIB`,
  }),
);
