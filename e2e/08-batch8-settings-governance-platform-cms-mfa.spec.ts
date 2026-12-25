import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import {
  DEMO_PASSWORD,
  assertNoCriticalErrors,
  attachQaTelemetry,
  findVisibleRawEnumTokens,
  generateTotpCode,
  humanPause,
  loginViaUi,
  visitAndAuditPage,
} from './helpers/qa-audit';

const PLATFORM_ADMIN_EMAIL = 'hellopawsnora@gmail.com';
const PLATFORM_ADMIN_PASSWORD = process.env['E2E_PLATFORM_PASSWORD'] ?? 'PawsnoraAdmin!2026';

/**
 * Bersihkan faktor MFA TOTP sementara milik akun Platform Admin lokal setelah tes selesai,
 * agar pengguna tidak terkunci dari login lokal saat menguji manual di browser.
 */
function resetPlatformAdminTestMfa(): void {
  try {
    execFileSync(
      process.execPath,
      [
        '-e',
        `
        const fs = require('node:fs');
        const path = require('node:path');
        const envPath = path.resolve(process.cwd(), '.env');
        if (fs.existsSync(envPath)) {
          for (const line of fs.readFileSync(envPath, 'utf8').split(/\\r?\\n/)) {
            const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
            if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
          }
        }
        const { Client } = require('./apps/api/node_modules/pg');
        (async () => {
          const client = new Client({ connectionString: process.env.DATABASE_URL });
          await client.connect();
          await client.query(
            'DELETE FROM mfa_factors WHERE user_id IN (SELECT id FROM users WHERE LOWER(email) = LOWER($1))',
            [${JSON.stringify(PLATFORM_ADMIN_EMAIL)}]
          );
          await client.end();
        })().catch((e) => { console.error(e); process.exit(1); });
      `,
      ],
      { stdio: 'inherit', timeout: 15_000 },
    );
  } catch (err) {
    console.warn('Peringatan pembersihan MFA sementara:', err);
  }
}

