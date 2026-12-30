import { z } from 'zod';
import type { LoyaltyTierConfig } from './finance.types';

export function getTodayWibDate(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export const openCashSessionSchema = z.object({
  opening_balance: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,4})?$/, 'Modal awal harus angka valid.'),
});

export type OpenCashSessionValues = z.infer<typeof openCashSessionSchema>;

export const createExpenseSchema = z.object({
  category: z.string().trim().min(2, 'Kategori minimal 2 karakter.').max(80),
  description: z.string().trim().min(3, 'Deskripsi minimal 3 karakter.').max(500),
  amount: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,4})?$/, 'Nominal harus angka valid.')
    .refine((v) => Number(v) > 0, 'Nominal biaya harus lebih besar dari 0.'),
  incurred_date: z
    .string()
    .trim()
    .optional()
    .refine((v) => {
      if (!v) return true;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
      return v <= getTodayWibDate();
    }, 'Tanggal biaya tidak boleh melebihi hari ini.'),
  vendor_name: z.string().trim().max(160).optional(),
});

export type CreateExpenseValues = z.input<typeof createExpenseSchema>;

export const createVoucherSchema = z
  .object({
    code: z
      .string()
      .trim()
      .regex(
        /^[A-Za-z0-9_-]{3,40}$/,
        'Kode voucher 3–40 karakter tanpa spasi (huruf, angka, tanda hubung, atau garis bawah).',
      ),
    name: z.string().trim().min(2, 'Nama promo wajib diisi.').max(160),
    branch_id: z.string().optional().default(''),
    discount_type: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
    discount_value: z
      .string()
      .trim()
      .regex(/^\d+(\.\d{1,4})?$/, 'Nilai diskon harus angka valid.')
      .refine((v) => Number(v) > 0, 'Nilai diskon harus lebih besar dari 0.'),
    max_discount_amount: z
      .string()
      .trim()
      .regex(/^(\d+(\.\d{1,4})?)?$/, 'Maksimal potongan harus angka valid.')
      .optional()
      .default(''),
    min_order_amount: z
      .string()
      .trim()
      .regex(/^(\d+(\.\d{1,4})?)?$/, 'Belanja minimum harus angka valid.')
      .optional()
      .default(''),
    usage_limit_total: z
      .string()
      .trim()
      .regex(/^(\d+)?$/, 'Kuota total harus angka bulat.')
      .optional()
      .default(''),
    usage_limit_per_customer: z
      .string()
      .trim()
      .regex(/^(\d+)?$/, 'Kuota per pelanggan harus angka bulat.')
      .optional()
      .default(''),
    starts_at: z.string().min(1, 'Tanggal mulai wajib diisi.'),
    ends_at: z.string().min(1, 'Tanggal berakhir wajib diisi.'),
    is_active: z.boolean().optional().default(true),
  })
  .superRefine((data, ctx) => {
    const discVal = Number(data.discount_value);
    if (data.discount_type === 'PERCENTAGE' && Number.isFinite(discVal) && discVal > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discount_value'],
        message: 'Persentase diskon tidak boleh melebihi 100%.',
      });
    }
    if (data.max_discount_amount && Number(data.max_discount_amount) <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['max_discount_amount'],
        message: 'Maksimal potongan harus lebih besar dari 0.',
      });
    }
    if (data.usage_limit_total && Number(data.usage_limit_total) < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['usage_limit_total'],
        message: 'Kuota total minimal 1.',
      });
    }
    if (data.usage_limit_per_customer && Number(data.usage_limit_per_customer) < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['usage_limit_per_customer'],
        message: 'Batas per pelanggan minimal 1.',
      });
    }
    if (
      data.usage_limit_total &&
      data.usage_limit_per_customer &&
      Number(data.usage_limit_per_customer) > Number(data.usage_limit_total)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['usage_limit_per_customer'],
        message: 'Batas per pelanggan tidak boleh melebihi kuota total.',
      });
    }
    if (data.starts_at && data.ends_at && data.ends_at < data.starts_at) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ends_at'],
        message: 'Tanggal berakhir tidak boleh lebih awal dari tanggal mulai.',
      });
    }
  });

export type CreateVoucherValues = z.input<typeof createVoucherSchema>;

export interface LoyaltyProgramDraftInput {
  name: string;
  points_per_currency_unit: string;
  currency_unit_amount: string;
  point_redemption_value: string;
  is_active: boolean;
  tiers: LoyaltyTierConfig[];
}

export function validateLoyaltyProgramDraft(
  draft: LoyaltyProgramDraftInput,
): { fieldErrors: Record<string, string>; tierError: string | null } {
  const fieldErrors: Record<string, string> = {};
  const trimmedName = draft.name.trim();
  if (trimmedName.length < 2 || trimmedName.length > 160) {
    fieldErrors.name = 'Nama program harus 2 hingga 160 karakter.';
  }
  const pts = Number(draft.points_per_currency_unit);
  if (!Number.isFinite(pts) || pts <= 0) {
    fieldErrors.points_per_currency_unit = 'Poin diperoleh harus lebih besar dari 0.';
  }
  const unitAmt = Number(draft.currency_unit_amount);
  if (!Number.isFinite(unitAmt) || unitAmt <= 0) {
    fieldErrors.currency_unit_amount = 'Nominal belanja per satuan harus lebih besar dari 0.';
  }
  const redeemVal = Number(draft.point_redemption_value);
  if (!Number.isFinite(redeemVal) || redeemVal <= 0) {
    fieldErrors.point_redemption_value = 'Nilai tukar 1 poin harus lebih besar dari 0.';
  }

  let tierError: string | null = null;
  if (draft.tiers.length === 0) {
    tierError = 'Minimal harus ada 1 tingkatan level member.';
  } else {
    const seenCodes = new Set<string>();
    for (let i = 0; i < draft.tiers.length; i++) {
      const t = draft.tiers[i]!;
      const code = t.code.trim();
      const tierName = t.name.trim();
      if (code.length < 2 || code.length > 40) {
        tierError = `Kode level #${i + 1} harus 2–40 karakter.`;
        break;
      }
      const upper = code.toUpperCase();
      if (seenCodes.has(upper)) {
        tierError = `Kode level "${code}" duplikat.`;
        break;
      }
      seenCodes.add(upper);
      if (tierName.length < 2 || tierName.length > 80) {
        tierError = `Nama level "${code}" harus 2–80 karakter.`;
        break;
      }
      if (!Number.isInteger(t.min_points) || t.min_points < 0) {
        tierError = `Minimum poin level "${tierName}" harus bilangan bulat >= 0.`;
        break;
      }
      if (!Number.isInteger(t.discount_percent) || t.discount_percent < 0 || t.discount_percent > 50) {
        tierError = `Diskon level "${tierName}" harus bilangan bulat 0%–50%.`;
        break;
      }
      if (i === 0 && t.min_points !== 0) {
        tierError = 'Level dasar pertama wajib memiliki minimum poin 0.';
        break;
      }
      if (i > 0 && t.min_points <= draft.tiers[i - 1]!.min_points) {
        tierError =
          'Batas minimum poin antar level harus unik dan berurutan naik (mis. 0, 100, 300, 750).';
        break;
      }
    }
  }

  return { fieldErrors, tierError };
}
