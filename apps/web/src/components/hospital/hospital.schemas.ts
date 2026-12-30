import { z } from 'zod';

const NON_NEG_DECIMAL_REGEX = /^$|^\d{1,16}(?:\.\d{1,6})?$/;

const optionalCapacityField = (label: string) =>
  z
    .string()
    .trim()
    .refine(
      (v) => v === '' || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 500),
      `${label} harus berupa bilangan bulat 1–500 (atau kosongkan bila tanpa batas)`,
    )
    .default('');

export function parseOptionalCapacity(raw: string | undefined): number | null {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : null;
}

export const createWardSchema = z.object({
  name: z.string().trim().min(1, 'Nama bangsal wajib diisi').max(120),
  is_isolation: z.boolean().default(false),
  max_rooms: optionalCapacityField('Maksimal ruang'),
});

export const updateWardSchema = z.object({
  code: z.string().trim().min(1, 'Kode bangsal wajib diisi').max(40),
  name: z.string().trim().min(1, 'Nama bangsal wajib diisi').max(120),
  is_isolation: z.boolean().default(false),
  is_active: z.boolean().default(true),
  max_rooms: optionalCapacityField('Maksimal ruang'),
});

export const createRoomSchema = z.object({
  name: z.string().trim().min(1, 'Nama ruang wajib diisi').max(120),
  max_beds: optionalCapacityField('Maksimal tempat tidur'),
});

export const updateRoomSchema = z.object({
  code: z.string().trim().min(1, 'Kode ruang wajib diisi').max(40),
  name: z.string().trim().min(1, 'Nama ruang wajib diisi').max(120),
  max_beds: optionalCapacityField('Maksimal tempat tidur'),
});

export const createBedSchema = z.object({
  code: z.string().trim().max(40, 'Kode tempat tidur maksimal 40 karakter').optional(),
  daily_rate: z
    .string()
    .trim()
    .regex(NON_NEG_DECIMAL_REGEX, 'Tarif harian harus berupa angka valid')
    .optional(),
});

export const updateBedSchema = z.object({
  code: z.string().trim().min(1, 'Kode tempat tidur wajib diisi').max(40),
  daily_rate: z
    .string()
    .trim()
    .regex(NON_NEG_DECIMAL_REGEX, 'Tarif harian harus berupa angka valid')
    .optional(),
  is_active: z.boolean().default(true),
});

export const createAdmissionSchema = z.object({
  pet_id: z.string().uuid('Pilih pasien hewan terlebih dahulu'),
  acuity_level: z.enum(['STABLE', 'GUARDED', 'SERIOUS', 'CRITICAL']),
  bed_id: z.string().optional(),
  reason: z.string().trim().min(3, 'Alasan rawat inap minimal 3 karakter').max(2000),
});

export const updateAdmissionSchema = z.object({
  acuity_level: z.enum(['STABLE', 'GUARDED', 'SERIOUS', 'CRITICAL']),
  reason: z.string().trim().max(2000, 'Alasan rawat inap maksimal 2000 karakter'),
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

export const updateEmergencySchema = z.object({
  chief_complaint: z.string().trim().min(3, 'Keluhan darurat wajib diisi').max(1000),
  acuity_level: z.enum(['STABLE', 'GUARDED', 'SERIOUS', 'CRITICAL']),
  status: z.enum(['ACTIVE', 'STABILIZED', 'ADMITTED', 'DISCHARGED', 'DECEASED']),
});
