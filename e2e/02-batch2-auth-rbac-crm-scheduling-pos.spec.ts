import { expect, test } from '@playwright/test';
import {
  assertNoCriticalErrors,
  attachQaTelemetry,
  localDateTimeOffset,
  loginViaUi,
  selectComboboxOption,
  selectFirstValidComboboxOption,
  visitAndAuditPage,
} from './helpers/qa-audit';

test.describe('Batch 2 — Auth/RBAC Multi-Bisnis, CRM CRUD+Edit, Pasien 360, Jadwal Anti-Bentrok, Antrean & POS Penuh', () => {
  test('AUT-01..04, BIL-01..04 & DSH-01..02: Multi-Bisnis, Isolasi Cabang, Starter Lock & Trial 14 Hari', async ({
    page,
  }) => {
    const telemetry = attachQaTelemetry(page);

    // 1. Negative login (akun palsu)
    await page.goto('/auth/login', { waitUntil: 'domcontentloaded' });
    const submitBtn = page.getByRole('button', { name: /^Masuk$/ });
    await expect(submitBtn).toBeEnabled();
    await page.locator('input[name="email"]').fill('tidak.ada.qa@invalid.test');
    await page.locator('input[name="password"]').fill('SalahPassword#1');
    await submitBtn.click();
    await expect(page.locator('body')).toContainText(/salah|gagal|tidak valid/i);
    // Pastikan URL tidak pernah membocorkan password
    expect(page.url()).not.toContain('password=');

    await visitAndAuditPage(page, '/auth/forgot-password', telemetry, {
      expectedText: /Lupa kata sandi|Reset/i,
    });
    await visitAndAuditPage(page, '/auth/register', telemetry, { expectedText: /Daftar/i });

    // 2. OWNER_PRO: 3 cabang, Guest Guard, Langganan Midtrans (zero CLINIC_PRO), audit-logs & platform blocked
    await loginViaUi(page, 'pemilik@demo.petcare.test', undefined, /\/org\/klinik-nusantara/);
    await page.goto('/auth/login', { waitUntil: 'domcontentloaded' });
    await page.waitForURL((u) => !u.pathname.startsWith('/auth/login'), {
      timeout: 15_000,
      waitUntil: 'commit',
    });

    await visitAndAuditPage(page, '/org/klinik-nusantara/dashboard?branch=MAIN', telemetry, {
      expectedText: /Kemang/i,
    });
    await visitAndAuditPage(page, '/org/klinik-nusantara/dashboard?branch=BNT', telemetry, {
      expectedText: /Bintaro/i,
    });
    await visitAndAuditPage(page, '/org/klinik-nusantara/dashboard?branch=BDG', telemetry, {
      expectedText: /Dago|Bandung/i,
    });
    await visitAndAuditPage(page, '/org/klinik-nusantara/overview', telemetry, {
      expectedText: /Ringkasan|Cabang/i,
    });
    await visitAndAuditPage(page, '/org/klinik-nusantara/settings/subscription', telemetry, {
      expectedText: /Klinik Hewan Pro/i,
    });
    expect(await page.locator('body').innerText()).not.toContain('Penyedia gateway');

    await page.goto('/org/klinik-nusantara/audit-logs', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(/Khusus Pemilik|Akses|tidak memiliki izin/i);

    await page.goto('/platform', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(/Pemilik SaaS|Akses terbatas|tidak memiliki/i);
    await visitAndAuditPage(page, '/me/security', telemetry, {
      expectedText: /Autentikasi Dua Faktor|MFA|Passkey/i,
    });

    // 3. Isolasi Cabang Kasir Bintaro (hanya BNT)
    await page.context().clearCookies();
    await loginViaUi(page, 'kasir.bintaro@demo.petcare.test', undefined, /\/org\/klinik-nusantara/);
    await visitAndAuditPage(page, '/org/klinik-nusantara/pos?branch=BNT', telemetry, {
      expectedText: /Kasir|POS/i,
    });
    await page.goto('/org/klinik-nusantara/settings/roles', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(
      /tidak tersedia untuk peran Anda|tidak memiliki izin|Akses ditolak/i,
    );

    // 4. PETSHOP_STARTER (Meow & Woof) mengunci Klinis, Farmasi, RS, AI
    await page.context().clearCookies();
    await loginViaUi(page, 'owner@meowwoof.test', undefined, /\/org\/meow-woof-petshop/);
    await visitAndAuditPage(page, '/org/meow-woof-petshop/pet-services', telemetry, {
      expectedText: /Grooming|Kitten Nursery/i,
    });
    for (const locked of [
      '/org/meow-woof-petshop/clinical/encounters',
      '/org/meow-woof-petshop/pharmacy',
      '/org/meow-woof-petshop/hospital',
      '/org/meow-woof-petshop/intelligence',
    ]) {
      await page.goto(locked, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).toContainText(/Upgrade|tidak termasuk|terkunci|paket/i);
    }

    // 5. TRIALING 14 Hari (Pawtopia Hotel & Spa — 2 cabang)
    await page.context().clearCookies();
    await loginViaUi(page, 'owner@pawtopia.test', undefined, /\/org\/pawtopia-hotel/);
    await visitAndAuditPage(page, '/org/pawtopia-hotel/dashboard?branch=YGY-SLM', telemetry, {
      expectedText: /Pawtopia|Uji Coba|Trial/i,
    });
    await visitAndAuditPage(page, '/org/pawtopia-hotel/dashboard?branch=SMG-TGH', telemetry, {
      expectedText: /Semarang/i,
    });

    assertNoCriticalErrors(telemetry, 'Batch 2 Auth, RBAC & Entitlements');
  });

  test('CRM-01..02, SCH-01..02 & POS-01..03: Create+Edit Pelanggan, Pasien 360, Jadwal Anti-Bentrok, Antrean & POS Shift+Transaksi', async ({
    page,
  }) => {
    const telemetry = attachQaTelemetry(page);
    const tag = Date.now().toString().slice(-5);
    const custName = `QA Budi ${tag}`;
    const custNameEdited = `QA Budi ${tag} Diedit`;
    const petName = `QA Kucing ${tag}`;

    await loginViaUi(page, 'pemilik@demo.petcare.test', undefined, /\/org\/klinik-nusantara/);

    // 1. CRM CREATE Pelanggan
    await visitAndAuditPage(page, '/org/klinik-nusantara/customers/new?branch=MAIN', telemetry, {
      expectedText: 'Informasi pelanggan baru',
    });
    await page.locator('#cust-full-name').fill(custName);
    await page.locator('#cust-phone').fill(`081377${tag}1`);
    await page.locator('#cust-email').fill(`qa.budi.${tag}@test.local`);
    await page.locator('#cust-addr').fill('Jl. Kemang Selatan No. 99');
    await page.getByRole('button', { name: /Simpan/i }).click();
    await page.waitForURL(/\/org\/klinik-nusantara\/customers/, { waitUntil: 'commit' });
    await expect(page.locator('body')).toContainText(custName, { timeout: 15_000 });

    // 2. CRM EDIT Pelanggan
    const custRow = page.locator('tr').filter({ hasText: custName }).first();
    const editLink = custRow.locator('a[href*="/edit"]').first();
    await expect(editLink).toBeVisible();
    await editLink.click();
    await page.waitForURL(/\/customers\/[0-9a-f-]+\/edit/i, { waitUntil: 'commit' });
    await expect(page.locator('#cust-full-name')).toHaveValue(custName, { timeout: 10_000 });
    await page.locator('#cust-full-name').fill(custNameEdited);
    await page.getByRole('button', { name: /Simpan/i }).click();
    await page.waitForURL(/\/org\/klinik-nusantara\/customers(?:\?|$)/, { waitUntil: 'commit' });
    await expect(page.locator('body')).toContainText(custNameEdited, { timeout: 15_000 });

    // 3. PASIEN CREATE + DETAIL PASIEN 360 (klik tab)
    await visitAndAuditPage(page, '/org/klinik-nusantara/patients/new?branch=MAIN', telemetry, {
      expectedText: 'Data pasien hewan baru',
    });
    await selectComboboxOption(page, '#pet-owner', new RegExp(custNameEdited));
    await page.locator('#pet-name').fill(petName);
    await selectComboboxOption(page, '#pet-species', /Kucing/i);
    await page.getByRole('button', { name: /Simpan/i }).click();
    await page.waitForURL(/\/org\/klinik-nusantara\/patients/, { waitUntil: 'commit' });
    await expect(page.locator('body')).toContainText(petName, { timeout: 15_000 });

    await page.locator('a[href*="/patients/"]').filter({ hasText: petName }).first().click();
    await page.waitForURL(/\/patients\/[0-9a-f-]+/i, { waitUntil: 'commit' });
    await expect(page.locator('body')).toContainText(petName);
    for (const tabName of [/Berat/i, /Kepemilikan/i, /Linimasa/i]) {
      const t = page.getByRole('tab', { name: tabName }).first();
      if (await t.isVisible()) {
        await t.click();
      }
    }

    // 4. JANJI TEMU CREATE + ANTI-BENTROK (GIST Exclusion)
    const randHour = 48 + (Number(tag) % 400);
    const slotStart = localDateTimeOffset(randHour);
    const slotEnd = localDateTimeOffset(randHour + 1);

    await visitAndAuditPage(page, '/org/klinik-nusantara/appointments/new?branch=MAIN', telemetry, {
      expectedText: 'Buat janji temu baru',
    });
    await selectComboboxOption(page, '#appt-pet', new RegExp(petName));
    await selectFirstValidComboboxOption(page, '#appt-svc');
    const chosenResource = await selectFirstValidComboboxOption(page, '#appt-res');
    await page.locator('#appt-start').fill(slotStart);
    await page.locator('#appt-end').fill(slotEnd);
    await page.getByRole('button', { name: /Simpan|Jadwalkan/i }).click();
    await page.waitForURL(/\/org\/klinik-nusantara\/appointments(?:\?|$)/, { waitUntil: 'commit' });
    await expect(page.locator('body')).toContainText(petName, { timeout: 15_000 });

    // Negative: buat janji temu kedua di jam & sumber daya SAMA -> wajib ditolak bentrok!
    await visitAndAuditPage(page, '/org/klinik-nusantara/appointments/new?branch=MAIN', telemetry, {
      expectedText: 'Buat janji temu baru',
    });
    await selectComboboxOption(page, '#appt-pet', new RegExp(petName));
    await selectFirstValidComboboxOption(page, '#appt-svc');
    await selectComboboxOption(page, '#appt-res', chosenResource);
    await page.locator('#appt-start').fill(slotStart);
    await page.locator('#appt-end').fill(slotEnd);
    await page.getByRole('button', { name: /Simpan|Jadwalkan/i }).click();
    await expect(page.locator('body')).toContainText(/bertabrakan|bentrok|konflik/i, {
      timeout: 10_000,
    });

    // 5. ANTREAN CREATE + PANGGIL -> SELESAI
    await visitAndAuditPage(page, '/org/klinik-nusantara/queues/new?branch=MAIN', telemetry, {
      expectedText: 'Buat tiket antrean walk-in',
    });
    await selectComboboxOption(page, '#q-pet', new RegExp(petName));
    await page.locator('#q-prio').fill('8');
    await page.getByRole('button', { name: /Terbitkan tiket/i }).click();
    await page.waitForURL(/\/org\/klinik-nusantara\/queues(?:\?|$)/, { waitUntil: 'commit' });
    await expect(page.locator('body')).toContainText(petName, { timeout: 15_000 });
    const qRow = page.locator('tr, li, div').filter({ hasText: petName }).first();
    const callBtn = qRow.getByRole('button', { name: /Panggil/i }).first();
    if (await callBtn.isVisible()) {
      await callBtn.click();
      await page.waitForTimeout(400);
    }

    // 6. KASIR POS: Buka Shift -> Tambah Produk -> Bayar Tunai -> Riwayat -> Tutup Shift
    await visitAndAuditPage(page, '/org/klinik-nusantara/pos?branch=MAIN', telemetry, {
      expectedText: /Kasir|POS/i,
    });
    const openShiftBtn = page.getByRole('button', { name: /Buka sesi kas/i });
    if (await openShiftBtn.isVisible()) {
      await openShiftBtn.click();
      await expect(page.locator('body')).toContainText(/Sesi Kas OPEN/i, { timeout: 10_000 });
    }
    // Tambah produk ke keranjang POS
    const posProductBtn = page
      .locator('button')
      .filter({ hasText: /Royal Canin|Vitamin Bulu/i })
      .first();
    await expect(posProductBtn).toBeVisible({ timeout: 10_000 });
    await posProductBtn.click();
    await page.getByRole('button', { name: /Selesaikan|Bayar/i }).first().click();
    await expect(page.locator('body')).toContainText(/Transaksi .* selesai|Struk|Cetak/i, {
      timeout: 15_000,
    });

    // Cek Riwayat Penjualan POS
    await visitAndAuditPage(page, '/org/klinik-nusantara/pos/history?branch=MAIN', telemetry, {
      expectedText: /Riwayat|Penjualan/i,
    });

    // Tutup Sesi Kasir
    await visitAndAuditPage(page, '/org/klinik-nusantara/pos?branch=MAIN', telemetry, {
      expectedText: /Tutup sesi kas/i,
    });
    await page.getByRole('button', { name: /Tutup sesi kas/i }).click();
    await page.locator('input[placeholder*="Kas fisik"]').fill('500000');
    await page.getByRole('button', { name: /Tutup & hitung/i }).click();
    await expect(page.locator('body')).toContainText(/Sesi Kas Belum Dibuka/i, { timeout: 10_000 });

    assertNoCriticalErrors(telemetry, 'Batch 2 CRM, Jadwal, Antrean & POS');
  });
});
