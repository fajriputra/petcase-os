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
  value_text: z.string().trim().max(500).optional(),
  unit: z.string().trim().max(32).optional(),
});

export type AddObservationValues = z.infer<typeof addObservationSchema>;

export const updateObservationSchema = z.object({
  display_name: z.string().trim().min(1, 'Nama observasi wajib diisi.').max(160),
  value: z
    .string()
    .trim()
    .regex(/^-?\d+(\.\d{1,6})?$/, 'Gunakan angka desimal valid.')
    .or(z.literal(''))
    .optional(),
  value_text: z.string().trim().max(500).optional(),
  unit: z.string().trim().max(32).optional(),
});

export type UpdateObservationValues = z.infer<typeof updateObservationSchema>;

export const addEncounterDiagnosisSchema = z.object({
  diagnosis_id: z.string().uuid('Pilih diagnosis dari katalog terlebih dahulu.'),
  certainty: z.enum(['DIFFERENTIAL', 'WORKING', 'CONFIRMED', 'RULED_OUT']),
  is_primary: z.boolean(),
  notes: z.string().trim().max(1000).optional(),
});

export type AddEncounterDiagnosisValues = z.infer<typeof addEncounterDiagnosisSchema>;

export const addEncounterProcedureSchema = z.object({
  procedure_id: z.string().optional(),
  code: z.string().trim().max(64).optional(),
  name: z.string().trim().min(2, 'Nama prosedur minimal 2 karakter.').max(200),
  notes: z.string().trim().max(2000).optional(),
});

export type AddEncounterProcedureValues = z.infer<typeof addEncounterProcedureSchema>;

const isNextDueDateOnOrAfterAdministered = (data: {
  administered_at?: string;
  next_due_date?: string;
}): boolean => {
  const administered = data.administered_at?.trim();
  const nextDue = data.next_due_date?.trim();
  if (!administered || !nextDue) return true;
  return nextDue.slice(0, 10) >= administered.slice(0, 10);
};

const NEXT_DUE_DATE_ORDER_MESSAGE =
  'Jadwal booster berikutnya tidak boleh lebih awal dari tanggal diberikan.';

export const createVaccinationSchema = z
  .object({
    pet_id: z.string().uuid('Pilih pasien hewan terlebih dahulu.'),
    vaccine_name: z.string().trim().min(2, 'Nama vaksin minimal 2 karakter.').max(160),
    manufacturer: z.string().trim().max(160).optional(),
    batch_number: z.string().trim().max(80).optional(),
    dose_description: z.string().trim().max(160).optional(),
    administered_at: z.string().optional(),
    next_due_date: z.string().optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .refine(isNextDueDateOnOrAfterAdministered, {
    message: NEXT_DUE_DATE_ORDER_MESSAGE,
    path: ['next_due_date'],
  });

export type CreateVaccinationValues = z.infer<typeof createVaccinationSchema>;

export const updateVaccinationSchema = z
  .object({
    vaccine_name: z.string().trim().min(2, 'Nama vaksin minimal 2 karakter.').max(160),
    manufacturer: z.string().trim().max(160).optional(),
    batch_number: z.string().trim().max(80).optional(),
    dose_description: z.string().trim().max(160).optional(),
    administered_at: z.string().optional(),
    next_due_date: z.string().optional(),
    is_shared_with_customer: z.boolean(),
    notes: z.string().trim().max(1000).optional(),
  })
  .refine(isNextDueDateOnOrAfterAdministered, {
    message: NEXT_DUE_DATE_ORDER_MESSAGE,
    path: ['next_due_date'],
  });

export type UpdateVaccinationValues = z.infer<typeof updateVaccinationSchema>;

export const createReferralSchema = z.object({
  pet_id: z.string().uuid('Pilih pasien hewan terlebih dahulu.'),
  encounter_id: z.string().optional(),
  referred_to_name: z
    .string()
    .trim()
    .min(2, 'Nama dokter / spesialis tujuan minimal 2 karakter.')
    .max(160),
  referred_to_clinic: z.string().trim().max(200).optional(),
  reason: z.string().trim().min(4, 'Alasan rujukan minimal 4 karakter.').max(1000),
  clinical_summary: z.string().trim().min(10, 'Ringkasan klinis minimal 10 karakter.').max(10000),
});

export type CreateReferralValues = z.infer<typeof createReferralSchema>;

export const updateReferralSchema = z.object({
  referred_to_name: z
    .string()
    .trim()
    .min(2, 'Nama dokter / spesialis tujuan minimal 2 karakter.')
    .max(160),
  referred_to_clinic: z.string().trim().max(200).optional(),
  reason: z.string().trim().min(4, 'Alasan rujukan minimal 4 karakter.').max(1000),
  clinical_summary: z.string().trim().min(10, 'Ringkasan klinis minimal 10 karakter.').max(10000),
  status: z.enum(['DRAFT', 'ISSUED', 'ACCEPTED', 'COMPLETED', 'CANCELLED']),
});

export type UpdateReferralValues = z.infer<typeof updateReferralSchema>;

export const createDischargeSummarySchema = z.object({
  pet_id: z.string().uuid('Pilih pasien hewan terlebih dahulu.'),
  diagnosis_summary: z
    .string()
    .trim()
    .min(4, 'Ringkasan diagnosis minimal 4 karakter.')
    .max(5000),
  home_care_instructions: z
    .string()
    .trim()
    .min(4, 'Instruksi perawatan rumah minimal 4 karakter.')
    .max(10000),
  medication_summary: z.string().trim().max(5000).optional(),
  follow_up_date: z.string().optional(),
  is_shared_with_customer: z.boolean(),
});

export type CreateDischargeSummaryValues = z.infer<typeof createDischargeSummarySchema>;

export const updateDischargeSummarySchema = z.object({
  diagnosis_summary: z
    .string()
    .trim()
    .min(4, 'Ringkasan diagnosis minimal 4 karakter.')
    .max(5000),
  home_care_instructions: z
    .string()
    .trim()
    .min(4, 'Instruksi perawatan rumah minimal 4 karakter.')
    .max(10000),
  medication_summary: z.string().trim().max(5000).optional(),
  follow_up_date: z.string().optional(),
  is_shared_with_customer: z.boolean(),
});

export type UpdateDischargeSummaryValues = z.infer<typeof updateDischargeSummarySchema>;
