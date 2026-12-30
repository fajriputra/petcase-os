import { z } from 'zod';

/**
 * Skema validasi form (pesan galat dalam Bahasa Indonesia).
 * Batas panjang & format diselaraskan dengan DTO NestJS agar klien menolak lebih awal dengan pesan yang jelas;
 * server tetap menjadi sumber kebenaran otorisasi dan validasi akhir.
 */

const emailField = z
  .string()
  .trim()
  .min(1, 'Email wajib diisi.')
  .max(255, 'Email terlalu panjang (maksimal 255 karakter).')
  .email('Format email belum benar. Contoh: nama@klinik.id');

const phoneField = z
  .string()
  .trim()
  .refine(
    (value) => value === '' || /^\+?\d{8,15}$/.test(value.replace(/[\s-]/g, '')),
    'Nomor telepon harus 8–15 digit, boleh diawali tanda +.',
  );

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, 'Kata sandi wajib diisi.').max(128, 'Kata sandi terlalu panjang.'),
});
export type LoginValues = z.infer<typeof loginSchema>;

export const mfaSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'Kode wajib diisi.')
    .refine(
      (value) => /^\d{6}$/.test(value) || /^[A-Za-z0-9]{10}$/.test(value),
      'Masukkan 6 digit kode TOTP, atau 10 karakter kode pemulihan.',
    ),
});
export type MfaValues = z.infer<typeof mfaSchema>;

export const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Nama lengkap minimal 2 karakter.')
      .max(150, 'Nama lengkap maksimal 150 karakter.'),
    email: emailField,
    phone: phoneField,
    password: z
      .string()
      .min(8, 'Kata sandi minimal 8 karakter.')
      .max(128, 'Kata sandi maksimal 128 karakter.'),
    confirmPassword: z.string().min(1, 'Ulangi kata sandi Anda.'),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Kata sandi tidak sama.',
  });
export type RegisterValues = z.infer<typeof registerSchema>;

export const forgotPasswordSchema = z.object({
  email: emailField,
});
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Kata sandi baru minimal 8 karakter.')
      .max(128, 'Kata sandi maksimal 128 karakter.'),
    confirmPassword: z.string().min(1, 'Ulangi kata sandi baru Anda.'),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Kata sandi tidak sama.',
  });
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

export const BUSINESS_TYPE_VALUES = [
  'PETSHOP',
  'VETERINARY_PRACTICE',
  'VETERINARY_CLINIC',
  'ANIMAL_HOSPITAL',
  'MIXED',
] as const;

export const onboardingSchema = z.object({
  businessType: z.enum(BUSINESS_TYPE_VALUES, {
    errorMap: () => ({ message: 'Pilih salah satu tipe bisnis.' }),
  }),
  name: z
    .string()
    .trim()
    .min(2, 'Nama bisnis minimal 2 karakter.')
    .max(150, 'Nama bisnis maksimal 150 karakter.'),
  city: z
    .string()
    .trim()
    .min(2, 'Nama kota minimal 2 karakter.')
    .max(80, 'Nama kota maksimal 80 karakter.'),
  slug: z
    .string()
    .trim()
    .min(3, 'Alamat URL minimal 3 karakter.')
    .max(80, 'Alamat URL maksimal 80 karakter.')
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      'Gunakan huruf kecil, angka, dan tanda hubung (tanpa spasi atau tanda hubung di tepi).',
    ),
  countryCode: z.string().min(1, 'Pilih negara.'),
  timezone: z.string().min(1, 'Pilih zona waktu.'),
  currencyCode: z.string().min(1, 'Pilih mata uang.'),
  branchName: z
    .string()
    .trim()
    .min(2, 'Nama cabang minimal 2 karakter.')
    .max(150, 'Nama cabang maksimal 150 karakter.'),
});
export type OnboardingValues = z.infer<typeof onboardingSchema>;

/** Tebak negara, zona waktu, dan mata uang otomatis dari nama kota (dapat diubah di pengaturan lanjutan). */
export function inferRegionFromCity(cityRaw: string): {
  countryCode: 'ID' | 'SG' | 'MY';
  timezone: string;
  currencyCode: 'IDR' | 'SGD' | 'MYR';
  locale: 'id-ID' | 'en-SG' | 'ms-MY';
} {
  const c = cityRaw.trim().toLowerCase();
  if (/\b(singapore|singapura)\b/.test(c)) {
    return { countryCode: 'SG', timezone: 'Asia/Singapore', currencyCode: 'SGD', locale: 'en-SG' };
  }
  if (
    /\b(kuala lumpur|penang|johor|selangor|malaysia|melaka|ipoh|sabah|sarawak|kuching)\b/.test(c)
  ) {
    return {
      countryCode: 'MY',
      timezone: 'Asia/Kuala_Lumpur',
      currencyCode: 'MYR',
      locale: 'ms-MY',
    };
  }
  if (/\b(jayapura|ambon|sorong|manokwari|merauke|timika|ternate|papua|maluku)\b/.test(c)) {
    return { countryCode: 'ID', timezone: 'Asia/Jayapura', currencyCode: 'IDR', locale: 'id-ID' };
  }
  if (
    /\b(bali|denpasar|badung|ubud|gianyar|makassar|balikpapan|samarinda|banjarmasin|manado|mataram|lombok|kupang|palu|kendari|gorontalo|tarakan)\b/.test(
      c,
    )
  ) {
    return { countryCode: 'ID', timezone: 'Asia/Makassar', currencyCode: 'IDR', locale: 'id-ID' };
  }
  return { countryCode: 'ID', timezone: 'Asia/Jakarta', currencyCode: 'IDR', locale: 'id-ID' };
}

