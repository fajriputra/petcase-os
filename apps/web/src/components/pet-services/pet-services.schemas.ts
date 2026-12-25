import { z } from 'zod';

const positiveMoney = z
  .string()
  .trim()
  .regex(/^(?!0+(?:\.0+)?$)\d{1,16}(?:\.\d{1,4})?$/, 'Tarif harian harus angka positif yang valid');

export const createGroomingSchema = z
  .object({
    customer_id: z.string().uuid('Pilih pelanggan terlebih dahulu'),
    pet_id: z.string().uuid('Pilih hewan terlebih dahulu'),
    service_id: z.string().uuid('Pilih layanan grooming'),
    scheduled_starts_at: z.string().min(1, 'Waktu mulai wajib diisi'),
    scheduled_ends_at: z.string().min(1, 'Waktu selesai wajib diisi'),
    intake_condition_note: z.string().max(2000).optional(),
  })
  .refine((v) => new Date(v.scheduled_ends_at) > new Date(v.scheduled_starts_at), {
    message: 'Waktu selesai harus setelah waktu mulai',
    path: ['scheduled_ends_at'],
  });

export const createBoardingRoomSchema = z.object({
  code: z.string().trim().min(1, 'Kode kamar wajib diisi').max(40),
  name: z.string().trim().min(1, 'Nama kamar wajib diisi').max(120),
  room_tier: z
    .string()
    .trim()
    .min(2, 'Pilih atau tambah tipe kamar')
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/, 'Kode tipe kamar hanya boleh huruf, angka, _ atau -'),
  daily_rate: positiveMoney,
});

export const createBoardingReservationSchema = z
  .object({
    customer_id: z.string().uuid('Pilih pelanggan terlebih dahulu'),
    pet_id: z.string().uuid('Pilih hewan terlebih dahulu'),
    planned_check_in: z.string().min(1, 'Tanggal check-in wajib diisi'),
    planned_check_out: z.string().min(1, 'Tanggal check-out wajib diisi'),
    feeding_instructions: z.string().max(2000).optional(),
    medication_instructions: z.string().max(2000).optional(),
    special_notes: z.string().max(2000).optional(),
    require_deposit: z.boolean().optional().default(false),
    deposit_amount: z
      .string()
      .trim()
      .regex(/^(\d{1,16}(?:\.\d{1,4})?)?$/, 'Nominal DP harus berupa angka valid')
      .optional()
      .default(''),
  })
  .refine((v) => new Date(v.planned_check_out) > new Date(v.planned_check_in), {
    message: 'Check-out harus setelah check-in',
    path: ['planned_check_out'],
  })
  .refine((v) => !v.require_deposit || (v.deposit_amount && Number(v.deposit_amount) > 0), {
    message: 'Nominal DP wajib diisi jika syarat DP diaktifkan',
    path: ['deposit_amount'],
  });

export const createBoardingLogSchema = z.object({
  appetite_notes: z.string().trim().min(1, 'Catatan nafsu makan wajib diisi').max(2000),
  activity_notes: z.string().max(2000).optional(),
  medication_given_notes: z.string().max(2000).optional(),
});
