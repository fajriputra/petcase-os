import { z } from 'zod';

const optionalPositiveWeightSchema = z
  .string()
  .trim()
  .refine(
    (v) => v === '' || (/^\d+(\.\d{1,4})?$/.test(v) && Number(v) > 0),
    'Gunakan angka desimal positif, mis. 4.50',
  )
  .optional();

export const createPetSchema = z.object({
  primary_customer_id: z.string().uuid('Pilih pemilik utama terlebih dahulu.'),
  species_id: z.string().uuid('Pilih spesies hewan.'),
  breed_id: z.string().optional(),
  name: z.string().trim().min(1, 'Nama hewan wajib diisi.').max(120),
  gender: z.enum(['MALE', 'FEMALE', 'UNKNOWN']),
  is_neutered: z.boolean().optional(),
  birth_date: z.string().optional(),
  microchip_no: z.string().trim().max(80).optional(),
  color: z.string().trim().max(80).optional(),
  initial_weight_kg: optionalPositiveWeightSchema,
});

export type CreatePetValues = z.infer<typeof createPetSchema>;

export const updatePetSchema = z.object({
  species_id: z.string().uuid('Pilih spesies hewan.'),
  breed_id: z.string().optional(),
  name: z.string().trim().min(1, 'Nama hewan wajib diisi.').max(120),
  gender: z.enum(['MALE', 'FEMALE', 'UNKNOWN']),
  is_neutered: z.boolean().optional(),
  birth_date: z.string().optional(),
  microchip_no: z.string().trim().max(80).optional(),
  color: z.string().trim().max(80).optional(),
});

export type UpdatePetValues = z.infer<typeof updatePetSchema>;

export const createAllergySchema = z.object({
  allergen_name: z.string().trim().min(2, 'Nama alergen minimal 2 karakter.').max(160),
  allergen_category: z.enum(['DRUG', 'FOOD', 'ENVIRONMENT', 'VACCINE']),
  severity: z.enum(['MILD', 'MODERATE', 'SEVERE', 'CRITICAL']),
  provenance: z.enum(['CLINICIAN_VERIFIED', 'OWNER_REPORTED', 'IMPORTED']),
  reaction: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export type CreateAllergyValues = z.infer<typeof createAllergySchema>;

export const createConditionSchema = z.object({
  name: z.string().trim().min(2, 'Nama kondisi minimal 2 karakter.').max(160),
  is_chronic: z.boolean(),
  provenance: z.enum(['CLINICIAN_VERIFIED', 'OWNER_REPORTED', 'IMPORTED']),
  onset_date: z.string().optional(),
  notes: z.string().trim().max(1000).optional(),
});

export type CreateConditionValues = z.infer<typeof createConditionSchema>;

export const createWeightSchema = z.object({
  weight_kg: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,4})?$/, 'Gunakan angka desimal positif, mis. 4.25')
    .refine((v) => Number(v) > 0, 'Berat badan harus lebih besar dari 0 kg.'),
  provenance: z.enum(['CLINICIAN_VERIFIED', 'OWNER_REPORTED', 'IMPORTED']),
});

export type CreateWeightValues = z.infer<typeof createWeightSchema>;

export const transferOwnerSchema = z.object({
  customer_id: z.string().uuid('Pilih pemilik baru.'),
  relationship: z.enum(['OWNER', 'CAREGIVER', 'PAYER']),
  is_primary: z.boolean(),
  transfer_reason: z.string().trim().min(3, 'Isi alasan penambahan/transfer kepemilikan.').max(500),
});

export type TransferOwnerValues = z.infer<typeof transferOwnerSchema>;