export const orgSettingsSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Nama bisnis minimal 2 karakter.')
      .max(150, 'Nama bisnis maksimal 150 karakter.'),
    timezone: z.string().trim().min(1, 'Pilih zona waktu.').optional(),
    locale: z.string().trim().min(1, 'Pilih bahasa / locale.').optional(),
    currencyCode: z.string().trim().min(1, 'Pilih mata uang.').optional(),
    blindStockOpname: z.boolean(),
    isTaxRegistered: z.boolean(),
    taxRegistrationNo: z.string().trim().max(64, 'Nomor registrasi pajak maksimal 64 karakter.'),
  })
  .superRefine((v, ctx) => {
    if (!v.isTaxRegistered) return;
    const trimmed = v.taxRegistrationNo.trim();
    if (trimmed.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['taxRegistrationNo'],
        message: 'Isi nomor registrasi pajak (NPWP / NIK) bila terdaftar PKP.',
      });
      return;
    }
    const stripped = trimmed.replace(/[\s.\-/]/g, '');
    if (!/^\d{15,16}$/.test(stripped)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['taxRegistrationNo'],
        message: 'NPWP / NIK harus terdiri dari 15 atau 16 digit angka.',
      });
    }
  });
export type OrgSettingsValues = z.infer<typeof orgSettingsSchema>;

export const branchCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Kode cabang minimal 2 karakter.')
    .max(32, 'Kode cabang maksimal 32 karakter.')
    .regex(
      /^[A-Z0-9_-]+$/,
      'Kode hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
    ),
  name: z
    .string()
    .trim()
    .min(2, 'Nama cabang minimal 2 karakter.')
    .max(150, 'Nama cabang maksimal 150 karakter.'),
  is24Hours: z.boolean(),
  isEmergencyReady: z.boolean(),
  isPrimary: z.boolean().optional(),
});
export type BranchCreateValues = z.infer<typeof branchCreateSchema>;

export const branchEditSchema = z.object({
  editName: z
    .string()
    .trim()
    .min(2, 'Nama cabang minimal 2 karakter.')
    .max(150, 'Nama cabang maksimal 150 karakter.'),
  editIs24Hours: z.boolean(),
  editIsEmergencyReady: z.boolean(),
  editIsActive: z.boolean(),
  editIsPrimary: z.boolean().optional(),
});
export type BranchEditValues = z.infer<typeof branchEditSchema>;

export const customRoleSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Kode peran minimal 2 karakter.')
    .max(64, 'Kode peran maksimal 64 karakter.')
    .regex(/^[A-Z0-9_]+$/, 'Kode peran hanya boleh huruf kapital, angka, dan garis bawah.'),
  name: z
    .string()
    .trim()
    .min(2, 'Nama peran minimal 2 karakter.')
    .max(120, 'Nama peran maksimal 120 karakter.'),
  description: z.string().trim().max(500, 'Deskripsi maksimal 500 karakter.'),
  permissionCodes: z
    .array(z.string())
    .min(1, 'Pilih minimal satu izin untuk peran kustom.')
    .max(150, 'Maksimal 150 izin.'),
});
export type CustomRoleValues = z.infer<typeof customRoleSchema>;

export const editRoleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Nama peran minimal 2 karakter.')
    .max(120, 'Nama peran maksimal 120 karakter.'),
  description: z.string().trim().max(500, 'Deskripsi maksimal 500 karakter.'),
  permissionCodes: z
    .array(z.string())
    .min(1, 'Pilih minimal satu hak akses untuk peran ini.')
    .max(150, 'Maksimal 150 hak akses per peran.'),
});
export type EditRoleValues = z.infer<typeof editRoleSchema>;

export const staffInviteSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Nama staf minimal 2 karakter.')
    .max(150, 'Nama staf maksimal 150 karakter.'),
  email: emailField,
  phone: z
    .string()
    .trim()
    .refine(
      (value) => value === '' || /^\d{6,20}$/.test(value.replace(/[\s\-+().]/g, '')),
      'Nomor telepon harus terdiri dari 6–20 digit angka.',
    )
    .optional(),
  branchScopeMode: z.enum(['EXPLICIT', 'ALL_BRANCHES'], {
    errorMap: () => ({ message: 'Pilih cakupan cabang.' }),
  }),
});
export type StaffInviteValues = z.infer<typeof staffInviteSchema>;

/** Turunkan slug URL dari nama bisnis (huruf kecil, tanda hubung, tanpa aksen). */
export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}
