import { z } from 'zod';

const booleanFromEnv = z.union([z.boolean(), z.string()]).transform((value) => {
  if (typeof value === 'boolean') return value;
  return value.toLowerCase() === 'true' || value === '1';
});

const optionalNonEmptyString = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.string().min(1).optional(),
);

const optionalUrl = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.string().url().optional(),
);

export const ApiEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_VERSION: z.string().min(1).default('0.1.0'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  API_HOST: z.string().min(1).default('0.0.0.0'),
  CORS_ORIGINS: z.string().min(1).default('http://localhost:3000'),
  WEB_BASE_URL: z.string().url().default('http://localhost:3000'),
  APP_PUBLIC_URL: optionalUrl,

  // Email transaksional (Mailpit untuk pengembangan lokal; ganti ke SMTP penyedia di produksi)
  SMTP_HOST: z.string().min(1).default('localhost'),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  SMTP_SECURE: booleanFromEnv.default(false),
  SMTP_USER: optionalNonEmptyString,
  SMTP_PASSWORD: optionalNonEmptyString,
  MAIL_FROM: z.string().min(3).default('Pawsnora <no-reply@pawsnora.com>'),

  DATABASE_URL: z.string().url('DATABASE_URL wajib berupa URL PostgreSQL yang valid'),
  DIRECT_DATABASE_URL: optionalUrl,

  REDIS_BULLMQ_URL: z.string().url('REDIS_BULLMQ_URL wajib berupa URL Redis yang valid'),
  REDIS_CACHE_URL: z.string().url('REDIS_CACHE_URL wajib berupa URL Redis yang valid'),

  STORAGE_PROVIDER: z
    .enum(['CLOUDFLARE_R2', 'MINIO_LOCAL', 'AWS_S3_JAKARTA', 'AWS_S3'])
    .default('CLOUDFLARE_R2'),
  STORAGE_BUCKET: z.string().min(1).default('petcare-os-private'),
  STORAGE_REGION: z.string().min(1).default('auto'),
  STORAGE_ENDPOINT: z.string().url('STORAGE_ENDPOINT wajib berupa URL S3/R2 yang valid'),
  STORAGE_ACCESS_KEY_ID: z.string().min(1),
  STORAGE_SECRET_ACCESS_KEY: z.string().min(1),
  STORAGE_FORCE_PATH_STYLE: booleanFromEnv.default(false),

  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET minimal 32 karakter'),
  CREDENTIAL_ENCRYPTION_KEY_BASE64: z
    .string()
    .min(32, 'CREDENTIAL_ENCRYPTION_KEY_BASE64 wajib kunci AES-256 base64 yang valid'),
  COOKIE_SECURE: booleanFromEnv.optional(),

  // Payment Gateway Platform SaaS (CoolPay — otomatis aktif ke API CoolPay bila COOLPAY_API_KEY terisi)
  COOLPAY_API_KEY: optionalNonEmptyString,
  COOLPAY_WEBHOOK_SECRET: optionalNonEmptyString,
  COOLPAY_BASE_URL: optionalUrl,
  COOLPAY_ENABLED_METHODS: optionalNonEmptyString,
  PAYMENT_WEBHOOK_SECRET: optionalNonEmptyString,
  ALLOW_DIRECT_PLAN_CHANGE: booleanFromEnv.default(false),

  // Pemilik SaaS / Platform Admin kanonis (dipromosikan/dibuat aman lewat seed & skrip)
  PLATFORM_ADMIN_EMAIL: z.string().email().default('hellopawsnora@gmail.com'),
  PLATFORM_ADMIN_PASSWORD: optionalNonEmptyString,
  ADMIN_WHATSAPP_NUMBER: optionalNonEmptyString,

  // Google OAuth 2.0 (otomatis LIVE bila CLIENT_ID & CLIENT_SECRET terisi)
  GOOGLE_CLIENT_ID: optionalNonEmptyString,
  GOOGLE_CLIENT_SECRET: optionalNonEmptyString,
  GOOGLE_REDIRECT_URI: optionalUrl,
  // Tahap 2: aktifkan setelah verifikasi Sensitive Scope `calendar.events` di Google Cloud disetujui
  GOOGLE_CALENDAR_SYNC_ENABLED: booleanFromEnv.default(false),
  GOOGLE_CALENDAR_REDIRECT_URI: optionalUrl,

  // Passkey / WebAuthn (otomatis menggunakan domain produksi bila diisi)
  WEBAUTHN_RP_ID: optionalNonEmptyString,
  WEBAUTHN_RP_NAME: z.string().min(1).default('Pawsnora'),
  WEBAUTHN_ORIGIN: optionalUrl,

  // WhatsApp Cloud API Fallback Level Platform (opsional; tenant bisa atur WA masing-masing di UI)
  WHATSAPP_CLOUD_ACCESS_TOKEN: optionalNonEmptyString,
  WHATSAPP_PHONE_NUMBER_ID: optionalNonEmptyString,

  // Kurir Live Biteship (otomatis LIVE bila BITESHIP_API_KEY terisi; fallback formula tarif lokal)
  BITESHIP_API_KEY: optionalNonEmptyString,
  BITESHIP_WEBHOOK_SECRET: optionalNonEmptyString,
  // Daftar kurir terpasang di akun Biteship (pisahkan koma, mis. gojek,grab,sicepat)
  BITESHIP_ENABLED_COURIERS: optionalNonEmptyString,

  // Google Places API (New) untuk sinkronisasi Google Reviews per cabang (otomatis LIVE bila terisi)
  GOOGLE_PLACES_API_KEY: optionalNonEmptyString,

  // MapTiler Geocoding Autocomplete (opsional — fallback otomatis ke Photon & Nominatim OSM)
  MAPTILER_API_KEY: optionalNonEmptyString,

  // Pemindai Antivirus ClamAV TCP INSTREAM (opsional — aktifkan via docker compose --profile security up -d)
  CLAMAV_HOST: optionalNonEmptyString,
  CLAMAV_PORT: z.coerce.number().int().min(1).max(65535).default(3310),

  // Gateway WA Scan QR (WAHA / Evolution API compatible — otomatis LIVE bila URL terisi)
  WHATSAPP_QR_GATEWAY_URL: optionalUrl,
  WHATSAPP_QR_GATEWAY_API_KEY: optionalNonEmptyString,

  // Asisten AI Klinis & Admin Terkendali (Google Gemini API — opsional)
  GEMINI_API_KEY: optionalNonEmptyString,
  GEMINI_MODEL: z.string().min(1).default('gemini-2.5-flash'),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(12000),

  // Push Notification Mobile (Expo Push API — opsional; token EAS untuk keamanan tinggi)
  EXPO_ACCESS_TOKEN: optionalNonEmptyString,
  EXPO_PUSH_DISABLED: booleanFromEnv.default(false),

  // QR Check-In Walk-In Universal Pemilik Anabul (masa berlaku token QR dalam detik, default 10 menit)
  QR_CHECKIN_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(600),
});

export type ApiEnv = z.infer<typeof ApiEnvSchema>;

export function parseApiEnv(raw: Record<string, unknown>): ApiEnv {
  const result = ApiEnvSchema.safeParse(raw);
  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Validasi environment API gagal: ${formatted}`);
  }
  return result.data;
}
