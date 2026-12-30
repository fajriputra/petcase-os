import { z } from 'zod';
import { parseScaledMoney } from './accounting.utils';

export const MANUAL_COA_CODE_REGEX = /^[1-5]\d{2,5}(\.\d{1,3})?$/;
export const TAX_PERIOD_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
export const NPWP_DIGITS_REGEX = /^\d{15,16}$/;
export const NSFP_FORMAT_REGEX = /^(\d{3}\.\d{3}-\d{2}\.\d{8}|\d{16})$/;
export const DECIMAL_MONEY_REGEX = /^\d+(\.\d{1,4})?$/;

export const coaCreateSchema = z.object({
  account_type: z.enum(['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE']),
  code: z
    .string()
    .trim()
    .refine(
      (val) => val === '' || MANUAL_COA_CODE_REGEX.test(val),
      'Kode akun harus 3–6 digit diawali 1–5 (opsional sub-akun .xxx), mis. 5202.',
    ),
  name: z
    .string()
    .trim()
    .min(2, 'Nama akun wajib diisi minimal 2 karakter.')
    .max(160, 'Nama akun maksimal 160 karakter.'),
});

export const coaUpdateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Nama akun wajib diisi minimal 2 karakter.')
    .max(160, 'Nama akun maksimal 160 karakter.'),
  is_active: z.boolean(),
});

export const journalLineDraftSchema = z.object({
  account_id: z.string().min(1, 'Akun COA wajib dipilih.'),
  debit: z.string().trim(),
  credit: z.string().trim(),
  memo: z.string().max(500, 'Memo maksimal 500 karakter.').optional(),
});

export const journalFormSchema = z
  .object({
    entry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal jurnal wajib berformat YYYY-MM-DD.'),
    description: z
      .string()
      .trim()
      .min(3, 'Deskripsi jurnal wajib diisi minimal 3 karakter.')
      .max(500, 'Deskripsi jurnal maksimal 500 karakter.'),
    lines: z.array(journalLineDraftSchema).min(2, 'Jurnal wajib memiliki minimal 2 baris akun.'),
  })
  .superRefine((data, ctx) => {
    let totalDebit = 0n;
    let totalCredit = 0n;
    const debitAccounts = new Set<string>();
    const creditAccounts = new Set<string>();

    data.lines.forEach((line, index) => {
      const debitClean = line.debit.trim();
      const creditClean = line.credit.trim();
      const dScaled = parseScaledMoney(debitClean);
      const cScaled = parseScaledMoney(creditClean);

      if (debitClean && dScaled === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lines', index, 'debit'],
          message: 'Format angka Debit tidak valid.',
        });
        return;
      }
      if (creditClean && cScaled === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lines', index, 'credit'],
          message: 'Format angka Kredit tidak valid.',
        });
        return;
      }

      const dVal = dScaled ?? 0n;
      const cVal = cScaled ?? 0n;

      if ((dVal === 0n && cVal === 0n) || (dVal > 0n && cVal > 0n)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lines', index],
          message: 'Isi salah satu nominal Debit atau Kredit lebih dari 0.',
        });
        return;
      }

      totalDebit += dVal;
      totalCredit += cVal;
      if (line.account_id) {
        if (dVal > 0n) debitAccounts.add(line.account_id);
        if (cVal > 0n) creditAccounts.add(line.account_id);
      }
    });

    for (const accId of debitAccounts) {
      if (creditAccounts.has(accId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lines'],
          message:
            'Akun yang sama tidak boleh dicatat pada sisi Debit dan Kredit sekaligus dalam satu jurnal.',
        });
        break;
      }
    }

    if (totalDebit <= 0n || totalDebit !== totalCredit) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['lines'],
        message: 'Total Debit dan Total Kredit harus seimbang dan lebih besar dari 0.',
      });
    }
  });

export const efakturFormSchema = z
  .object({
    invoice_id: z.string().optional(),
    faktur_serial_number: z
      .string()
      .trim()
      .refine(
        (val) => val === '' || NSFP_FORMAT_REGEX.test(val),
        'Format NSFP harus 010.000-YY.XXXXXXXX atau 16 digit angka.',
      ),
    buyer_name: z
      .string()
      .trim()
      .min(2, 'Nama pembeli / WP wajib diisi minimal 2 karakter.')
      .max(200, 'Nama pembeli maksimal 200 karakter.'),
    buyer_npwp: z
      .string()
      .trim()
      .refine((val) => {
        if (!val) return true;
        const digits = val.replace(/[.\-\s]/g, '');
        return NPWP_DIGITS_REGEX.test(digits);
      }, 'NPWP / NIK pembeli harus terdiri dari 15 atau 16 digit angka.'),
    tax_period: z
      .string()
      .trim()
      .regex(TAX_PERIOD_REGEX, 'Masa pajak wajib berformat YYYY-MM (bulan 01–12).'),
    dpp_amount: z
      .string()
      .trim()
      .regex(DECIMAL_MONEY_REGEX, 'Nilai DPP harus berupa angka non-negatif.'),
    ppn_amount: z
      .string()
      .trim()
      .regex(DECIMAL_MONEY_REGEX, 'Nilai PPN harus berupa angka non-negatif.'),
  })
  .superRefine((data, ctx) => {
    const dpp = parseScaledMoney(data.dpp_amount);
    const ppn = parseScaledMoney(data.ppn_amount);
    if (dpp === null || dpp <= 0n) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dpp_amount'],
        message: 'Nilai DPP harus lebih besar dari 0.',
      });
    }
    if (ppn === null || ppn < 0n) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ppn_amount'],
        message: 'Nilai PPN tidak boleh negatif.',
      });
    } else if (dpp !== null && ppn > dpp) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ppn_amount'],
        message: 'Nilai PPN tidak boleh melebihi DPP.',
      });
    }
  });
