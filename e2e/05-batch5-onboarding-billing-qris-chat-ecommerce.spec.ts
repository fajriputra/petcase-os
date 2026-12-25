import { expect, test } from '@playwright/test';
import {
  API_BASE_URL,
  DEMO_PASSWORD,
  MINIMAL_VALID_PNG,
  assertNoCriticalErrors,
  attachQaTelemetry,
  findVisibleRawEnumTokens,
  humanPause,
  loginViaUi,
  selectComboboxOption,
  visitAndAuditPage,
} from './helpers/qa-audit';

test.describe('Batch 5 — Registrasi, Onboarding Trial, Downgrade, QRIS Statis, E-Commerce & Chat', () => {
  test('5A. Registrasi Baru -> Onboarding Trial 14 Hari -> Multi-Cabang -> Downgrade Terjadwal -> Anti-Abuse -> Hapus Akun', async ({
    page,
  }) => {
    const telemetry = attachQaTelemetry(page);
    const ts = Date.now().toString().slice(-6);
    const qaEmail = `qa.founder.${ts}@demo.petcare.test`;
    const orgName = `Klinik Uji QA ${ts}`;

    // 1. Registrasi akun baru dengan membawa intent paket CLINIC_PRO dari halaman harga
    await page.goto('/auth/register?plan=CLINIC_PRO', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/Uji Coba Gratis 14 Hari/i).first()).toBeVisible({
      timeout: 15_000,
    });
    await humanPause(page, 600);

    await page.locator('input[name="fullName"]').fill(`Founder QA ${ts}`);
    await page.locator('input[name="phone"]').fill('081234567891');
    await page.locator('input[name="email"]').fill(qaEmail);
    await page.locator('input[name="password"]').fill(DEMO_PASSWORD);
    await page.locator('input[name="confirmPassword"]').fill(DEMO_PASSWORD);
    await humanPause(page, 400);
    await page.getByRole('button', { name: /Daftar & Siapkan Bisnis/i }).click();

    await page.waitForURL(/\/onboarding/, { timeout: 25_000, waitUntil: 'commit' });
    await expect(page.getByRole('heading', { name: /Siapkan bisnis Anda/i })).toBeVisible({
      timeout: 15_000,
    });
    await humanPause(page, 700);

    // 2. Onboarding bisnis pertama -> Uji Coba Gratis 14 Hari
    await page.locator('input[name="name"]').fill(orgName);
    await selectComboboxOption(page, '#onb-city', /Bandung/i, 'Bandung');
    await humanPause(page, 500);
    await page.getByRole('button', { name: /Buat bisnis & mulai uji coba 14 hari/i }).click();

    await page.waitForURL(/\/org\/[^/]+\/dashboard/, { timeout: 25_000, waitUntil: 'commit' });
    const orgSlug = page.url().match(/\/org\/([^/]+)\//)?.[1] ?? '';
    expect(orgSlug).toBeTruthy();
    await humanPause(page, 800);

    // 3. Tambah cabang kedua di dalam batas kuota CLINIC_PRO (3 cabang)
    await visitAndAuditPage(page, `/org/${orgSlug}/settings/branches/new`, telemetry);
    await page.locator('input[name="code"]').fill(`BR${ts.slice(-3)}`);
    await page.locator('input[name="name"]').fill(`Cabang QA Kedua ${ts}`);
    await page.locator('input[name="address"]').fill('Jl. Dago Uji QA No. 45');
    await page.locator('input[name="phone"]').fill('081299990002');
    await page.getByRole('button', { name: /Simpan cabang/i }).click();
    await page.waitForURL(new RegExp(`/org/${orgSlug}/settings/branches$`), {
      timeout: 20_000,
      waitUntil: 'commit',
    });
    await expect(page.getByText(`Cabang QA Kedua ${ts}`).first()).toBeVisible({ timeout: 15_000 });
    await humanPause(page, 600);

    // 4. Cek halaman Langganan & Checkout Midtrans (termasuk kuota 2/3 cabang)
    await visitAndAuditPage(page, `/org/${orgSlug}/settings/subscription`, telemetry, {
      expectedText: /Checkout Langganan Pawsnora/i,
    });
    await expect(page.getByText(/2\s*\/\s*3|2 dari 3/i)).toBeVisible({ timeout: 15_000 });
    await humanPause(page, 500);

    // 5. Anti-Abuse Trial 2x: kembali ke /onboarding -> harus muncul banner Anti-Abuse (tanpa trial kedua)
    await visitAndAuditPage(page, '/onboarding', telemetry, {
      expectedText: /berlaku 1x untuk bisnis pertama per akun/i,
    });
    await page.locator('input[name="name"]').fill(`Bisnis Kedua QA ${ts}`);
    await selectComboboxOption(page, '#onb-city', /Jakarta Selatan/i, 'Jakarta Selatan');
    await page.getByRole('button', { name: /Buat bisnis & lanjut bayar/i }).click();
    await page.waitForURL(/\/org\/[^/]+\/settings\/subscription/, {
      timeout: 25_000,
      waitUntil: 'commit',
    });
    await humanPause(page, 700);

    // 6. Uji Hak Privasi UU PDP (/account-deletion): ajukan -> verifikasi masa tenggang -> batalkan
    await visitAndAuditPage(page, '/account-deletion', telemetry, {
      expectedText: /Permintaan Penghapusan Akun Mandiri/i,
    });
    const reasonArea = page.locator('textarea').first();
    if (await reasonArea.isVisible()) {
      await reasonArea.fill('Pengujian alur penghapusan akun mandiri UU PDP (akan dibatalkan).');
      await page.getByRole('button', { name: /Ajukan Penghapusan Akun/i }).click();
      await page.getByRole('button', { name: /Ya, jadwalkan penghapusan/i }).click();
      await expect(page.getByText(/Menunggu Masa Tenggang 14 Hari/i)).toBeVisible({
        timeout: 15_000,
      });
      await humanPause(page, 700);
      await page.getByRole('button', { name: /Batalkan Permintaan/i }).click();
      await expect(page.getByText(/berhasil dibatalkan/i)).toBeVisible({ timeout: 15_000 });
      await humanPause(page, 600);
    }

    // 7. Uji Downgrade Terjadwal (non-destruktif) pada Klinik Nusantara (status ACTIVE 3 cabang -> Starter 1 cabang)
    await page.context().clearCookies();
    await loginViaUi(page, 'pemilik@demo.petcare.test', DEMO_PASSWORD, /\/org\/klinik-nusantara\//);
    await visitAndAuditPage(page, '/org/klinik-nusantara/settings/subscription', telemetry, {
      expectedText: /Pilihan paket langganan/i,
    });
    const downgradeBtn = page.getByRole('button', { name: /Downgrade Paket/i }).first();
    if (await downgradeBtn.isVisible()) {
      await downgradeBtn.click();
      await expect(page.getByText(/Penyesuaian Kuota Cabang Otomatis/i)).toBeVisible({
        timeout: 10_000,
      });
      await humanPause(page, 700);
      await page.getByLabel(/Jadwalkan di Akhir Periode/i).check();
      await page.getByRole('button', { name: /Ya, jadwalkan downgrade/i }).click();
      await expect(page.getByText(/Downgrade terjadwal ke paket/i)).toBeVisible({
        timeout: 15_000,
      });
      await humanPause(page, 800);
      // Langsung batalkan jadwal downgrade agar akun demo Klinik Nusantara tetap utuh
      await page.getByRole('button', { name: /Batalkan Jadwal Downgrade/i }).click();
      await expect(page.getByText(/Jadwal downgrade paket telah dibatalkan/i)).toBeVisible({
        timeout: 15_000,
      });
      await humanPause(page, 600);
    }

    assertNoCriticalErrors(telemetry, 'Batch 5A');
  });

  test('5B. QRIS Statis Cabang, Manajemen E-Commerce (Pesanan/Booking/Balas Ulasan) & Live Chat 2-Arah', async ({
    page,
  }) => {
    const telemetry = attachQaTelemetry(page);
    const ts = Date.now().toString().slice(-5);

    // 1. Login Pemilik Klinik Nusantara -> Edit Cabang Utama -> Pastikan QRIS Statis & Galeri Cabang berjalan mulus
    await loginViaUi(page, 'pemilik@demo.petcare.test', DEMO_PASSWORD, /\/org\/klinik-nusantara\//);
    await visitAndAuditPage(page, '/org/klinik-nusantara/settings/branches', telemetry, {
      expectedText: /Kemang Utama/i,
    });
    const editBranchLink = page.getByRole('link', { name: /Atur|Ubah|Detail/i }).first();
    if (await editBranchLink.isVisible()) {
      await editBranchLink.click();
      await page.waitForURL(/\/settings\/branches\/[^/]+\/edit/, {
        timeout: 15_000,
        waitUntil: 'commit',
      });
      await expect(page.getByText(/QRIS statis cabang/i)).toBeVisible({ timeout: 15_000 });
      await humanPause(page, 600);

      // Uji unggah gambar QRIS statis PNG valid
      const qrisFileInput = page.locator('input[type="file"][accept*="image"]').first();
      if ((await qrisFileInput.count()) > 0) {
        await qrisFileInput.setInputFiles({
          name: `qris-kemang-${ts}.png`,
          mimeType: 'image/png',
          buffer: MINIMAL_VALID_PNG,
        });
        await expect(page.getByText(/QRIS statis cabang berhasil disimpan/i)).toBeVisible({
          timeout: 20_000,
        });
        await humanPause(page, 700);
      }
    }

    // 2. E-Commerce Dashboard: Kelola Pesanan, Konfirmasi/Konversi Booking Online, dan Balas Ulasan
    await visitAndAuditPage(page, '/org/klinik-nusantara/ecommerce', telemetry);
    await humanPause(page, 500);

    // Tab 1: Pesanan & Kurir — perbarui status jika ada pesanan non-terminal
    const updateOrderBtn = page.getByRole('button', { name: /Perbarui Status/i }).first();
    if (await updateOrderBtn.isVisible()) {
      await updateOrderBtn.click();
      await expect(page.getByText(/Status pesanan toko online berhasil diperbarui/i)).toBeVisible({
        timeout: 15_000,
      });
      await humanPause(page, 600);
    }

    // Tab 2: Booking Online Masuk — konfirmasi atau konversi ke Janji Temu kalender
    await page.getByRole('tab', { name: /Booking Online Masuk/i }).click();
    await humanPause(page, 600);
    const confirmBookingBtn = page.getByRole('button', { name: /^Konfirmasi$/i }).first();
    if (await confirmBookingBtn.isVisible()) {
      await confirmBookingBtn.click();
      await expect(page.getByText(/booking online dikonfirmasi/i)).toBeVisible({ timeout: 15_000 });
      await humanPause(page, 500);
    }
    const convertBookingBtn = page.getByRole('button', { name: /Konversi ke Janji Temu/i }).first();
    if (await convertBookingBtn.isVisible()) {
      await convertBookingBtn.click();
      await expect(page.getByText(/berhasil dikonversi menjadi Janji Temu/i)).toBeVisible({
        timeout: 15_000,
      });
      await humanPause(page, 600);
    }

    // Tab 3: Ulasan Pelanggan — balas ulasan jika ada yang belum dibalas
    await page.getByRole('tab', { name: /Ulasan Pelanggan/i }).click();
    await humanPause(page, 600);
    const replyInput = page.getByPlaceholder(/Tulis balasan resmi/i).first();
    if (await replyInput.isVisible()) {
      await replyInput.fill(
        `Terima kasih banyak atas kepercayaannya kepada Klinik Nusantara! (#${ts})`,
      );
      await page
        .getByRole('button', { name: /Kirim Balasan|Balas/i })
        .first()
        .click();
      await expect(page.getByText(/Balasan ulasan berhasil diterbitkan/i)).toBeVisible({
        timeout: 15_000,
      });
      await humanPause(page, 600);
    }

    // Tab 4: Pengaturan Direktori & Toko (audit enum bebas underscore)
    await page.getByRole('tab', { name: /Pengaturan Direktori & Toko/i }).click();
    await humanPause(page, 600);
    const rawEnums = await findVisibleRawEnumTokens(page);
    expect(rawEnums, `Token enum mentah di /ecommerce: ${rawEnums.join(', ')}`).toEqual([]);

    // 3. Live Chat 2-Arah: Nadia (Pawrent di /portal) kirim pesan -> Staf Klinik Nusantara balas di /chat
    await page.context().clearCookies();
    await loginViaUi(page, 'nadia.pawrent@demo.petcare.test', DEMO_PASSWORD, /\/portal/);
    await visitAndAuditPage(page, '/portal', telemetry, { expectedText: /Portal Anabul/i });

    const chatTab = page.getByRole('button', { name: /Chat & Tele-Triage/i }).first();
    if (await chatTab.isVisible()) {
      await chatTab.click();
      await humanPause(page, 600);
      const chatInput = page
        .locator(
          'input[placeholder*="Tulis pesan"], input[placeholder*="Balas"], textarea[placeholder*="pesan"]',
        )
        .first();
      if (await chatInput.isVisible({ timeout: 5000 }).catch(() => false)) {
        const msgFromPawrent = `Halo dok, cek kesiapan vaksin Milo siang ini ya (#${ts})`;
        await chatInput.fill(msgFromPawrent);
        await page.getByRole('button', { name: /Kirim/i }).first().click();
        await expect(page.getByText(msgFromPawrent)).toBeVisible({ timeout: 15_000 });
        await humanPause(page, 700);
      }
    }

    // Login kembali sebagai Staf Klinik Nusantara dan balas pesan di /chat
    await page.context().clearCookies();
    await loginViaUi(page, 'pemilik@demo.petcare.test', DEMO_PASSWORD, /\/org\/klinik-nusantara\//);
    await visitAndAuditPage(page, '/org/klinik-nusantara/chat', telemetry);
    const staffChatInput = page
      .locator(
        'input[placeholder*="Balas"], input[placeholder*="pesan"], textarea[placeholder*="pesan"]',
      )
      .first();
    if (await staffChatInput.isVisible()) {
      const replyFromStaff = `Halo Kak Nadia, jadwal vaksin Milo sudah siap di ruang periksa 1 (#${ts})`;
      await staffChatInput.fill(replyFromStaff);
      await page.getByRole('button', { name: /Kirim/i }).first().click();
      await expect(page.getByText(replyFromStaff)).toBeVisible({ timeout: 15_000 });
      await humanPause(page, 700);
    }

    // Cek API publik cabang masih 200 & bersih
    const storeRes = await page.request.get(
      `${API_BASE_URL}/public/branches/klinik-nusantara/MAIN`,
    );
    expect(storeRes.status()).toBe(200);

    assertNoCriticalErrors(telemetry, 'Batch 5B');
  });
});
