import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

const rootEnvPath = path.resolve(process.cwd(), '../../.env');
if (fs.existsSync(rootEnvPath)) {
  process.loadEnvFile(rootEnvPath);
}

const connectionString =
  process.env['DIRECT_DATABASE_URL'] ??
  process.env['DATABASE_URL'] ??
  'postgresql://petcare_owner:petcare_owner_dev_password@localhost:5433/petcare_os?schema=public';

function hashPasswordArgon2id(password: string): string {
  const nonce = crypto.randomBytes(16);
  const hash = crypto.argon2Sync('argon2id', {
    message: password,
    nonce,
    parallelism: 1,
    tagLength: 32,
    memory: 19_456,
    passes: 2,
  });
  return `$argon2id$v=19$m=19456,t=2,p=1$${nonce.toString('base64url')}$${hash.toString('base64url')}`;
}

async function main(): Promise<void> {
  const email = (
    process.argv[2] ??
    process.env['PLATFORM_ADMIN_EMAIL'] ??
    'hellopawsnora@gmail.com'
  )
    .trim()
    .toLowerCase();
  const explicitPassword = process.argv[3] ?? process.env['PLATFORM_ADMIN_PASSWORD']?.trim();
  const fullName = process.env['PLATFORM_ADMIN_NAME']?.trim() || 'Pemilik SaaS Pawsnora';

  if (!email || !email.includes('@')) {
    throw new Error('Email PLATFORM_ADMIN tidak valid.');
  }

  const pool = new Pool({ connectionString });
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await client.query<{ id: string; principal_type: string }>(
      `SELECT id, principal_type FROM users WHERE lower(email) = lower($1) LIMIT 1`,
      [email],
    );

    if (existing.rows[0]) {
      if (explicitPassword) {
        await client.query(
          `UPDATE users
             SET principal_type = 'PLATFORM_ADMIN'::"PrincipalType",
                 password_hash = $2,
                 email_verified_at = COALESCE(email_verified_at, NOW()),
                 is_active = true,
                 updated_at = NOW()
           WHERE id = $1`,
          [existing.rows[0].id, hashPasswordArgon2id(explicitPassword)],
        );
      } else {
        await client.query(
          `UPDATE users
             SET principal_type = 'PLATFORM_ADMIN'::"PrincipalType",
                 email_verified_at = COALESCE(email_verified_at, NOW()),
                 is_active = true,
                 updated_at = NOW()
           WHERE id = $1`,
          [existing.rows[0].id],
        );
      }
      await client.query('COMMIT');
      console.log(
        JSON.stringify({
          status: 'promoted_existing_user',
          email,
          principal_type: 'PLATFORM_ADMIN',
          password_updated: Boolean(explicitPassword),
        }),
      );
      return;
    }

    const passwordToUse =
      explicitPassword ||
      (process.env['NODE_ENV'] !== 'production' ? 'PawsnoraAdmin!2026' : undefined);
    if (!passwordToUse) {
      throw new Error(
        `Akun ${email} belum terdaftar. Set env PLATFORM_ADMIN_PASSWORD atau daftar via Google/Register lalu jalankan ulang script ini.`,
      );
    }

    await client.query(
      `INSERT INTO users (
         id, email, password_hash, full_name, principal_type,
         is_active, email_verified_at, created_at, updated_at
       )
       VALUES (
         gen_random_uuid(), $1, $2, $3, 'PLATFORM_ADMIN'::"PrincipalType",
         true, NOW(), NOW(), NOW()
       )`,
      [email, hashPasswordArgon2id(passwordToUse), fullName],
    );

    await client.query('COMMIT');
    console.log(
      JSON.stringify({
        status: 'created_platform_admin',
        email,
        principal_type: 'PLATFORM_ADMIN',
        note: 'Masuk di /auth/login lalu aktifkan MFA TOTP di /me/security untuk mengakses Konsol Pemilik SaaS (/platform).',
      }),
    );
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error('Gagal mempromosikan PLATFORM_ADMIN:', err);
  process.exit(1);
});
