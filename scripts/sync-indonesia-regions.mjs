/**
 * Mengunduh dataset resmi wilayah administrasi Indonesia (Kepmendagri No 300.2.2-2138 Tahun 2025)
 * dari repositori open-source MIT `cahyadsn/wilayah` dan `cahyadsn/wilayah_kodepos`, lalu
 * menggabungkannya ke satu berkas TSV terkompresi gzip (`apps/api/prisma/data/indonesia-regions.tsv.gz`)
 * untuk seeding offline cepat ke PostgreSQL (`indonesia_regions`).
 *
 * Format setiap baris TSV: `code\tlevel\tparent_code\tname\tpostal_code`
 * Atribusi: Data wilayah & kode pos oleh Cahya DSN (MIT License).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const WILAYAH_SQL_URL = 'https://raw.githubusercontent.com/cahyadsn/wilayah/master/db/wilayah.sql';
const KODEPOS_SQL_URL =
  'https://raw.githubusercontent.com/cahyadsn/wilayah_kodepos/main/db/wilayah_kodepos.sql';
const OUTPUT_PATH = path.resolve(process.cwd(), 'apps/api/prisma/data/indonesia-regions.tsv.gz');

function parseSqlPairs(sqlText) {
  const rows = [];
  const regex = /\(\s*'((?:\\'|''|[^'])*)'\s*,\s*'((?:\\'|''|[^'])*)'\s*\)/g;
  let match;
  while ((match = regex.exec(sqlText)) !== null) {
    const col1 = match[1].replace(/\\'/g, "'").replace(/''/g, "'").trim();
    const col2 = match[2].replace(/\\'/g, "'").replace(/''/g, "'").trim();
    rows.push([col1, col2]);
  }
  return rows;
}

function resolveRegionMeta(code) {
  const parts = code.split('.');
  const level = parts.length;
  if (level < 1 || level > 4) return null;
  const parentCode = level === 1 ? '' : parts.slice(0, level - 1).join('.');
  return { level, parentCode };
}

function sanitizeTsv(val) {
  return String(val ?? '')
    .replace(/[\t\r\n]+/g, ' ')
    .trim();
}

async function main() {
  console.log('Mengunduh data wilayah & kode pos (cahyadsn MIT License)...');
  const [wilayahRes, kodeposRes] = await Promise.all([
    fetch(WILAYAH_SQL_URL),
    fetch(KODEPOS_SQL_URL),
  ]);

  if (!wilayahRes.ok) {
    throw new Error(`Gagal mengunduh wilayah.sql: HTTP ${wilayahRes.status}`);
  }
  if (!kodeposRes.ok) {
    throw new Error(`Gagal mengunduh wilayah_kodepos.sql: HTTP ${kodeposRes.status}`);
  }

  const [wilayahSql, kodeposSql] = await Promise.all([wilayahRes.text(), kodeposRes.text()]);

  const postalMap = new Map();
  for (const [code, postal] of parseSqlPairs(kodeposSql)) {
    if (code && /^\d{5}$/.test(postal)) {
      postalMap.set(code, postal);
    }
  }

  const seen = new Set();
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
  let withPostal = 0;
  const lines = [];

  for (const [rawCode, rawName] of parseSqlPairs(wilayahSql)) {
    const code = sanitizeTsv(rawCode);
    const name = sanitizeTsv(rawName);
    if (!code || !name || seen.has(code)) continue;
    const meta = resolveRegionMeta(code);
    if (!meta) continue;

    seen.add(code);
    counts[meta.level] += 1;
    const postal = meta.level === 4 ? (postalMap.get(code) ?? '') : '';
    if (postal) withPostal += 1;
    lines.push(`${code}\t${meta.level}\t${meta.parentCode}\t${name}\t${postal}`);
  }

  if (counts[1] < 38 || counts[2] < 500 || counts[3] < 7000 || counts[4] < 80000) {
    throw new Error(`Jumlah data tidak lengkap: ${JSON.stringify(counts)}`);
  }

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  const gzipped = zlib.gzipSync(Buffer.from(lines.join('\n') + '\n', 'utf8'), { level: 9 });
  fs.writeFileSync(OUTPUT_PATH, gzipped);

  console.log('Selesai membuat:', OUTPUT_PATH);
  console.log(
    `Total baris: ${lines.length} | Provinsi: ${counts[1]} | Kab/Kota: ${counts[2]} | Kecamatan: ${counts[3]} | Kel/Desa: ${counts[4]} (kode pos: ${withPostal})`,
  );
  console.log(`Ukuran terkompresi: ${(gzipped.length / 1024).toFixed(1)} KB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
