import type { Pool } from 'pg';
import request from 'supertest';

export async function verifyTestEmails(pool: Pool, emails: string[]): Promise<void> {
  if (emails.length === 0) return;
  await pool.query(
    `UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()) WHERE lower(email) = ANY($1::text[])`,
    [emails.map((e) => e.trim().toLowerCase())],
  );
}

export async function registerVerifiedBearerUser(
  httpServer: Parameters<typeof request>[0],
  pool: Pool,
  params: {
    email: string;
    password: string;
    full_name: string;
    account_type?: 'business' | 'pet_parent';
  },
): Promise<{ accessToken: string; refreshToken: string; userId: string }> {
  await request(httpServer)
    .post('/api/v1/auth/register')
    .send({
      email: params.email,
      password: params.password,
      full_name: params.full_name,
      ...(params.account_type ? { account_type: params.account_type } : {}),
      transport: 'BEARER',
    })
    .expect(201);

  await verifyTestEmails(pool, [params.email]);

  const loginRes = await request(httpServer)
    .post('/api/v1/auth/login')
    .send({
      email: params.email,
      password: params.password,
      transport: 'BEARER',
    })
    .expect(200);

  return {
    accessToken: loginRes.body.data.access_token as string,
    refreshToken: loginRes.body.data.refresh_token as string,
    userId: loginRes.body.data.user.id as string,
  };
}
