import { z } from 'zod';

const SAFE_RELATIVE_OR_HTTPS_RE = /^(\/(?![/\\])[^\s\\]*|https:\/\/[^\s\\]+)$/i;

export const createGrantSchema = z
  .object({
    organizationId: z.string().trim().uuid('Pilih organisasi target yang valid.'),
    scope: z.enum(['METADATA_ONLY', 'CLINICAL_EMERGENCY_APPROVED']),
    durationHours: z.coerce.number().int().min(1).max(24),
    ticketRef: z.string().trim().max(100, 'Nomor tiket maksimal 100 karakter.'),
    reason: z
      .string()
      .trim()
      .min(10, 'Alasan akses break-glass minimal 10 karakter.')
      .max(500, 'Alasan maksimal 500 karakter.'),
  })
  .superRefine((data, ctx) => {
    if (data.scope === 'CLINICAL_EMERGENCY_APPROVED' && data.ticketRef.trim().length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ticketRef'],
        message: 'Nomor tiket dukungan (minimal 3 karakter) wajib diisi untuk akses darurat klinis.',
      });
    }
  });

export const cmsArticleFormSchema = z.object({
  slug: z
    .string()
    .trim()
    .max(160, 'Slug maksimal 160 karakter.')
    .refine(
      (v) => v === '' || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v),
      'Slug hanya boleh huruf kecil, angka, dan tanda hubung (-).',
    ),
  title: z
    .string()
    .trim()
    .min(5, 'Judul artikel minimal 5 karakter.')
    .max(200, 'Judul artikel maksimal 200 karakter.'),
  summary: z
    .string()
    .trim()
    .min(10, 'Ringkasan SEO minimal 10 karakter.')
    .max(600, 'Ringkasan SEO maksimal 600 karakter.'),
  category: z.string().trim().min(2, 'Kategori wajib dipilih.').max(60),
  speciesTag: z.enum(['ALL', 'CAT', 'DOG', 'BIRD', 'RABBIT', 'EXOTIC']),
  readingMinutes: z.coerce
    .number()
    .int('Estimasi baca harus bilangan bulat.')
    .min(1, 'Estimasi baca minimal 1 menit.')
    .max(60, 'Estimasi baca maksimal 60 menit.'),
  coverImageUrl: z
    .string()
    .trim()
    .max(500, 'URL gambar sampul maksimal 500 karakter.')
    .refine(
      (v) => v === '' || SAFE_RELATIVE_OR_HTTPS_RE.test(v),
      'URL gambar sampul harus berupa path relatif (/...) atau tautan publik https://.',
    ),
  targetDiscoverHref: z
    .string()
    .trim()
    .min(1, 'Tautan CTA wajib diisi.')
    .max(200, 'Tautan CTA maksimal 200 karakter.')
    .refine(
      (v) => SAFE_RELATIVE_OR_HTTPS_RE.test(v),
      'Tautan CTA harus berupa path relatif (/...) atau tautan publik https://.',
    ),
  targetDiscoverLabel: z.string().trim().min(2, 'Label CTA minimal 2 karakter.').max(160),
  contentHtml: z
    .string()
    .refine(
      (html) =>
        html
          .replace(/<[^>]+>/g, ' ')
          .replace(/&nbsp;/gi, ' ')
          .trim().length >= 20,
      'Isi artikel minimal 20 karakter teks.',
    ),
  faqs: z
    .array(
      z.object({
        question: z.string().trim().min(1, 'Pertanyaan FAQ wajib diisi.').max(300),
        answer: z.string().trim().min(1, 'Jawaban FAQ wajib diisi.').max(2000),
      }),
    )
    .max(20, 'Maksimal 20 item FAQ per artikel.'),
});
