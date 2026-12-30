import { z } from 'zod';
import type { DraftPrescriptionItem, DraftPrescriptionItemError } from './pharmacy.types';

export const DEC_POS_REGEX = /^\d+(\.\d{1,6})?$/;

export const MAR_ROUTE_VALUES = [
  'ORAL',
  'IV',
  'IM',
  'SC',
  'TOPICAL',
  'INHALATION',
  'OPHTHALMIC',
  'OTIC',
  'OTHER',
] as const;

export const formulaFormSchema = z.object({
  code: z
    .string()
    .trim()
    .max(40, 'Kode formula maksimal 40 karakter.')
    .refine(
      (v) => v.length === 0 || v.length >= 2,
      'Kode formula minimal 2 karakter atau kosongkan untuk dibuat otomatis.',
    ),
  name: z.string().trim().min(2, 'Nama racikan minimal 2 karakter.').max(160),
  dosage_form: z.string().trim().min(2, 'Bentuk sediaan minimal 2 karakter.').max(60),
  strength_label: z.string().trim().min(1, 'Kekuatan dosis wajib diisi.').max(100),
  ingredients: z.string().trim().min(2, 'Isi minimal satu bahan komposisi.'),
  beyond_use_days: z
    .string()
    .trim()
    .regex(/^\d+$/, 'Hari BUD harus berupa bilangan bulat.')
    .refine((v) => Number(v) >= 1 && Number(v) <= 3650, 'Hari BUD antara 1 hingga 3650 hari.'),
  instructions: z.string().trim().max(2000),
});

export type FormulaFormValues = z.infer<typeof formulaFormSchema>;

export const FORMULA_INITIAL: FormulaFormValues = {
  code: '',
  name: '',
  dosage_form: 'Kapsul',
  strength_label: '',
  ingredients: '',
  beyond_use_days: '14',
  instructions: '',
};

export function formatIngredientsList(raw: unknown): string {
  if (!Array.isArray(raw)) return '';
  return raw
    .map((item) => {
      if (typeof item === 'string') return item;
      if (item && typeof item === 'object' && 'name' in item) {
        return String((item as { name: unknown }).name);
      }
      return '';
    })
    .filter(Boolean)
    .join(', ');
}

export const compoundingRecordCreateSchema = z.object({
  formula_id: z.string().min(1, 'Pilih formula racikan.'),
  pet_id: z.string(),
  prepared_quantity: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,4})?$/, 'Jumlah harus berupa angka valid.')
    .refine((v) => Number(v) > 0, 'Jumlah dibuat harus lebih dari 0.'),
  unit_label: z.string().trim().min(1, 'Satuan wajib diisi.').max(40),
  notes: z.string().trim().max(1000),
});

export type CompoundingRecordCreateValues = z.infer<typeof compoundingRecordCreateSchema>;

export const COMPOUNDING_RECORD_CREATE_INITIAL: CompoundingRecordCreateValues = {
  formula_id: '',
  pet_id: '',
  prepared_quantity: '10',
  unit_label: 'kapsul',
  notes: '',
};

export const compoundingRecordEditSchema = z.object({
  prepared_quantity: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,4})?$/, 'Jumlah harus berupa angka valid.')
    .refine((v) => Number(v) > 0, 'Jumlah dibuat harus lebih dari 0.'),
  unit_label: z.string().trim().min(1, 'Satuan wajib diisi.').max(40),
  beyond_use_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal Beyond-Use Date wajib berformat YYYY-MM-DD.'),
  notes: z.string().trim().max(1000),
});

export type CompoundingRecordEditValues = z.infer<typeof compoundingRecordEditSchema>;

export const COMPOUNDING_RECORD_EDIT_INITIAL: CompoundingRecordEditValues = {
  prepared_quantity: '1',
  unit_label: 'kapsul',
  beyond_use_date: '',
  notes: '',
};