test.describe('Batch 8 — Pengaturan, Tata Kelola, Notifikasi, Laporan BI & Konsol Platform SaaS (MFA + CMS)', () => {
  test('8A. Pengaturan Umum, Katalog, Undang Staf, Kunci ORG_OWNER, SOP, Insiden, 12 Notifikasi & Laporan BI', async ({
    page,
  }) => {
    const telemetry = attachQaTelemetry(page);
    const ts = Date.now().toString().slice(-5);

    await loginViaUi(page, 'direktur@rs-sentosa.test', DEMO_PASSWORD, /\/org\/rs-hewan-sentosa\//);

    // 1. Pengaturan Umum & Katalog
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/settings/general', telemetry, {
      expectedText: /RS Hewan Sentosa Medika/i,
    });
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/settings/catalogs', telemetry);

    // 2. Undang Staf Baru
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/settings/staff/new', telemetry);
    await page.locator('input[name="fullName"]').fill(`Staf Uji QA ${ts}`);
    await page.locator('input[name="email"]').fill(`staf.qa.${ts}@rs-sentosa.test`);
    await page.getByRole('button', { name: /Kirim undangan/i }).click();
    await page.waitForURL(/\/org\/rs-hewan-sentosa\/settings\/staff$/, {
      timeout: 20_000,
      waitUntil: 'commit',
    });
    await page.getByPlaceholder(/Cari nama atau email staf/i).fill(`Staf Uji QA ${ts}`);
    await expect(page.getByText(`Staf Uji QA ${ts}`).first()).toBeVisible({ timeout: 15_000 });
    await humanPause(page, 600);

    // 3. Peran & RBAC: verifikasi ORG_OWNER tidak dapat diubah (terkunci permanen)
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/settings/roles', telemetry);
    const ownerCard = page
      .locator('tr, li, div.rounded-lg, div.rounded-xl')
      .filter({ hasText: /Pemilik Bisnis|ORG_OWNER/i })
      .first();
    const editOwnerLink = ownerCard.getByRole('link', { name: /Ubah|Edit/i }).first();
    if (await editOwnerLink.isVisible()) {
      await editOwnerLink.click();
      await expect(page.getByText(/Peran Pemilik Bisnis terlindungi permanen/i)).toBeVisible({
        timeout: 15_000,
      });
      await humanPause(page, 700);
    }

    // 4. Tata Kelola: Tambah Protokol SOP & Laporan Insiden Keselamatan
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/governance/protocols/new', telemetry);
    await page.getByPlaceholder('SOP-TRIASE-01').fill(`SOP-QA-${ts}`);
    await page.getByPlaceholder(/Masukkan judul protokol/i).fill(`Protokol Keselamatan QA ${ts}`);
    await page.getByRole('button', { name: /Simpan protokol/i }).click();
    await page.waitForURL(/\/org\/rs-hewan-sentosa\/governance$/, {
      timeout: 20_000,
      waitUntil: 'commit',
    });
    await page.getByRole('tab', { name: /Protokol & SOP/i }).click();
    await expect(page.getByText(`SOP-QA-${ts}`)).toBeVisible({ timeout: 15_000 });
    await humanPause(page, 600);

    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/governance/incidents/new', telemetry);
    await page.locator('textarea').first().fill(`Simulasi pelaporan insiden keselamatan QA ${ts}`);
    await page.getByRole('button', { name: /Kirim laporan/i }).click();
    await page.waitForURL(/\/org\/rs-hewan-sentosa\/governance$/, {
      timeout: 20_000,
      waitUntil: 'commit',
    });
    await humanPause(page, 600);

    // 5. Pusat Notifikasi (12 kategori preferensi + uji kirim in-app)
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/notifications', telemetry);
    const sendTestBtn = page.getByRole('button', { name: /Kirim Uji|Uji Notifikasi/i }).first();
    if (await sendTestBtn.isVisible()) {
      await sendTestBtn.click();
      await expect(page.getByText(/Notifikasi uji coba berhasil dikirim/i)).toBeVisible({
        timeout: 15_000,
      });
      await humanPause(page, 600);
    }
    const firstPref = page.locator('input[type="checkbox"]').first();
    if (await firstPref.isVisible()) {
      await firstPref.click();
      await expect(page.getByText(/Preferensi notifikasi diperbarui/i)).toBeVisible({
        timeout: 15_000,
      });
      await humanPause(page, 500);
    }

    // 6. Laporan BI & Valuasi Inventaris (FIFO/WAC)
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/reports', telemetry, {
      expectedText: /Laporan BI/i,
    });
    await humanPause(page, 600);

    assertNoCriticalErrors(telemetry, 'Batch 8A');
  });

  test('8B. Konsol Pemilik SaaS (/platform) — Aktivasi MFA TOTP Asli, CMS Artikel Live ke /guides, Tenant, Audit & Break-Glass', async ({
    page,
  }) => {
    const telemetry = attachQaTelemetry(page);
    const ts = Date.now().toString().slice(-5);
    const articleSlug = `panduan-uji-qa-${ts}`;
    const articleTitle = `Panduan Vaksinasi Uji QA ${ts}`;

    // Pastikan state MFA awal bersih sebelum mulai
    resetPlatformAdminTestMfa();

    try {
      // 1. Login Platform Admin -> cek gerbang wajib MFA di /platform
      await loginViaUi(page, PLATFORM_ADMIN_EMAIL, PLATFORM_ADMIN_PASSWORD, /\/platform/);
      await expect(page.getByText(/MFA|Autentikasi Dua Langkah|Aktifkan/i).first()).toBeVisible({
        timeout: 15_000,
      });
      await humanPause(page, 700);

      // 2. Aktivasi MFA TOTP ASLI di /me/security (baca secret Base32 -> hitung kode 6 digit RFC 6238 -> konfirmasi!)
      await visitAndAuditPage(page, '/me/security', telemetry, {
        expectedText: /Autentikasi Dua Langkah \(TOTP\)/i,
      });
      await page.getByRole('button', { name: /Aktifkan MFA TOTP|Atur Ulang TOTP/i }).click();
      const secretBox = page.locator('p.font-mono.select-all').first();
      await expect(secretBox).toBeVisible({ timeout: 15_000 });
      const base32Secret = (await secretBox.innerText()).trim();
      expect(base32Secret.length).toBeGreaterThanOrEqual(16);
      await humanPause(page, 700);

      const totpCode = generateTotpCode(base32Secret);
      await page.locator('#totp-code').fill(totpCode);
      await page.getByRole('button', { name: /Konfirmasi & Aktifkan/i }).click();
      await expect(page.getByText(/MFA TOTP.*aktif/i).first()).toBeVisible({ timeout: 15_000 });
      await humanPause(page, 800);

      // 3. Kembali ke /platform — sekarang penuh terbuka! Jalankan Siklus Worker
      await visitAndAuditPage(page, '/platform', telemetry, {
        expectedText: /Organisasi Bisnis/i,
      });
      await page.getByRole('button', { name: /Jalankan Siklus Worker/i }).click();
      await expect(page.getByText(/Siklus pemeliharaan worker/i)).toBeVisible({ timeout: 20_000 });
      await humanPause(page, 700);

      // 4. Tenant & Mitra Unggulan (/platform/tenants)
      await visitAndAuditPage(page, '/platform/tenants', telemetry, {
        expectedText: /Klinik Hewan Nusantara/i,
      });
      await page.getByPlaceholder(/Cari bisnis/i).fill('Klinik Hewan Nusantara');
      await expect(page.getByText(/Cabang Kemang Utama/i)).toBeVisible({ timeout: 10_000 });
      await humanPause(page, 700);

      // 5. CMS Dinamis (/platform/cms): Buat artikel -> Verifikasi LIVE di /guides/[slug] -> Hapus kembali agar bersih
      await visitAndAuditPage(page, '/platform/cms', telemetry, {
        expectedText: /Daftar Artikel Panduan/i,
      });
      await page.getByRole('button', { name: /Tulis Artikel Baru/i }).click();
      await page.locator('#cms-title').fill(articleTitle);
      await page.locator('#cms-slug').fill(articleSlug);
      await page
        .locator('#cms-summary')
        .fill('Ringkasan SEO pengujian otomatis CMS Pawsnora untuk panduan perawatan anabul.');
      await page.locator('#cms-auth-name').fill('drh. Rina Wijaya');
      await page.locator('#cms-auth-role').fill('Dokter Hewan Mitra');
      await page
        .locator('#cms-body')
        .fill(
          '## Persiapan Vaksinasi\nPastikan anabul sehat, tidak demam, dan sudah diberi obat cacing.\n- Bawa buku vaksin\n- Pantau suhu 24 jam pasca vaksin',
        );
      await page
        .locator('#cms-faq')
        .fill('Q: Usia minimal vaksin kucing?\nA: Mulai usia 8-9 minggu.');
      await page.getByRole('button', { name: /Simpan Artikel/i }).click();
      await expect(page.getByText(/Artikel panduan berhasil disimpan/i)).toBeVisible({
        timeout: 15_000,
      });
      await humanPause(page, 700);

      // Cek langsung di halaman publik /guides/[slug]
      await visitAndAuditPage(page, `/guides/${articleSlug}`, telemetry, {
        expectedText: articleTitle,
      });
      await humanPause(page, 800);

      // Kembali ke CMS: hapus artikel uji sementara & audit 2 tab CMS lainnya (Profil Situs + Paket & Midtrans)
      await visitAndAuditPage(page, '/platform/cms', telemetry);
      const tempRow = page.locator('div.rounded-xl').filter({ hasText: articleTitle }).first();
      await tempRow.getByRole('button', { name: /Hapus/i }).click();
      await expect(page.getByText(/Artikel panduan berhasil dihapus/i)).toBeVisible({
        timeout: 15_000,
      });
      await humanPause(page, 500);

      const cmsTabs = page.getByRole('tab');
      const cmsTabCount = await cmsTabs.count();
      for (let i = 1; i < cmsTabCount; i += 1) {
        await cmsTabs.nth(i).click();
        await humanPause(page, 600);
      }

      // 6. Log Audit Global & Diagnostik Break-Glass (/platform/audit-logs & /platform/diagnostics)
      await visitAndAuditPage(page, '/platform/audit-logs', telemetry);
      await visitAndAuditPage(page, '/platform/diagnostics', telemetry);

      const rawEnums = await findVisibleRawEnumTokens(page);
      expect(rawEnums, `Token enum mentah di /platform: ${rawEnums.join(', ')}`).toEqual([]);
      assertNoCriticalErrors(telemetry, 'Batch 8B');
    } finally {
      // Bersihkan MFA sementara di DB agar login dev Platform Admin tetap mudah digunakan
      resetPlatformAdminTestMfa();
    }
  });
});
