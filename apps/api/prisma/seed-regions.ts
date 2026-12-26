import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import type { PoolClient } from 'pg';
import { Pool } from 'pg';

const CURRENT_FILE_PATH = fileURLToPath(import.meta.url);
const DATA_FILE_PATH = path.resolve(path.dirname(CURRENT_FILE_PATH), 'data/indonesia-regions.tsv.gz');

const BATCH_SIZE = 3000;

interface ParsedRegionRow {
  code: string;
  level: number;
  parentCode: string | null;
  name: string;
  postalCode: string | null;
  searchPath: string;
}

/**
 * Menyeragamkan nama tampilan resmi agar konsisten dengan konvensi Indonesia & data cabang eksisting
 * (tanpa kehilangan pembeda "Kota" vs "Kabupaten").
 */
function normalizeDisplayName(level: number, rawName: string): string {
  const trimmed = rawName.trim();
  if (level === 1) {
    if (/^daerah khusus ibukota jakarta$/i.test(trimmed)) return 'DKI Jakarta';
    if (/^daerah istimewa yogyakarta$/i.test(trimmed)) return 'DI Yogyakarta';
    return trimmed;
  }
  if (level === 2) {
    return trimmed
      .replace(/^Kota Administrasi\s+/i, 'Kota ')
      .replace(/^Kabupaten Administrasi\s+/i, 'Kabupaten ');
  }
  return trimmed;
}

function loadBundledRegions(): ParsedRegionRow[] {
  if (!fs.existsSync(DATA_FILE_PATH)) {
    throw new Error(`Berkas data wilayah tidak ditemukan: ${DATA_FILE_PATH}`);
  }
  const rawText = zlib.gunzipSync(fs.readFileSync(DATA_FILE_PATH)).toString('utf8');
  const lines = rawText.split('\n').filter((line) => line.trim().length > 0);

  const nameByCode = new Map<string, string>();
  const intermediate: Array<{
    code: string;
    level: number;
    parentCode: string | null;
    name: string;
    postalCode: string | null;
  }> = [];

  for (const line of lines) {
    const [code = '', levelStr = '', parentCode = '', rawName = '', postalCode = ''] =
      line.split('\t');
    const level = Number(levelStr);
    if (!code || !rawName || level < 1 || level > 4) continue;
    const name = normalizeDisplayName(level, rawName);
    nameByCode.set(code, name);
    intermediate.push({
      code,
      level,
      parentCode: parentCode || null,
      name,
      postalCode: postalCode || null,
    });
  }

  return intermediate.map((row) => {
    const parts = row.code.split('.');
    let searchPath = row.name;
    if (row.level === 2) {
      const prov = nameByCode.get(parts[0]!) ?? '';
      searchPath = prov ? `${row.name}, ${prov}` : row.name;
    } else if (row.level === 3) {
      const city = nameByCode.get(`${parts[0]}.${parts[1]}`) ?? '';
      const prov = nameByCode.get(parts[0]!) ?? '';
      searchPath = [row.name, city, prov].filter(Boolean).join(', ');
    } else if (row.level === 4) {
      const dist = nameByCode.get(`${parts[0]}.${parts[1]}.${parts[2]}`) ?? '';
      const city = nameByCode.get(`${parts[0]}.${parts[1]}`) ?? '';
      const prov = nameByCode.get(parts[0]!) ?? '';
      const base = [row.name, dist, city, prov].filter(Boolean).join(', ');
      searchPath = row.postalCode ? `${base} ${row.postalCode}` : base;
    }
    return { ...row, searchPath };
  });
}

/**
 * Mengisi / memperbarui tabel referensi `indonesia_regions` secara idempoten.
 * Menggunakan UNNEST batch agar cepat (~2 detik) dan hemat memori (< 60 MB di EC2 t3.small).
 */
export async function seedIndonesiaRegions(
  client: PoolClient,
  options: { force?: boolean } = {},
): Promise<{ totalRows: number; skipped: boolean }> {
  const rows = loadBundledRegions();

  if (!options.force) {
    const existing = await client.query<{ cnt: string; dki_ok: string }>(
      `SELECT COUNT(*)::text AS cnt,
              COUNT(*) FILTER (WHERE code = '31' AND name = 'DKI Jakarta')::text AS dki_ok
       FROM "indonesia_regions"`,
    );
    const cnt = Number(existing.rows[0]?.cnt ?? 0);
    const dkiOk = Number(existing.rows[0]?.dki_ok ?? 0);
    if (cnt >= rows.length && dkiOk === 1) {
      return { totalRows: cnt, skipped: true };
    }
  }

  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const chunk = rows.slice(i, i + BATCH_SIZE);
    const codes: string[] = [];
    const levels: number[] = [];
    const parentCodes: Array<string | null> = [];
    const names: string[] = [];
    const postalCodes: Array<string | null> = [];
    const searchPaths: string[] = [];

    for (const r of chunk) {
      codes.push(r.code);
      levels.push(r.level);
      parentCodes.push(r.parentCode);
      names.push(r.name);
      postalCodes.push(r.postalCode);
      searchPaths.push(r.searchPath);
    }

    await client.query(
      `
      INSERT INTO "indonesia_regions" ("code", "level", "parent_code", "name", "postal_code", "search_path")
      SELECT * FROM UNNEST(
        $1::text[],
        $2::smallint[],
        $3::text[],
        $4::text[],
        $5::text[],
        $6::text[]
      )
      ON CONFLICT ("code") DO UPDATE SET
        "level" = EXCLUDED."level",
        "parent_code" = EXCLUDED."parent_code",
        "name" = EXCLUDED."name",
        "postal_code" = EXCLUDED."postal_code",
        "search_path" = EXCLUDED."search_path"
      `,
      [codes, levels, parentCodes, names, postalCodes, searchPaths],
    );
  }

  return { totalRows: rows.length, skipped: false };
}

// Izinkan eksekusi mandiri lewat `pnpm --filter @petcare/api prisma:seed:regions`
const isDirectRun =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]!) === path.resolve(CURRENT_FILE_PATH);

if (isDirectRun) {
  const rootEnvPath = path.resolve(process.cwd(), '../../.env');
  if (fs.existsSync(rootEnvPath)) {
    process.loadEnvFile(rootEnvPath);
  }
  const connectionString =
    process.env['DIRECT_DATABASE_URL'] ??
    process.env['DATABASE_URL'] ??
    'postgresql://petcare_owner:petcare_owner_dev_password@localhost:5433/petcare_os?schema=public';
  const force = process.argv.includes('--force');

  const pool = new Pool({ connectionString });
  pool
    .connect()
    .then(async (client) => {
      try {
        await client.query('BEGIN');
        const res = await seedIndonesiaRegions(client, { force });
        await client.query('COMMIT');
        console.log(JSON.stringify({ status: 'regions_seed_ok', ...res }, null, 2));
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    })
    .finally(() => pool.end())
    .catch((err: unknown) => {
      console.error('Seed wilayah Indonesia gagal:', err);
      process.exit(1);
    });
}
