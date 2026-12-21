import { z } from 'zod';

export const createWardSchema = z.object({
  code: z.string().trim().min(1, 'Kode bangsal wajib diisi').max(40),
  name: z.string().trim().min(1, 'Nama bangsal wajib diisi').max(120),
  is_isolation: z.boolean().default(false),
});

export const createAdmissionSchema = z.object({
  pet_id: z.string().uuid('Pilih pasien hewan terlebih dahulu'),
  acuity_level: z.enum(['STABLE', 'GUARDED', 'SERIOUS', 'CRITICAL']),
  bed_id: z.string().optional(),
  reason: z.string().trim().min(3, 'Alasan rawat inap minimal 3 karakter').max(2000),
});

export const createMonitoringSchema = z.object({
  observation_code: z.string().trim().min(1, 'Kode observasi wajib diisi').max(60),
  numeric_value: z
    .string()
    .trim()
    .regex(/^$|^-?\d{1,14}(?:\.\d{1,6})?$/, 'Nilai numerik harus valid')
    .optional(),
  unit: z.string().max(40).optional(),
  text_value: z.string().max(500).optional(),
});

export const createEmergencySchema = z.object({
  pet_id: z.string().uuid('Pilih pasien hewan terlebih dahulu'),
  chief_complaint: z.string().trim().min(3, 'Keluhan darurat wajib diisi').max(1000),
  acuity_level: z.enum(['STABLE', 'GUARDED', 'SERIOUS', 'CRITICAL']),
});
