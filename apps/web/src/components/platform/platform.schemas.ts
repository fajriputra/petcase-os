import { z } from 'zod';

export const createGrantSchema = z.object({
  organizationId: z.string().trim().uuid('Masukkan UUID organisasi yang valid.'),
  scope: z.enum(['METADATA_ONLY', 'CLINICAL_EMERGENCY_APPROVED']),
  durationHours: z.coerce.number().int().min(1).max(24),
  ticketRef: z.string().trim().max(100, 'Nomor tiket maksimal 100 karakter.'),
  reason: z
    .string()
    .trim()
    .min(10, 'Alasan akses break-glass minimal 10 karakter.')
    .max(500, 'Alasan maksimal 500 karakter.'),
});
