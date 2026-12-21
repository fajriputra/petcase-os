import { z } from 'zod';

export const createAppointmentSchema = z
  .object({
    pet_id: z.string().uuid('Pilih pasien hewan.'),
    service_id: z.string().uuid('Pilih layanan.'),
    resource_id: z.string().uuid('Pilih dokter atau ruang/stasiun.'),
    starts_at: z.string().min(1, 'Waktu mulai wajib diisi.'),
    ends_at: z.string().min(1, 'Waktu selesai wajib diisi.'),
    reason: z.string().trim().max(500).optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .refine(
    (v) => {
      const s = new Date(v.starts_at);
      const e = new Date(v.ends_at);
      return !Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime()) && e > s;
    },
    {
      path: ['ends_at'],
      message: 'Waktu selesai harus lebih besar dari waktu mulai.',
    },
  );

export type CreateAppointmentValues = z.infer<typeof createAppointmentSchema>;

export const createQueueTicketSchema = z.object({
  pet_id: z.string().uuid('Pilih pasien hewan.'),
  service_type: z.enum(['CLINICAL', 'GROOMING', 'PHARMACY', 'WALK_IN']),
  priority: z.number().int().min(0).max(10),
});

export type CreateQueueTicketValues = z.infer<typeof createQueueTicketSchema>;
