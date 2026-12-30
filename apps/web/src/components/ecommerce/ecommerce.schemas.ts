import { z } from 'zod';

function isPublicFqdnHostname(rawHostname: string): boolean {
  const host = rawHostname.trim().toLowerCase().replace(/\.+$/, '');
  if (!host) return false;
  if (host.startsWith('[') || host.endsWith(']') || host.includes(':')) {
    return false;
  }
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return false;
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
    return false;
  }
  if (!host.includes('.')) {
    return false;
  }
  const labels = host.split('.');
  if (labels.some((label) => !label || label.startsWith('-') || label.endsWith('-'))) {
    return false;
  }
  const tld = labels[labels.length - 1] ?? '';
  if (!/^[a-z]{2,}$/.test(tld) && !/^xn--[a-z0-9-]{2,}$/.test(tld)) {
    return false;
  }
  return true;
}

function isValidHttpUrl(val: string): boolean {
  if (!val) return true;
  if (/\s/.test(val)) return false;
  try {
    const parsed = new URL(val);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      isPublicFqdnHostname(parsed.hostname)
    );
  } catch {
    return false;
  }
}

const optionalSocialHandle = z
  .string()
  .trim()
  .refine((raw) => {
    if (!raw) return true;
    const stripped = raw.replace(/^@+/, '');
    return /^[A-Za-z0-9._]{1,80}$/.test(stripped);
  }, 'Username hanya boleh berisi huruf, angka, titik (.), atau garis bawah (_) tanpa spasi (maks. 80 karakter).')
  .default('');

export const storeProfileSchema = z
  .object({
    is_listed: z.boolean(),
    headline: z.string().trim().max(160, 'Maksimal 160 karakter.').default(''),
    description: z.string().trim().max(1200, 'Maksimal 1200 karakter.').default(''),
    accepts_online_booking: z.boolean().default(true),
    accepts_ecommerce: z.boolean().default(false),
    require_booking_deposit: z.boolean().default(false),
    booking_deposit_type: z.enum(['FIXED', 'PERCENTAGE']).default('FIXED'),
    booking_deposit_value: z.string().trim().default('0'),
    delivery_radius_km: z
      .string()
      .trim()
      .refine((v) => {
        if (v === '') return true;
        if (!/^\d+(\.\d{1,2})?$/.test(v)) return false;
        const n = Number(v);
        return Number.isFinite(n) && n >= 0.5 && n <= 100;
      }, 'Radius layanan kurir harus antara 0,5 hingga 100 km.')
      .default(''),
    base_shipping_fee: z
      .string()
      .trim()
      .refine((v) => {
        if (v === '') return true;
        if (!/^\d+(\.\d{1,4})?$/.test(v)) return false;
        const n = Number(v);
        return Number.isFinite(n) && n >= 0 && n <= 10_000_000;
      }, 'Ongkir dasar harus antara Rp 0 hingga Rp 10.000.000.')
      .default(''),
    video_url: z
      .string()
      .trim()
      .max(500, 'URL video maksimal 500 karakter.')
      .refine(
        isValidHttpUrl,
        'URL video harus berupa tautan http:// atau https:// dengan domain publik lengkap (bukan localhost atau alamat IP).',
      )
      .default(''),
    instagram_handle: optionalSocialHandle,
    tiktok_handle: optionalSocialHandle,
    website_url: z
      .string()
      .trim()
      .max(300, 'URL website maksimal 300 karakter.')
      .refine(
        isValidHttpUrl,
        'URL website harus berupa tautan http:// atau https:// dengan domain publik lengkap (bukan localhost atau alamat IP).',
      )
      .default(''),
    is_featured: z.boolean().default(false),
    featured_tagline: z.string().trim().max(120, 'Maksimal 120 karakter.').default(''),
    featured_until: z.string().trim().default(''),
  })
  .superRefine((val, ctx) => {
    const rawDp = val.booking_deposit_value.trim();
    if (val.require_booking_deposit) {
      if (!rawDp || !/^\d+(\.\d{1,4})?$/.test(rawDp)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['booking_deposit_value'],
          message: 'Masukkan nominal atau persentase DP yang valid.',
        });
        return;
      }
      const n = Number(rawDp);
      if (!Number.isFinite(n) || n <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['booking_deposit_value'],
          message: 'Nilai DP booking wajib lebih besar dari 0.',
        });
        return;
      }
      if (val.booking_deposit_type === 'PERCENTAGE' && (n < 1 || n > 100)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['booking_deposit_value'],
          message: 'Persentase DP booking harus antara 1% hingga 100%.',
        });
      }
      if (val.booking_deposit_type === 'FIXED' && n > 10_000_000) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['booking_deposit_value'],
          message: 'Nominal DP booking maksimal Rp 10.000.000.',
        });
      }
    } else if (rawDp !== '') {
      if (!/^\d+(\.\d{1,4})?$/.test(rawDp)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['booking_deposit_value'],
          message: 'Nilai DP booking harus berupa angka non-negatif yang valid.',
        });
        return;
      }
      const n = Number(rawDp);
      if (!Number.isFinite(n) || n < 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['booking_deposit_value'],
          message: 'Nilai DP booking tidak boleh negatif.',
        });
        return;
      }
      if (val.booking_deposit_type === 'PERCENTAGE' && n > 100) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['booking_deposit_value'],
          message: 'Persentase DP booking maksimal 100%.',
        });
      }
      if (val.booking_deposit_type === 'FIXED' && n > 10_000_000) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['booking_deposit_value'],
          message: 'Nominal DP booking maksimal Rp 10.000.000.',
        });
      }
    }
  });

export type StoreProfileValues = z.infer<typeof storeProfileSchema>;
