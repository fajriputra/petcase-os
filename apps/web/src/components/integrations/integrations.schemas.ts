import { z } from 'zod';

const PHONE_COMPACT_REGEX = /^\+?[0-9]{9,15}$/;

export const createCredentialSchema = z.object({
  provider: z.enum([
    'MIDTRANS',
    'XENDIT',
    'WHATSAPP_CLOUD',
    'SMTP',
    'BITESHIP',
    'ACCOUNTING',
    'CUSTOM_WHATSAPP',
  ]),
  label: z.string().trim().min(2, 'Label kredensial minimal 2 karakter').max(120),
  api_key: z.string().trim().min(4, 'Secret / API Key wajib diisi').max(500),
});

export const createWhatsappSchema = z.object({
  adapter_type: z.enum(['WHATSAPP_CLOUD_OFFICIAL', 'CUSTOM_WEBHOOK_GATEWAY']),
  branch_id: z.string().default(''),
  credential_id: z.string().default(''),
  phone_number_display: z
    .string()
    .trim()
    .min(9, 'Nomor WhatsApp minimal 9 digit')
    .max(40)
    .refine(
      (v) => PHONE_COMPACT_REGEX.test(v.replace(/[\s().-]/g, '')),
      'Gunakan format nomor Indonesia (08xxx) atau E.164 (+628xxx).',
    ),
  sender_identifier: z.string().trim().min(3, 'ID Pengirim / Phone Number ID wajib diisi').max(160),
  accept_opt_in_policy: z
    .boolean()
    .refine((v) => v === true, 'Anda wajib menyetujui kebijakan opt-in & privasi rekam medis.'),
});

export const createWebhookSchema = z.object({
  url: z
    .string()
    .trim()
    .url('Format URL tidak valid')
    .refine((u) => u.startsWith('https://'), 'URL webhook wajib menggunakan HTTPS'),
  events_csv: z.string().trim().min(1, 'Minimal 1 event webhook wajib dipilih'),
});
