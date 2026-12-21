import { z } from 'zod';

export const createCredentialSchema = z.object({
  provider: z.enum([
    'MIDTRANS',
    'XENDIT',
    'WHATSAPP_CLOUD',
    'SMTP',
    'ACCOUNTING',
    'CUSTOM_WHATSAPP',
  ]),
  label: z.string().trim().min(2, 'Label kredensial minimal 2 karakter').max(120),
  api_key: z.string().trim().min(4, 'Secret / API Key wajib diisi').max(500),
});

export const createWhatsappSchema = z.object({
  adapter_type: z.enum(['WHATSAPP_CLOUD_OFFICIAL', 'CUSTOM_WEBHOOK_GATEWAY']),
  phone_number_display: z.string().trim().min(6, 'Nomor WhatsApp wajib diisi').max(40),
  sender_identifier: z.string().trim().min(3, 'ID Pengirim / Phone Number ID wajib diisi').max(160),
  accept_opt_in_policy: z.boolean(),
});

export const createWebhookSchema = z.object({
  url: z
    .string()
    .trim()
    .url('Format URL tidak valid')
    .refine((u) => u.startsWith('https://'), 'URL webhook wajib menggunakan HTTPS'),
  events_csv: z.string().trim().min(3, 'Minimal 1 event webhook (pisahkan dengan koma)'),
});
