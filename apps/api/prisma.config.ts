import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'prisma/config';

const rootEnvPath = path.resolve(process.cwd(), '../../.env');
if (fs.existsSync(rootEnvPath)) {
  process.loadEnvFile(rootEnvPath);
}

/**
 * Konfigurasi Prisma 7 kanonis (ADR-0012).
 * Mengarah langsung ke single source of truth `../../schema.prisma` di akar repositori.
 */
const datasourceUrl =
  process.env['DIRECT_DATABASE_URL'] ??
  process.env['DATABASE_URL'] ??
  'postgresql://petcare_owner:petcare_owner_dev_password@localhost:5433/petcare_os?schema=public';

export default defineConfig({
  schema: '../../schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: datasourceUrl,
  },
});
