import { z } from 'zod';

export const WebEnvSchema = z.object({
  NEXT_PUBLIC_APP_NAME: z.string().min(1).default('Pawsnora'),
  NEXT_PUBLIC_APP_ENV: z
    .enum(['development', 'staging', 'production', 'test'])
    .default('development'),
  NEXT_PUBLIC_API_BASE_URL: z
    .string()
    .url('NEXT_PUBLIC_API_BASE_URL wajib berupa URL API yang valid')
    .default('http://localhost:3001/api/v1'),
  NEXT_PUBLIC_SITE_URL: z.string().optional().default(''),
  NEXT_PUBLIC_ADMIN_WHATSAPP_NUMBER: z.string().optional().default(''),
  NEXT_PUBLIC_MAPTILER_API_KEY: z.string().optional().default(''),
  NEXT_PUBLIC_MAP_TILE_URL: z.string().optional().default(''),
  NEXT_PUBLIC_MAP_TILE_ATTRIBUTION: z.string().optional().default(''),
});

export type WebEnv = z.infer<typeof WebEnvSchema>;

export function parseWebEnv(raw: Record<string, unknown>): WebEnv {
  const result = WebEnvSchema.safeParse(raw);
  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Validasi environment Web gagal: ${formatted}`);
  }
  return result.data;
}
