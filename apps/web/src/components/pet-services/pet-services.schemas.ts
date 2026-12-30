import { z } from 'zod';

const positiveMoney = z
  .string()
  .trim()
  .regex(/^(?!0+(?:\.0+)?$)\d{1,16}(?:\.\d{1,4})?$/, 'Tarif harian harus angka positif yang valid');

const optionalUuid = z
  .string()
  .trim()
  .refine((v) => v === '' || z.string().uuid().safeParse(v).success, 'Pilihan tidak valid')
  .optional()
  .default('');

export const createGroomingSchema = z
  .object({
    customer_id: z.string().uuid('Pilih pelanggan terlebih dahulu'),
    pet_id: z.string().uuid('Pilih hewan terlebih dahulu'),
    service_id: z.string().uuid('Pilih layanan grooming'),
    station_resource_id: optionalUuid,
    groomer_user_id: optionalUuid,
    scheduled_starts_at: z.string().min(1, 'Waktu mulai wajib diisi'),
    scheduled_ends_at: z.string().min(1, 'Waktu selesai wajib diisi'),
    intake_condition_note: z.string().max(2000).optional(),
    completion_notes: z.string().max(2000).optional(),
  })
  .refine((v) => new Date(v.scheduled_ends_at) > new Date(v.scheduled_starts_at), {
    message: 'Waktu selesai harus setelah waktu mulai',
    path: ['scheduled_ends_at'],
  });

export type GroomingFormValues = z.infer<typeof createGroomingSchema>;

export const boardingZoneSchema = z.object({
  code: z.string().trim().max(40, 'Kode zona maksimal 40 karakter').optional().default(''),
  name: z
    .string()
    .trim()
    .min(1, 'Nama zona / ruang wajib diisi')
    .max(120, 'Nama zona maksimal 120 karakter'),
  description: z.string().max(500, 'Deskripsi maksimal 500 karakter').optional().default(''),
  max_rooms: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 500),
      'Kapasitas maksimal harus berupa bilangan bulat antara 1 hingga 500',
    )
    .optional()
    .default(''),
  is_active: z.boolean().optional().default(true),
});

export type BoardingZoneFormValues = z.infer<typeof boardingZoneSchema>;

export const createBoardingRoomSchema = z.object({
  code: z.string().trim().max(40, 'Kode kamar maksimal 40 karakter').optional().default(''),
  zone_id: optionalUuid,
  name: z.string().trim().min(1, 'Nama kamar wajib diisi').max(120),
  room_tier: z
    .string()
    .trim()
    .min(2, 'Pilih atau tambah tipe kamar')
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/, 'Kode tipe kamar hanya boleh huruf, angka, _ atau -'),
  daily_rate: positiveMoney,
  is_active: z.boolean().optional().default(true),
});

export type BoardingRoomFormValues = z.infer<typeof createBoardingRoomSchema>;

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

export type BoardingReservationFormValues = z.infer<typeof createBoardingReservationSchema>;

export const createBoardingLogSchema = z.object({
  appetite_notes: z.string().trim().min(1, 'Catatan nafsu makan wajib diisi').max(2000),
  activity_notes: z.string().max(2000).optional(),
  medication_given_notes: z.string().max(2000).optional(),
});

const positiveDepositMoney = z
  .string()
  .trim()
  .regex(
    /^(?!0+(?:\.0+)?$)\d{1,16}(?:\.\d{1,4})?$/,
    'Nominal DP diterima harus berupa angka lebih besar dari 0',
  );

export const confirmBoardingDepositSchema = z.object({
  amount_paid: positiveDepositMoney,
  payment_method: z.enum(['CASH', 'QRIS', 'BANK_TRANSFER', 'CARD', 'EWALLET'], {
    message: 'Pilih metode pembayaran DP',
  }),
  reference_note: z
    .string()
    .max(200, 'Catatan / nomor referensi maksimal 200 karakter')
    .optional()
    .default(''),
});

export type ConfirmBoardingDepositFormValues = z.infer<typeof confirmBoardingDepositSchema>;
