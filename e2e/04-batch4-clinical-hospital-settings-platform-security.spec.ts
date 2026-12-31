import { expect, test } from '@playwright/test';
import {
  API_BASE_URL,
  assertNoCriticalErrors,
  attachQaTelemetry,
  DEMO_PASSWORD,
  localDateTimeOffset,
  loginViaUi,
  selectComboboxOption,
  visitAndAuditPage,
} from './helpers/qa-audit';

const PLATFORM_ADMIN_EMAIL = process.env['PLATFORM_ADMIN_EMAIL'] ?? 'hellopawsnora@gmail.com';
const PLATFORM_ADMIN_PASSWORD = process.env['PLATFORM_ADMIN_PASSWORD'] ?? 'PawsnoraAdmin!2026';

test.describe('Batch 4 — Klinis/Lab/RS/Bedah CRUD, Peran Kustom, Anti-SSRF, Platform Admin & Worst-Case Security', () => {
  test('MED-01..06, ACC-01 & ADM-01..05: Full CRUD SOAP, Lab, Bangsal, Bedah, Peran Kustom & Anti-SSRF (RS Sentosa)', async ({
    page,
  }) => {
    const telemetry = attachQaTelemetry(page);
    const tag = Date.now().toString().slice(-5);

    await loginViaUi(page, 'direktur@rs-sentosa.test', undefined, /\/org\/rs-hewan-sentosa/);

    // 1. KLINIS: CREATE Kunjungan -> Detail SOAP -> Finalisasi
    await visitAndAuditPage(
      page,
      '/org/rs-hewan-sentosa/clinical/encounters/new?branch=JKT-PST',
      telemetry,
      { expectedText: 'Mulai kunjungan klinis baru' },
    );
    await selectComboboxOption(page, '#enc-pet', /Bruno/i);
    await page.locator('#enc-cc').fill(`Keluhan QA ${tag}: nafsu makan turun`);
    await page.getByRole('button', { name: /Buka catatan pemeriksaan/i }).click();
    await page.waitForURL(/\/clinical\/encounters\/[0-9a-f-]+/i, { waitUntil: 'commit' });
    await expect(page.locator('body')).toContainText('Lembar rekam medis (SOAP)', {
      timeout: 15_000,
    });
    // Isi SOAP S/O/A/P -> Simpan draf -> Finalisasi
    const soapTextareas = page.locator('textarea');
    if ((await soapTextareas.count()) >= 4) {
      await soapTextareas.nth(0).fill('Muntah ringan 1x pagi ini, masih responsif.');
      await soapTextareas.nth(1).fill('Suhu 38.6 C, mukosa normal, hidrasi baik.');
      await soapTextareas.nth(2).fill('Suspek gastritis ringan.');
      await soapTextareas.nth(3).fill('Pakan lunak 3 hari & observasi.');
      await page.getByRole('button', { name: /Simpan draf/i }).click();
      await page.waitForTimeout(500);
    }
    const finalizeBtn = page.getByRole('button', { name: /^Finalisasi$/i });
    if (await finalizeBtn.isVisible()) {
      await finalizeBtn.click();
      const confirmFinalize = page.getByRole('button', { name: /Ya, finalisasi|Konfirmasi/i }).first();
      if (await confirmFinalize.isVisible({ timeout: 2000 }).catch(() => false)) {
        await confirmFinalize.click();
      }
      await expect(page.locator('body')).toContainText(/Final|Amandemen/i, { timeout: 10_000 });
    }

    // Cek halaman klinis lain + Farmasi
    await visitAndAuditPage(
      page,
      '/org/rs-hewan-sentosa/clinical/vaccinations?branch=JKT-PST',
      telemetry,
      { expectedText: /Vaksinasi/i },
    );
    await visitAndAuditPage(
      page,
      '/org/rs-hewan-sentosa/clinical/referrals?branch=JKT-PST',
      telemetry,
      { expectedText: /Rujukan/i },
    );
    await visitAndAuditPage(
      page,
      '/org/rs-hewan-sentosa/clinical/discharges?branch=JKT-PST',
      telemetry,
      { expectedText: /Pulang|Ringkasan/i },
    );
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/pharmacy?branch=JKT-PST', telemetry, {
      expectedText: /Farmasi|Resep/i,
    });

    // 2. LABORATORIUM: CREATE Order Lab -> otomatis masuk halaman detail /laboratory/[id]
    await visitAndAuditPage(
      page,
      '/org/rs-hewan-sentosa/laboratory/new?branch=JKT-PST',
      telemetry,
      { expectedText: 'Order Pemeriksaan Laboratorium Baru' },
    );
    await selectComboboxOption(page, '#lab-pet', /Bruno/i);
    await page.locator('#lab-panel').fill(`Panel Hematologi QA ${tag}`);
    await page.getByRole('button', { name: /Buat Order Lab/i }).click();
    await page.waitForURL(/\/laboratory\/[0-9a-f-]+/i, { waitUntil: 'commit' });
    await expect(page.locator('body')).toContainText(`Panel Hematologi QA ${tag}`, {
      timeout: 15_000,
    });

    // 3. RAWAT INAP: CREATE Bangsal baru -> verifikasi tampil di /hospital + cek ICU/IGD
    await visitAndAuditPage(
      page,
      '/org/rs-hewan-sentosa/hospital/wards/new?branch=JKT-PST',
      telemetry,
      { expectedText: 'Tambah bangsal rawat inap' },
    );
    await page.locator('input[placeholder="WARD-ICU"]').fill(`QA-W-${tag}`);
    await page.locator('input[placeholder="Bangsal ICU Hewan"]').fill(`Bangsal QA ${tag}`);
    await page.getByRole('button', { name: /Simpan bangsal/i }).click();
    await page.waitForURL(/\/org\/rs-hewan-sentosa\/hospital(?:\?|$)/, { waitUntil: 'commit' });
    await expect(page.locator('body')).toContainText(`Bangsal QA ${tag}`, { timeout: 15_000 });

    await visitAndAuditPage(
      page,
      '/org/rs-hewan-sentosa/hospital-advanced?branch=JKT-PST',
      telemetry,
      { expectedText: /ICU|Bank Darah|Radiologi/i },
    );

    // 4. BEDAH 8-LANGKAH: CREATE Jadwal Bedah -> buka Detail Pembedahan
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/surgery/new?branch=JKT-PST', telemetry, {
      expectedText: 'Jadwalkan pembedahan',
    });
    await page.locator('form button[role="combobox"]').first().click();
    await page.getByRole('option', { name: /Bruno/i }).first().click();
    await page
      .locator('input[placeholder*="Sterilisasi"]')
      .fill(`Bedah Minor QA ${tag}`);
    await page.locator('input[type="datetime-local"]').fill(localDateTimeOffset(36));
    await page.getByRole('button', { name: /Simpan jadwal/i }).click();
    await page.waitForURL(/\/org\/rs-hewan-sentosa\/surgery(?:\?|$)/, { waitUntil: 'commit' });
    await expect(page.locator('body')).toContainText(`Bedah Minor QA ${tag}`, { timeout: 15_000 });
    const surgDetailLink = page
      .locator('a[href*="/surgery/"]')
      .filter({ hasText: new RegExp(`Bedah Minor QA ${tag}|Detail|Kelola`, 'i') })
      .first();
    if (await surgDetailLink.isVisible()) {
      await surgDetailLink.click();
      await page.waitForURL(/\/surgery\/[0-9a-f-]+/i, { waitUntil: 'commit' });
    }

    // 5. AI, Akuntansi GL, Laporan BI, Tata Kelola & 12 Notifikasi
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/intelligence?branch=JKT-PST', telemetry, {
      expectedText: /AI|Prediksi|EDI/i,
    });
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/accounting?branch=JKT-PST', telemetry, {
      expectedText: /Akuntansi|Bagan Akun|Jurnal/i,
    });
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/reports?branch=JKT-PST', telemetry, {
      expectedText: /Laporan/i,
    });
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/governance?branch=JKT-PST', telemetry, {
      expectedText: /Tata Kelola|Persetujuan|SOP/i,
    });
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/notifications?branch=JKT-PST', telemetry, {
      expectedText: /Notifikasi/i,
    });

    // 6. PENGATURAN: Peran Kustom CREATE + Detail + Anti-SSRF Webhook + Cabang/Staf/Integrasi
    await visitAndAuditPage(
      page,
      '/org/rs-hewan-sentosa/settings/roles/new?branch=JKT-PST',
      telemetry,
      { expectedText: 'Buat peran kustom baru' },
    );
    await page.locator('input[name="code"]').fill(`QA_AUD_${tag}`);
    await page.locator('input[name="name"]').fill(`Staf Audit QA ${tag}`);
    const firstPermCheckbox = page.locator('input[type="checkbox"]').first();
    if (await firstPermCheckbox.isVisible()) {
      await firstPermCheckbox.check();
    }
    await page.getByRole('button', { name: /Simpan|Buat peran/i }).first().click();
    await page.waitForURL(/\/org\/rs-hewan-sentosa\/settings\/roles(?:\?|$)/, {
      waitUntil: 'commit',
    });
    await expect(page.locator('body')).toContainText(`Staf Audit QA ${tag}`, { timeout: 15_000 });

    await visitAndAuditPage(
      page,
      '/org/rs-hewan-sentosa/settings/general?branch=JKT-PST',
      telemetry,
      { expectedText: 'RS Hewan Sentosa Medika' },
    );
    await visitAndAuditPage(
      page,
      '/org/rs-hewan-sentosa/settings/branches?branch=JKT-PST',
      telemetry,
      { expectedText: /Menteng/i },
    );
    await visitAndAuditPage(
      page,
      '/org/rs-hewan-sentosa/settings/catalogs?branch=JKT-PST',
      telemetry,
      { expectedText: /Katalog|Layanan/i },
    );
    await visitAndAuditPage(
      page,
      '/org/rs-hewan-sentosa/settings/staff?branch=JKT-PST',
      telemetry,
      { expectedText: /drh. Kevin Mahendra|Siti Aisyah/i },
    );
    await visitAndAuditPage(
      page,
      '/org/rs-hewan-sentosa/settings/staff/new?branch=JKT-PST',
      telemetry,
      { expectedText: /Undang Staf|Staf Baru/i },
    );
    await visitAndAuditPage(
      page,
      '/org/rs-hewan-sentosa/settings/integrations/credentials/new?branch=JKT-PST',
      telemetry,
      { expectedText: /Tambah kunci integrasi|Kunci akses/i },
    );
    await visitAndAuditPage(
      page,
      '/org/rs-hewan-sentosa/settings/integrations/whatsapp/new?branch=JKT-PST',
      telemetry,
      { expectedText: /WhatsApp/i },
    );

    // Worst-case ADM-05: SSRF Webhook http://127.0.0.1 wajib diblokir!
    await visitAndAuditPage(
      page,
      '/org/rs-hewan-sentosa/settings/integrations/webhooks/new?branch=JKT-PST',
      telemetry,
      { expectedText: /Webhook/i },
    );
    const urlInput = page.locator('input[type="url"], input[placeholder*="https://" i]').first();
    await urlInput.fill('http://127.0.0.1:3001/internal');
    await page.getByRole('button', { name: /Simpan|Daftarkan/i }).first().click();
    await expect(page.locator('body')).toContainText(/HTTPS|lokal|privat|tidak valid|diblokir/i);

    // 7. Uji Role Dokter Hewan (drh.bedah) lintas 2 cabang (Jakarta & Surabaya)
    await page.context().clearCookies();
    await loginViaUi(page, 'drh.bedah@rs-sentosa.test', undefined, /\/org\/rs-hewan-sentosa/);
    await visitAndAuditPage(
      page,
      '/org/rs-hewan-sentosa/clinical/encounters?branch=JKT-PST',
      telemetry,
      { expectedText: /Rekam Medis|Kunjungan/i },
    );
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/surgery?branch=SBY-TMR', telemetry, {
      expectedText: /Bedah|Operasi/i,
    });

    assertNoCriticalErrors(telemetry, 'Batch 4 Klinis, RS, Bedah & Pengaturan');
  });

  test('PLT-01..04, PRT-04 & WC-01..06: Pemilik SaaS /platform, Mobile Bearer/Push/Replay, IDOR, Cross-Webhook, Magic-Byte & Rate Limit 429', async ({
    page,
    request,
  }) => {
    const telemetry = attachQaTelemetry(page);

    // 1. Pemilik SaaS (/platform)
    await page.goto('/auth/login', { waitUntil: 'domcontentloaded' });
    const submitBtn = page.getByRole('button', { name: /^Masuk$/ });
    await expect(submitBtn).toBeEnabled();
    await page.locator('input[name="email"]').fill(PLATFORM_ADMIN_EMAIL);
    await page.locator('input[name="password"]').fill(PLATFORM_ADMIN_PASSWORD);
    await submitBtn.click();
    await page.waitForTimeout(1500);

    if (page.url().includes('/platform')) {
      for (const pRoute of [
        '/platform',
        '/platform/tenants',
        '/platform/cms',
        '/platform/audit-logs',
        '/platform/diagnostics',
      ]) {
        const res = await page.goto(pRoute, { waitUntil: 'domcontentloaded' });
        expect(res?.status() ?? 200).toBeLessThan(500);
      }
      await page.goto('/me/security', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('a[href="/platform"]').first()).toBeVisible();
    }

    // 2. PRT-04 Mobile Bearer Auth + Device Push Token + Refresh Replay Revocation
    const mobileLogin = await request.post(`${API_BASE_URL}/auth/login`, {
      data: {
        email: 'nadia.pawrent@demo.petcare.test',
        password: DEMO_PASSWORD,
        transport: 'BEARER',
      },
    });
    expect(mobileLogin.status()).toBe(200);
    const { access_token: accessToken, refresh_token: refreshToken1 } = (
      (await mobileLogin.json()) as { data: { access_token: string; refresh_token: string } }
    ).data;

    const meRes = await request.get(`${API_BASE_URL}/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(meRes.status()).toBe(200);
    expect(((await meRes.json()) as { data: { transport: string } }).data.transport).toBe('BEARER');

    const pushToken = `qa-fcm-${Date.now()}`;
    const devCreate = await request.post(`${API_BASE_URL}/me/devices`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: {
        platform: 'ANDROID',
        provider: 'FCM',
        push_token: pushToken,
        device_name: 'Pixel 9 QA',
        app_version: '1.0.0',
      },
    });
    expect([200, 201]).toContain(devCreate.status());
    const devId = ((await devCreate.json()) as { data: { id: string } }).data.id;

    // Idempotent re-register + list + delete
    const devUpsert = await request.post(`${API_BASE_URL}/me/devices`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: {
        platform: 'ANDROID',
        provider: 'FCM',
        push_token: pushToken,
        device_name: 'Pixel 9 QA v2',
        app_version: '1.0.1',
      },
    });
    expect([200, 201]).toContain(devUpsert.status());
    expect(
      (
        await request.get(`${API_BASE_URL}/me/devices`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await request.delete(`${API_BASE_URL}/me/devices/${devId}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        })
      ).status(),
    ).toBe(200);

    // Refresh + Replay Attack -> 401
    expect(
      (
        await request.post(`${API_BASE_URL}/auth/refresh`, {
          data: { refresh_token: refreshToken1, transport: 'BEARER' },
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await request.post(`${API_BASE_URL}/auth/refresh`, {
          data: { refresh_token: refreshToken1, transport: 'BEARER' },
        })
      ).status(),
    ).toBe(401);

    // 3. WC-01 Cross-Tenant IDOR -> 403
    const ownerProToken = (
      (await (
        await request.post(`${API_BASE_URL}/auth/login`, {
          data: { email: 'pemilik@demo.petcare.test', password: DEMO_PASSWORD, transport: 'BEARER' },
        })
      ).json()) as { data: { access_token: string } }
    ).data.access_token;
    const ownerRsToken = (
      (await (
        await request.post(`${API_BASE_URL}/auth/login`, {
          data: { email: 'direktur@rs-sentosa.test', password: DEMO_PASSWORD, transport: 'BEARER' },
        })
      ).json()) as { data: { access_token: string } }
    ).data.access_token;
    const rsOrgId = (
      (await (
        await request.get(`${API_BASE_URL}/me/organizations`, {
          headers: { Authorization: `Bearer ${ownerRsToken}` },
        })
      ).json()) as { data: Array<{ id: string }> }
    ).data[0]!.id;

    expect(
      (
        await request.get(`${API_BASE_URL}/customers`, {
          headers: { Authorization: `Bearer ${ownerProToken}`, 'X-Organization-Id': rsOrgId },
        })
      ).status(),
    ).toBe(403);

    // 4. WC-02 Cross-Webhook Tenant -> SaaS escalation -> 401/403
    const fakeSubHook = await request.post(
      `${API_BASE_URL}/webhooks/payments/coolpay/klinik-nusantara`,
      {
        headers: {
          'X-CoolPay-Signature': `sha256=${'0'.repeat(64)}`,
        },
        data: {
          event: 'payment.succeeded',
          reference: 'TEST-FAKE-999999',
          merchant_ref: 'PCSUB-FAKE-999999',
          amount: 799000,
          status: 'PAID',
        },
      },
    );
    expect([401, 403]).toContain(fakeSubHook.status());

    // 5. WC-06 Malicious SVG/JPG upload magic-byte rejection -> 400/404/422
    const badProof = await request.post(
      `${API_BASE_URL}/public/storefront/orders/ORD-NONEXISTENT-QA/payment-proof`,
      {
        data: {
          filename: 'malicious.jpg',
          mime_type: 'image/jpeg',
          base64_data: Buffer.from('<svg onload=alert(1)>xss</svg>').toString('base64'),
        },
      },
    );
    expect([400, 404, 422]).toContain(badProof.status());

    // 6. WC-04 Public Rate Limit Burst -> 429 + Retry-After
    const testIp = `203.0.113.${Math.floor(Math.random() * 200) + 20}`;
    let hit429 = false;
    for (let i = 0; i < 8; i += 1) {
      const r = await request.post(`${API_BASE_URL}/public/reviews`, {
        headers: { 'x-enforce-rate-limit': '1', 'x-forwarded-for': testIp },
        data: {
          org_slug: 'klinik-nusantara',
          branch_code: 'MAIN',
          customer_name: `RateLimit QA ${i}`,
          rating: 5,
          source_reference: 'ORD-INVALID-RATE-LIMIT',
          comment: 'Tes rate limit',
        },
      });
      if (r.status() === 429) {
        hit429 = true;
        expect(Number(r.headers()['retry-after'] ?? '0')).toBeGreaterThan(0);
        break;
      }
    }
    expect(hit429).toBe(true);

    assertNoCriticalErrors(telemetry, 'Batch 4 Platform & Worst-Case Security');
  });
});
