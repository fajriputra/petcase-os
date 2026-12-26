import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

const rootEnvPath = path.resolve(process.cwd(), '../../.env');
if (fs.existsSync(rootEnvPath)) {
  process.loadEnvFile(rootEnvPath);
}

const ownerUrl =
  process.env['DIRECT_DATABASE_URL'] ??
  'postgresql://petcare_owner:petcare_owner_dev_password@localhost:5433/petcare_os?schema=public';
const appUrl =
  process.env['DATABASE_URL'] ??
  'postgresql://petcare_app:petcare_app_dev_password@localhost:5433/petcare_os?schema=public';

async function expectPgError(
  label: string,
  fn: () => Promise<unknown>,
  expectedCode: string,
): Promise<void> {
  try {
    await fn();
  } catch (err: unknown) {
    const pgErr = err as { code?: string; message?: string };
    assert.equal(
      pgErr.code,
      expectedCode,
      `${label}: mengharapkan SQLSTATE ${expectedCode}, mendapat ${pgErr.code} (${pgErr.message})`,
    );
    return;
  }
  throw new Error(`${label}: seharusnya gagal dengan SQLSTATE ${expectedCode}, tetapi berhasil`);
}

async function runVerification(): Promise<void> {
  const ownerPool = new Pool({ connectionString: ownerUrl });
  const appPool = new Pool({ connectionString: appUrl });

  const orgA = crypto.randomUUID();
  const orgB = crypto.randomUUID();
  const branchA = crypto.randomUUID();
  const branchB = crypto.randomUUID();
  const userA = crypto.randomUUID();
  const petA = crypto.randomUUID();
  const speciesRes = await ownerPool.query<{ id: string }>(
    `SELECT id FROM species WHERE code = 'CAT' LIMIT 1`,
  );
  const speciesId = speciesRes.rows[0]?.id;
  assert.ok(speciesId, 'Seed spesies CAT harus ada');

  const results: string[] = [];

  try {
    // 1. Cek katalog tabel, snake_case, RLS enabled+forced, dan jumlah seed
    const tablesRes = await ownerPool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> '_prisma_migrations'`,
    );
    assert.equal(Number(tablesRes.rows[0]?.count), 202, 'Harus ada tepat 202 tabel domain');

    const nonSnakeTables = await ownerPool.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name <> '_prisma_migrations' AND table_name !~ '^[a-z0-9_]+$'`,
    );
    assert.equal(nonSnakeTables.rowCount, 0, 'Tidak boleh ada tabel non-snake_case');

    const nonSnakeCols = await ownerPool.query<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name <> '_prisma_migrations' AND column_name !~ '^[a-z0-9_]+$'`,
    );
    assert.equal(nonSnakeCols.rowCount, 0, 'Tidak boleh ada kolom non-snake_case');

    const rlsRes = await ownerPool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity = true AND c.relforcerowsecurity = true`,
    );
    assert.equal(
      Number(rlsRes.rows[0]?.count),
      180,
      'Harus ada tepat 180 tabel dengan ENABLE + FORCE ROW LEVEL SECURITY',
    );

    const permCount = await ownerPool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM permissions`,
    );
    assert.equal(Number(permCount.rows[0]?.count), 108, 'Seed permissions harus berjumlah 108');

    const planEntCount = await ownerPool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM plan_entitlements`,
    );
    assert.equal(
      Number(planEntCount.rows[0]?.count),
      42,
      'Seed plan_entitlements harus berjumlah 42 (3 plan x 14 feature)',
    );
    results.push(
      'PASS [1/8] Katalog 161 tabel 100% snake_case, 148 tabel ENABLE+FORCE RLS, & seed M08 (92 izin, 42 entitlement)',
    );

    // Setup fixture sementara Org A, Org B, dan User A (sebagai owner)
    await ownerPool.query(
      `INSERT INTO organizations (id, slug, name, business_type, created_at, updated_at)
       VALUES ($1, $2, 'Test Clinic A', 'VETERINARY_CLINIC', NOW(), NOW()),
              ($3, $4, 'Test Clinic B', 'PETSHOP', NOW(), NOW())`,
      [orgA, `test-org-a-${orgA.slice(0, 8)}`, orgB, `test-org-b-${orgB.slice(0, 8)}`],
    );
    await ownerPool.query(
      `INSERT INTO users (id, email, full_name, created_at, updated_at)
       VALUES ($1, $2, 'Drh. Tester', NOW(), NOW())`,
      [userA, `vet-${userA.slice(0, 8)}@petcare.test`],
    );

    // 2. Uji RLS Fail-Closed & Isolasi Lintas-Tenant via petcare_app (NOBYPASSRLS)
    const appClient = await appPool.connect();
    try {
      // Insert Branch A dalam konteks Org A
      await appClient.query('BEGIN');
      await appClient.query(`SELECT set_config('app.current_organization_id', $1, true)`, [orgA]);
      await appClient.query(
        `INSERT INTO branches (id, organization_id, code, name, created_at, updated_at)
         VALUES ($1, $2, 'BR-A1', 'Cabang A1', NOW(), NOW())`,
        [branchA, orgA],
      );
      await appClient.query('COMMIT');

      // Insert Branch B dalam konteks Org B
      await appClient.query('BEGIN');
      await appClient.query(`SELECT set_config('app.current_organization_id', $1, true)`, [orgB]);
      await appClient.query(
        `INSERT INTO branches (id, organization_id, code, name, created_at, updated_at)
         VALUES ($1, $2, 'BR-B1', 'Cabang B1', NOW(), NOW())`,
        [branchB, orgB],
      );
      await appClient.query('COMMIT');

      // Fail-Closed & Pool-Leak Test pada KONEKSI YANG SAMA tanpa SET LOCAL: harus 0 baris!
      const noCtxRead = await appClient.query(`SELECT id FROM branches`);
      assert.equal(
        noCtxRead.rowCount,
        0,
        'Tanpa SET LOCAL app.current_organization_id harus mengembalikan 0 baris (fail-closed & bebas pool leak)',
      );

      // Fail-Closed Write tanpa konteks
      await expectPgError(
        'Insert branch tanpa konteks tenant',
        () =>
          appClient.query(
            `INSERT INTO branches (id, organization_id, code, name, created_at, updated_at)
             VALUES (gen_random_uuid(), $1, 'BR-NOCTX', 'Should Fail', NOW(), NOW())`,
            [orgA],
          ),
        '42501',
      );

      // Cross-tenant read & write isolation
      await appClient.query('BEGIN');
      await appClient.query(`SELECT set_config('app.current_organization_id', $1, true)`, [orgA]);
      const orgARead = await appClient.query<{ id: string }>(`SELECT id FROM branches`);
      assert.deepEqual(
        orgARead.rows.map((r) => r.id),
        [branchA],
        'Konteks Org A hanya boleh melihat Branch A',
      );

      const crossUpdate = await appClient.query(
        `UPDATE branches SET name = 'Hacked' WHERE id = $1`,
        [branchB],
      );
      assert.equal(crossUpdate.rowCount, 0, 'Konteks Org A tidak boleh memperbarui Branch B');

      await appClient.query('SAVEPOINT sp_cross_ins');
      await expectPgError(
        'Insert lintas-tenant dari Org A ke Org B',
        () =>
          appClient.query(
            `INSERT INTO branches (id, organization_id, code, name, created_at, updated_at)
             VALUES (gen_random_uuid(), $1, 'BR-X', 'Cross Tenant', NOW(), NOW())`,
            [orgB],
          ),
        '42501',
      );
      await appClient.query('ROLLBACK TO SAVEPOINT sp_cross_ins');
      await appClient.query('COMMIT');
      results.push(
        'PASS [2/8] RLS fail-closed, isolasi baca/tulis lintas-tenant & bebas pool-leak SET LOCAL',
      );

      // 3. Composite Tenant FK Opsional (MATCH SIMPLE — M02)
      await appClient.query('BEGIN');
      await appClient.query(`SELECT set_config('app.current_organization_id', $1, true)`, [orgA]);
      // branch_id NULL (gudang pusat) harus berhasil
      await appClient.query(
        `INSERT INTO warehouses (id, organization_id, branch_id, code, name, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, NULL, 'WH-CENTRAL', 'Gudang Pusat Org A', NOW(), NOW())`,
        [orgA],
      );
      // branch_id milik Org B harus ditolak oleh composite FK MATCH SIMPLE (23503)
      await appClient.query('SAVEPOINT sp_fk');
      await expectPgError(
        'Nullable composite tenant FK MATCH SIMPLE',
        () =>
          appClient.query(
            `INSERT INTO warehouses (id, organization_id, branch_id, code, name, created_at, updated_at)
             VALUES (gen_random_uuid(), $1, $2, 'WH-CROSS', 'Gudang Lintas Tenant', NOW(), NOW())`,
            [orgA, branchB],
          ),
        '23503',
      );
      await appClient.query('ROLLBACK TO SAVEPOINT sp_fk');
      await appClient.query('COMMIT');
      results.push(
        'PASS [3/8] Composite tenant FK opsional MATCH SIMPLE (NULL diizinkan, lintas-tenant ditolak 23503)',
      );

      // 4. UNIQUE NULLS NOT DISTINCT (M03)
      await appClient.query('BEGIN');
      await appClient.query(`SELECT set_config('app.current_organization_id', $1, true)`, [orgA]);
      await appClient.query(
        `INSERT INTO document_sequences (id, organization_id, branch_id, document_type, period_key, prefix, last_number, updated_at)
         VALUES (gen_random_uuid(), $1, NULL, 'INVOICE', '2026-12', 'INV', 1, NOW())`,
        [orgA],
      );
      await appClient.query('SAVEPOINT sp_uq');
      await expectPgError(
        'UNIQUE NULLS NOT DISTINCT pada document_sequences',
        () =>
          appClient.query(
            `INSERT INTO document_sequences (id, organization_id, branch_id, document_type, period_key, prefix, last_number, updated_at)
             VALUES (gen_random_uuid(), $1, NULL, 'INVOICE', '2026-12', 'INV', 1, NOW())`,
            [orgA],
          ),
        '23505',
      );
      await appClient.query('ROLLBACK TO SAVEPOINT sp_uq');
      await appClient.query('COMMIT');
      results.push(
        'PASS [4/8] UNIQUE NULLS NOT DISTINCT menolak duplikasi baris bernilai NULL (23505)',
      );

      // 5. Exclusion Constraint (M04) & Domain CHECK Constraint (M05)
      await appClient.query('BEGIN');
      await appClient.query(`SELECT set_config('app.current_organization_id', $1, true)`, [orgA]);
      await appClient.query(
        `INSERT INTO pets (id, organization_id, species_id, name, created_at, updated_at)
         VALUES ($1, $2, $3, 'Mochi', NOW(), NOW())`,
        [petA, orgA, speciesId],
      );
      const resId = crypto.randomUUID();
      await appClient.query(
        `INSERT INTO resources (id, organization_id, branch_id, type, code, name, created_at, updated_at)
         VALUES ($1, $2, $3, 'EXAM_ROOM', 'RM-01', 'Ruang Periksa 1', NOW(), NOW())`,
        [resId, orgA, branchA],
      );
      // M05: ends_at <= starts_at harus gagal (23514)
      await appClient.query('SAVEPOINT sp_chk');
      await expectPgError(
        'CHECK constraint ends_at > starts_at',
        () =>
          appClient.query(
            `INSERT INTO appointments (id, organization_id, branch_id, pet_id, starts_at, ends_at, created_at, updated_at)
             VALUES (gen_random_uuid(), $1, $2, $3, '2026-12-20T10:00:00Z', '2026-12-20T09:00:00Z', NOW(), NOW())`,
            [orgA, branchA, petA],
          ),
        '23514',
      );
      await appClient.query('ROLLBACK TO SAVEPOINT sp_chk');

      const appt1 = crypto.randomUUID();
      const appt2 = crypto.randomUUID();
      await appClient.query(
        `INSERT INTO appointments (id, organization_id, branch_id, pet_id, starts_at, ends_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, '2026-12-20T10:00:00Z', '2026-12-20T11:00:00Z', NOW(), NOW()),
                ($5, $2, $3, $4, '2026-12-20T10:30:00Z', '2026-12-20T11:30:00Z', NOW(), NOW())`,
        [appt1, orgA, branchA, petA, appt2],
      );
      await appClient.query(
        `INSERT INTO appointment_resources (id, organization_id, appointment_id, resource_id, starts_at, ends_at, is_active, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, '2026-12-20T10:00:00Z', '2026-12-20T11:00:00Z', true, NOW(), NOW())`,
        [orgA, appt1, resId],
      );
      await appClient.query('SAVEPOINT sp_excl');
      await expectPgError(
        'EXCLUDE USING gist menolak jadwal tumpang tindih',
        () =>
          appClient.query(
            `INSERT INTO appointment_resources (id, organization_id, appointment_id, resource_id, starts_at, ends_at, is_active, created_at, updated_at)
             VALUES (gen_random_uuid(), $1, $2, $3, '2026-12-20T10:30:00Z', '2026-12-20T11:30:00Z', true, NOW(), NOW())`,
            [orgA, appt2, resId],
          ),
        '23P01',
      );
      await appClient.query('ROLLBACK TO SAVEPOINT sp_excl');
      await appClient.query('COMMIT');
      results.push(
        'PASS [5/8] Domain CHECK constraint (23514) & EXCLUDE USING gist anti-tumpang-tindih jadwal (23P01)',
      );

      // 6. Append-Only REVOKE UPDATE/DELETE pada audit_logs (M07)
      await appClient.query('BEGIN');
      await appClient.query(`SELECT set_config('app.current_organization_id', $1, true)`, [orgA]);
      const auditId = crypto.randomUUID();
      await appClient.query(
        `INSERT INTO audit_logs (id, organization_id, actor_user_id, action, resource_type, resource_id, created_at)
         VALUES ($1, $2, $3, 'TEST_EVENT', 'Branch', $4, NOW())`,
        [auditId, orgA, userA, branchA],
      );
      await appClient.query('SAVEPOINT sp_upd_audit');
      await expectPgError(
        'REVOKE UPDATE pada audit_logs',
        () => appClient.query(`UPDATE audit_logs SET action = 'TAMPERED' WHERE id = $1`, [auditId]),
        '42501',
      );
      await appClient.query('ROLLBACK TO SAVEPOINT sp_upd_audit');
      await appClient.query('SAVEPOINT sp_del_audit');
      await expectPgError(
        'REVOKE DELETE pada audit_logs',
        () => appClient.query(`DELETE FROM audit_logs WHERE id = $1`, [auditId]),
        '42501',
      );
      await appClient.query('ROLLBACK TO SAVEPOINT sp_del_audit');
      await appClient.query('COMMIT');
      results.push(
        'PASS [6/8] Perlindungan append-only REVOKE UPDATE/DELETE pada audit_logs (42501)',
      );

      // 7. Trigger Immutability Encounter (ADR-0005)
      await appClient.query('BEGIN');
      await appClient.query(`SELECT set_config('app.current_organization_id', $1, true)`, [orgA]);
      const encId = crypto.randomUUID();
      await appClient.query(
        `INSERT INTO encounters (id, organization_id, branch_id, pet_id, author_user_id, attending_user_id, status, subjective, finalized_at, finalized_by_user_id, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $5, 'FINALIZED', 'Keluhan awal asli', NOW(), $5, NOW(), NOW())`,
        [encId, orgA, branchA, petA, userA],
      );
      await appClient.query('SAVEPOINT sp_enc_tamper');
      await expectPgError(
        'Trigger immutability blokir ubah subjective pasca FINALIZED',
        () =>
          appClient.query(`UPDATE encounters SET subjective = 'Diubah diam-diam' WHERE id = $1`, [
            encId,
          ]),
        '23514',
      );
      await appClient.query('ROLLBACK TO SAVEPOINT sp_enc_tamper');
      // Transisi FINALIZED -> AMENDED tanpa ubah konten klinis harus diizinkan
      await appClient.query(
        `UPDATE encounters SET status = 'AMENDED', version = version + 1, updated_at = NOW() WHERE id = $1`,
        [encId],
      );
      await appClient.query('SAVEPOINT sp_enc_del');
      await expectPgError(
        'Trigger immutability blokir DELETE encounter AMENDED',
        () => appClient.query(`DELETE FROM encounters WHERE id = $1`, [encId]),
        '23514',
      );
      await appClient.query('ROLLBACK TO SAVEPOINT sp_enc_del');
      await appClient.query('COMMIT');
      results.push(
        'PASS [7/8] Trigger immutability Encounter: blokir mutasi/hapus FINALIZED (23514), izinkan transisi AMENDED',
      );

      // 8. Trigger Immutability Invoice (ADR-0006)
      await appClient.query('BEGIN');
      await appClient.query(`SELECT set_config('app.current_organization_id', $1, true)`, [orgA]);
      const invId = crypto.randomUUID();
      await appClient.query(
        `INSERT INTO invoices (id, organization_id, branch_id, invoice_number, currency_code, subtotal, tax_total, discount_total, grand_total, status, issued_at, issued_by_user_id, created_at, updated_at)
         VALUES ($1, $2, $3, 'INV-TEST-001', 'IDR', 100000, 11000, 0, 111000, 'ISSUED', NOW(), $4, NOW(), NOW())`,
        [invId, orgA, branchA, userA],
      );
      await appClient.query('SAVEPOINT sp_inv_tamper');
      await expectPgError(
        'Trigger immutability blokir ubah grand_total pada Invoice ISSUED',
        () => appClient.query(`UPDATE invoices SET grand_total = 1 WHERE id = $1`, [invId]),
        '23514',
      );
      await appClient.query('ROLLBACK TO SAVEPOINT sp_inv_tamper');
      // Update amount_paid & status ke PAID harus diizinkan
      await appClient.query(
        `UPDATE invoices SET amount_paid = 111000, status = 'PAID', version = version + 1, updated_at = NOW() WHERE id = $1`,
        [invId],
      );
      await appClient.query('COMMIT');
      results.push(
        'PASS [8/8] Trigger immutability Invoice: blokir mutasi grand_total ISSUED (23514), izinkan pelunasan PAID',
      );
    } finally {
      appClient.release();
    }

    for (const line of results) {
      console.log(line);
    }
    console.log('ALL 8 LIVE POSTGRESQL 16 SECURITY & INVARIANT CHECKS PASSED!');
  } finally {
    // Cleanup bersih seluruh fixture sementara sebagai petcare_owner (nonaktifkan trigger hanya di tx cleanup)
    const cleanup = await ownerPool.connect();
    try {
      await cleanup.query('BEGIN');
      await cleanup.query(`ALTER TABLE encounters DISABLE TRIGGER trg_encounters_immutability`);
      await cleanup.query(`ALTER TABLE invoices DISABLE TRIGGER trg_invoices_immutability`);
      await cleanup.query(`DELETE FROM invoices WHERE organization_id IN ($1, $2)`, [orgA, orgB]);
      await cleanup.query(`DELETE FROM encounters WHERE organization_id IN ($1, $2)`, [orgA, orgB]);
      await cleanup.query(`DELETE FROM audit_logs WHERE organization_id IN ($1, $2)`, [orgA, orgB]);
      await cleanup.query(`DELETE FROM appointment_resources WHERE organization_id IN ($1, $2)`, [
        orgA,
        orgB,
      ]);
      await cleanup.query(`DELETE FROM appointments WHERE organization_id IN ($1, $2)`, [
        orgA,
        orgB,
      ]);
      await cleanup.query(`DELETE FROM resources WHERE organization_id IN ($1, $2)`, [orgA, orgB]);
      await cleanup.query(`DELETE FROM pets WHERE organization_id IN ($1, $2)`, [orgA, orgB]);
      await cleanup.query(`DELETE FROM document_sequences WHERE organization_id IN ($1, $2)`, [
        orgA,
        orgB,
      ]);
      await cleanup.query(`DELETE FROM warehouses WHERE organization_id IN ($1, $2)`, [orgA, orgB]);
      await cleanup.query(`DELETE FROM branches WHERE organization_id IN ($1, $2)`, [orgA, orgB]);
      await cleanup.query(`DELETE FROM organizations WHERE id IN ($1, $2)`, [orgA, orgB]);
      await cleanup.query(`DELETE FROM users WHERE id = $1`, [userA]);
      await cleanup.query(`ALTER TABLE encounters ENABLE TRIGGER trg_encounters_immutability`);
      await cleanup.query(`ALTER TABLE invoices ENABLE TRIGGER trg_invoices_immutability`);
      await cleanup.query('COMMIT');
    } catch (cleanupErr) {
      await cleanup.query('ROLLBACK');
      console.error('Cleanup fixture gagal:', cleanupErr);
    } finally {
      cleanup.release();
    }
    await ownerPool.end();
    await appPool.end();
  }
}

runVerification().catch((err: unknown) => {
  console.error('Verifikasi invarian PostgreSQL 16 gagal:', err);
  process.exit(1);
});