export const marEditSchema = z.object({
  dose_quantity: z
    .string()
    .trim()
    .regex(DEC_POS_REGEX, 'Jumlah dosis harus berupa angka valid.')
    .refine((v) => Number(v) > 0, 'Jumlah dosis harus lebih dari 0.'),
  dose_unit: z.string().trim().min(1, 'Satuan dosis wajib diisi.').max(32),
  route: z.enum(MAR_ROUTE_VALUES),
  notes: z.string().trim().max(1000),
});

export type MarEditValues = z.infer<typeof marEditSchema>;

export const MAR_EDIT_INITIAL: MarEditValues = {
  dose_quantity: '1',
  dose_unit: 'mL',
  route: 'ORAL',
  notes: '',
};

export function createEmptyPrescriptionItemRow(): DraftPrescriptionItem {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    productSelection: '',
    quantity_prescribed: '1',
    instructions: '',
    dosage_notes: '',
  };
}

export function getPrescriptionSelectionIdentity(selection: string): string | null {
  if (!selection) return null;
  const [productId, variantId] = selection.split('::');
  if (variantId) return `variant:${variantId}`;
  if (productId) return `product:${productId}`;
  return null;
}

export function findDuplicatePrescriptionRowKeys(
  rows: readonly DraftPrescriptionItem[],
): Set<string> {
  const rowsByIdentity = new Map<string, string[]>();
  for (const row of rows) {
    const id = getPrescriptionSelectionIdentity(row.productSelection);
    if (!id) continue;
    const list = rowsByIdentity.get(id) ?? [];
    list.push(row.key);
    rowsByIdentity.set(id, list);
  }
  const duplicates = new Set<string>();
  for (const keys of rowsByIdentity.values()) {
    if (keys.length > 1) {
      for (const k of keys) duplicates.add(k);
    }
  }
  return duplicates;
}

export function validatePrescriptionDraft(params: {
  isEdit: boolean;
  petId: string;
  encounterId: string;
  notes: string;
  draftItems: readonly DraftPrescriptionItem[];
}): {
  valid: boolean;
  errors: {
    petId?: string;
    encounterId?: string;
    notes?: string;
    items: Record<string, DraftPrescriptionItemError>;
  };
} {
  const errors: {
    petId?: string;
    encounterId?: string;
    notes?: string;
    items: Record<string, DraftPrescriptionItemError>;
  } = { items: {} };
  let valid = true;

  if (!params.isEdit) {
    if (!params.petId) {
      errors.petId = 'Pilih pasien hewan terlebih dahulu.';
      valid = false;
    }
    if (!params.encounterId) {
      errors.encounterId =
        'Pilih kunjungan klinis aktif pasien di cabang ini untuk menautkan resep.';
      valid = false;
    }
  }

  if (params.notes.trim().length > 1000) {
    errors.notes = 'Catatan resep maksimal 1000 karakter.';
    valid = false;
  }

  const duplicateKeys = findDuplicatePrescriptionRowKeys(params.draftItems);

  for (const row of params.draftItems) {
    const rowErr: DraftPrescriptionItemError = {};
    if (!row.productSelection) {
      rowErr.productSelection = 'Pilih obat atau varian.';
      valid = false;
    } else if (duplicateKeys.has(row.key)) {
      rowErr.productSelection =
        'Obat/varian yang sama tidak boleh ditambahkan lebih dari sekali dalam satu resep.';
      valid = false;
    }

    const qty = row.quantity_prescribed.trim();
    if (!DEC_POS_REGEX.test(qty) || Number(qty) <= 0) {
      rowErr.quantity_prescribed = 'Jumlah harus angka positif (> 0).';
      valid = false;
    }
    if (row.instructions.trim().length < 2) {
      rowErr.instructions = 'Aturan pakai minimal 2 karakter.';
      valid = false;
    } else if (row.instructions.trim().length > 500) {
      rowErr.instructions = 'Aturan pakai maksimal 500 karakter.';
      valid = false;
    }
    if (row.dosage_notes.trim().length > 500) {
      rowErr.dosage_notes = 'Catatan dosis maksimal 500 karakter.';
      valid = false;
    }
    if (Object.keys(rowErr).length > 0) {
      errors.items[row.key] = rowErr;
    }
  }

  return { valid, errors };
}
