import { z } from 'zod';

export const createProtocolSchema = z.object({
  code: z.string().trim().min(2, 'Kode protokol minimal 2 karakter').max(60),
  title: z.string().trim().min(3, 'Judul protokol minimal 3 karakter').max(200),
  category: z.enum(['TRIAGE', 'SURGERY_CHECKLIST', 'MONITORING', 'ANESTHESIA']),
});

export const createIncidentSchema = z.object({
  pet_id: z.string().optional().default(''),
  incident_type: z.enum([
    'MEDICATION_ERROR',
    'SURGERY_COMPLICATION',
    'BOARDING_INCIDENT',
    'SAFETY',
  ]),
  severity: z.enum(['MILD', 'MODERATE', 'SEVERE', 'CRITICAL']),
  occurred_at: z.string().optional().default(''),
  description: z.string().trim().min(5, 'Deskripsi insiden minimal 5 karakter').max(4000),
});
