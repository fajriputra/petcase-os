import { z } from 'zod';

export const createSurgerySchema = z.object({
  pet_id: z.string().uuid('Pilih pasien hewan terlebih dahulu'),
  procedure_name: z.string().trim().min(3, 'Nama prosedur bedah minimal 3 karakter').max(200),
  scheduled_at: z.string().optional(),
  notes: z.string().max(2000).optional(),
});

export const updateSurgerySchema = z.object({
  procedure_name: z.string().trim().min(3, 'Nama prosedur bedah minimal 3 karakter').max(200),
  scheduled_at: z.string().optional(),
  notes: z.string().max(2000).optional(),
});

export const createAnesthesiaSchema = z.object({
  protocol_summary: z.string().trim().min(3, 'Ringkasan protokol anestesi wajib diisi').max(2000),
  complications: z.string().max(2000).optional(),
});

export const createSurgicalNoteSchema = z.object({
  findings: z.string().trim().min(3, 'Temuan bedah wajib diisi').max(4000),
  procedure_steps: z.string().trim().min(3, 'Langkah prosedur wajib diisi').max(6000),
  closure_notes: z.string().max(2000).optional(),
});

export const createRecoverySchema = z.object({
  status_summary: z.string().trim().min(3, 'Ringkasan pemulihan wajib diisi').max(2000),
  pain_score_notes: z.string().max(1000).optional(),
});
