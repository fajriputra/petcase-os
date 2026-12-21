import { z } from 'zod';

export const createEncounterSchema = z.object({
  pet_id: z.string().uuid('Pilih pasien hewan terlebih dahulu.'),
  chief_complaint: z.string().trim().max(500).optional(),
});

export type CreateEncounterValues = z.infer<typeof createEncounterSchema>;

export const soapDraftSchema = z.object({
  chief_complaint: z.string().trim().max(500).optional(),
  subjective: z.string().max(10000).optional(),
  objective: z.string().max(10000).optional(),
  assessment: z.string().max(10000).optional(),
  plan: z.string().max(10000).optional(),
});

export type SoapDraftValues = z.infer<typeof soapDraftSchema>;

export const finalizeEncounterSchema = z.object({
  attestation: z.boolean().refine((v) => v === true, 'Anda wajib mencentang atestasi klinisi.'),
  finalization_note: z.string().trim().max(1000).optional(),
});

export type FinalizeEncounterValues = z.infer<typeof finalizeEncounterSchema>;

export const createAmendmentSchema = z.object({
  amendment_type: z.enum(['ADDENDUM', 'CORRECTION', 'ENTERED_IN_ERROR']),
  target_section: z.string().optional(),
  amended_content: z.string().trim().min(4, 'Isi amandemen minimal 4 karakter.').max(10000),
  reason: z.string().trim().min(4, 'Alasan amandemen wajib diisi (min 4 karakter).').max(1000),
});

export type CreateAmendmentValues = z.infer<typeof createAmendmentSchema>;

export const addObservationSchema = z.object({
  code: z.string().trim().min(1, 'Kode observasi wajib diisi.').max(64),
  display_name: z.string().trim().min(1, 'Nama observasi wajib diisi.').max(160),
  value: z
    .string()
    .trim()
    .regex(/^-?\d+(\.\d{1,6})?$/, 'Gunakan angka desimal valid.')
    .or(z.literal(''))
    .optional(),
  unit: z.string().trim().max(32).optional(),
});

export type AddObservationValues = z.infer<typeof addObservationSchema>;
