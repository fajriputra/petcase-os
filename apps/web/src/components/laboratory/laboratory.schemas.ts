import { z } from 'zod';

export const createLabOrderSchema = z.object({
  pet_id: z.string().uuid('Pilih pasien hewan terlebih dahulu.'),
  panel_name: z.string().trim().min(2, 'Nama panel pemeriksaan minimal 2 karakter.').max(160),
  priority: z.enum(['ROUTINE', 'URGENT', 'STAT']),
  clinical_notes: z.string().trim().max(1000).optional().default(''),
});

export type CreateLabOrderValues = z.infer<typeof createLabOrderSchema>;

export const updateLabOrderSchema = z.object({
  panel_name: z.string().trim().min(2, 'Nama panel pemeriksaan minimal 2 karakter.').max(160),
  priority: z.enum(['ROUTINE', 'URGENT', 'STAT']),
  clinical_notes: z.string().trim().max(1000).optional().default(''),
});

export type UpdateLabOrderValues = z.infer<typeof updateLabOrderSchema>;

export const createLabSampleSchema = z.object({
  sample_type: z
    .string()
    .trim()
    .min(2, 'Jenis sampel wajib diisi (mis. Darah EDTA / Urin).')
    .max(80),
  notes: z.string().trim().max(500).optional().default(''),
});

export type CreateLabSampleValues = z.infer<typeof createLabSampleSchema>;

export const createLabResultSchema = z.object({
  parameter_code: z.string().trim().min(1, 'Kode parameter wajib diisi (mis. WBC / RBC).').max(40),
  parameter_name: z.string().trim().min(2, 'Nama parameter wajib diisi.').max(120),
  result_value: z.string().trim().min(1, 'Nilai hasil pemeriksaan wajib diisi.').max(80),
  unit: z.string().trim().max(40).optional().default(''),
  reference_range: z.string().trim().max(80).optional().default(''),
  flag: z.enum(['NORMAL', 'LOW', 'HIGH', 'CRITICAL']),
  notes: z.string().trim().max(500).optional().default(''),
});

export type CreateLabResultValues = z.infer<typeof createLabResultSchema>;
