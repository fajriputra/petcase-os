import { expect, test } from '@playwright/test';
import {
  DEMO_PASSWORD,
  assertNoCriticalErrors,
  attachQaTelemetry,
  findVisibleRawEnumTokens,
  humanPause,
  localDateTimeOffset,
  loginViaUi,
  selectComboboxOption,
  selectFirstValidComboboxOption,
  visitAndAuditPage,
} from './helpers/qa-audit';

test.describe('Batch 6 — Keuangan, Akuntansi Double-Entry, Inventaris Lanjutan & Pet Hotel Penuh', () => {
  test('6A. Finance (Faktur, Voucher Promo, Loyalitas) & Akuntansi Double-Entry (COA, Jurnal, Posting, Balik, Neraca, e-Faktur)', async ({
    page,
  }) => {
    const telemetry = attachQaTelemetry(page);
    const ts = Date.now().toString().slice(-5);

    await loginViaUi(page, 'direktur@rs-sentosa.test', DEMO_PASSWORD, /\/org\/rs-hewan-sentosa\//);

    // 1. Finance: Faktur + Voucher Promo + Program Loyalitas
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/finance', telemetry);
    await humanPause(page, 500);

    await page.getByRole('tab', { name: /Promo & Loyalitas/i }).click();
    await expect(page.locator('#v-code')).toBeVisible({ timeout: 15_000 });
    await page.locator('#v-code').fill(`QA${ts}`);
    await page.locator('#v-name').fill(`Promo Uji QA ${ts}`);
    await page.locator('#v-val').fill('15');
    await page.locator('#v-total').fill('50');
    await page.locator('#v-percust').fill('2');
    await page.getByRole('button', { name: /Buat voucher/i }).click();
    await expect(page.getByText(/Voucher promo berhasil dibuat/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(`QA${ts}`)).toBeVisible({ timeout: 10_000 });
    await humanPause(page, 600);

    const saveLoyaltyBtn = page
      .getByRole('button', { name: /Simpan Level & Benefit Member|Aktifkan Program Poin/i })
      .first();
    if (await saveLoyaltyBtn.isVisible()) {
      await saveLoyaltyBtn.click();
      await expect(
        page.getByText(/Program loyalitas & level member berhasil disimpan/i),
      ).toBeVisible({ timeout: 15_000 });
      await humanPause(page, 500);
    }

    // 2. Akuntansi Double-Entry: Bagan Akun (COA) -> Jurnal -> Posting -> Balik Jurnal -> Laporan -> e-Faktur
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/accounting', telemetry);

    // Muat COA Standar Indonesia (aman dipanggil berulang / idempoten)
    const seedCoaBtn = page.getByRole('button', { name: /Muat COA Standar Indonesia/i });
    if (await seedCoaBtn.isVisible()) {
      await seedCoaBtn.click();
      await humanPause(page, 800);
    }

    // Tambah 1 akun kustom baru
    const coaCode = `59${ts.slice(-2)}`;
    await page.locator('#coa-code').fill(coaCode);
    await page.locator('#coa-name').fill(`Beban Audit QA ${ts}`);
    await page.getByRole('button', { name: /Tambah Akun/i }).click();
    await expect(page.getByText(/Akun buku besar baru ditambahkan|sudah terdaftar/i)).toBeVisible({
      timeout: 15_000,
    });
    await humanPause(page, 600);

    // Tab Jurnal Umum: buat draf jurnal seimbang -> Posting -> Balik Jurnal
    await page.getByRole('button', { name: /Jurnal Umum/i }).click();
    await expect(page.locator('#j-debit')).toBeVisible({ timeout: 15_000 });
    await selectFirstValidComboboxOption(page, '#j-debit');
    await selectComboboxOption(page, '#j-credit', /1101|Kas|Bank/i).catch(async () => {
      await selectFirstValidComboboxOption(page, '#j-credit');
    });
    await page.locator('#j-amount').fill('150000');
    await page.locator('#j-desc').fill(`Jurnal Double-Entry QA ${ts}`);
    await page.getByRole('button', { name: /Simpan Draf Jurnal Seimbang/i }).click();
    await expect(page.getByText(/Draf jurnal double-entry tersimpan seimbang/i)).toBeVisible({
      timeout: 15_000,
    });
    await humanPause(page, 600);

    // Posting jurnal draf pertama
    const postBtn = page.getByRole('button', { name: /^Posting$/i }).first();
    if (await postBtn.isVisible()) {
      await postBtn.click();
      await expect(page.getByText(/Jurnal berhasil diposting/i)).toBeVisible({ timeout: 15_000 });
      await humanPause(page, 600);
    }

    // Auto-post faktur & biaya
    const autoPostBtn = page.getByRole('button', { name: /Auto-Post Faktur & Biaya/i });
    if (await autoPostBtn.isVisible()) {
      await autoPostBtn.click();
      await humanPause(page, 600);
    }

    // Tab Laporan Keuangan: cek Neraca (Seimbang) & Laba Rugi
    await page.getByRole('button', { name: /Laporan Keuangan|Laba Rugi & Neraca/i }).click();
    await expect(page.getByText(/Laporan Laba Rugi/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Neraca \(Balance Sheet\)/i)).toBeVisible({ timeout: 15_000 });
    await humanPause(page, 700);

    // Tab e-Faktur DJP: buat data e-Faktur PPN 11%
    await page.getByRole('button', { name: /e-Faktur/i }).click();
    await expect(page.locator('#ef-ser')).toBeVisible({ timeout: 15_000 });
    await page.locator('#ef-ser').fill(`010.000-26.${ts}123`);
    await page.locator('#ef-buy').fill(`PT Pelanggan QA ${ts}`);
    await page.locator('#ef-dpp').fill('1000000');
    await page.getByRole('button', { name: /Terbitkan e-Faktur/i }).click();
    await expect(page.getByText(/e-Faktur PPN 11% berhasil dicatat/i)).toBeVisible({
      timeout: 15_000,
    });
    await humanPause(page, 600);

    const rawEnums = await findVisibleRawEnumTokens(page);
    expect(rawEnums, `Token enum mentah di /accounting: ${rawEnums.join(', ')}`).toEqual([]);
    assertNoCriticalErrors(telemetry, 'Batch 6A');
  });

  test('6B. Inventaris Penuh (Gudang/Rak, Transfer Antar-Cabang, Blind Opname, Pemasok) & Pet Hotel (DP Gate -> Check-In -> Laporan -> Check-Out)', async ({
    page,
  }) => {
    const telemetry = attachQaTelemetry(page);
    const ts = Date.now().toString().slice(-4);

    // 1. Inventaris Penuh pada Klinik Nusantara (multi-cabang: Kemang Utama <-> Bintaro)
    await loginViaUi(page, 'pemilik@demo.petcare.test', DEMO_PASSWORD, /\/org\/klinik-nusantara\//);
    await visitAndAuditPage(page, '/org/klinik-nusantara/inventory', telemetry);

    // Tab Gudang & Rak: tambah lokasi rak penyimpanan
    const whTab = page.getByRole('tab', { name: /Gudang/i });
    if (await whTab.isVisible()) {
      await whTab.click();
      await expect(page.locator('#loc-code')).toBeVisible({ timeout: 15_000 });
      await page.locator('#loc-code').fill(`QA-${ts}`);
      await page.locator('#loc-name').fill(`Rak Vaksin Uji QA ${ts}`);
      await page.getByRole('button', { name: /Tambah Rak/i }).click();
      await expect(page.getByText(/Lokasi rak\/bin penyimpanan berhasil ditambahkan/i)).toBeVisible(
        {
          timeout: 15_000,
        },
      );
      await humanPause(page, 600);
    }

    // Tab Transfer Stok: buat transfer antar-cabang -> Kirim (Transfer Out) -> Terima (Transfer In)
    const transferTab = page.getByRole('tab', { name: /Transfer|Pindah Stok/i });
    if (await transferTab.isVisible()) {
      await transferTab.click();
      await expect(page.locator('#tr-src')).toBeVisible({ timeout: 15_000 });
      // Pilih gudang asal & tujuan yang berbeda
      await selectComboboxOption(page, '#tr-src', /Kemang|MAIN/i).catch(async () => {
        await selectFirstValidComboboxOption(page, '#tr-src');
      });
      await selectComboboxOption(page, '#tr-dst', /Bintaro|BNT/i).catch(async () => {
        await selectComboboxOption(page, '#tr-dst', /Bandung|BDG/i);
      });
      await selectFirstValidComboboxOption(page, '#tr-var');
      await page.locator('#tr-qty').fill('1');
      await page.locator('#tr-note').fill(`Transfer QA #${ts}`);
      await page.getByRole('button', { name: /Buat Transfer Stok/i }).click();
      await expect(
        page.getByText(/Permintaan pindah stok antar-cabang berhasil dibuat/i),
      ).toBeVisible({
        timeout: 15_000,
      });
      await humanPause(page, 600);

      const shipBtn = page.getByRole('button', { name: /Kirim \(Transfer Out\)/i }).first();
      if (await shipBtn.isVisible()) {
        await shipBtn.click();
        await expect(page.getByText(/berhasil dikirim ke gudang tujuan/i)).toBeVisible({
          timeout: 15_000,
        });
        await humanPause(page, 600);
      }

      const receiveBtn = page.getByRole('button', { name: /Terima \(Transfer In\)/i }).first();
      if (await receiveBtn.isVisible()) {
        await receiveBtn.click();
        await expect(page.getByText(/berhasil diterima di gudang tujuan/i)).toBeVisible({
          timeout: 15_000,
        });
        await humanPause(page, 600);
      }
    }

    // Tab Stock Opname: buat Blind Opname -> Ajukan -> Setujui & Posting
    const opnameTab = page.getByRole('tab', { name: /Opname/i });
    if (await opnameTab.isVisible()) {
      await opnameTab.click();
      await expect(page.getByRole('button', { name: /Buat opname/i })).toBeVisible({
        timeout: 15_000,
      });
      await page.getByRole('button', { name: /Buat opname/i }).click();
      await expect(page.getByText(/Sesi stock opname baru dibuat/i)).toBeVisible({
        timeout: 15_000,
      });
      await humanPause(page, 600);

      const submitOpBtn = page.getByRole('button', { name: /^Ajukan$/i }).first();
      if (await submitOpBtn.isVisible()) {
        await submitOpBtn.click();
        await expect(page.getByText(/Stock opname diajukan/i)).toBeVisible({ timeout: 15_000 });
        await humanPause(page, 500);
      }

      const approveOpBtn = page.getByRole('button', { name: /Setujui & posting/i }).first();
      if (await approveOpBtn.isVisible()) {
        await approveOpBtn.click();
        await expect(page.getByText(/Opname disetujui/i)).toBeVisible({ timeout: 15_000 });
        await humanPause(page, 600);
      }
    }

    // Tab Pengadaan & Pemasok: tambah pemasok baru
    const procTab = page.getByRole('tab', { name: /Pengadaan|Pemasok/i });
    if (await procTab.isVisible()) {
      await procTab.click();
      await expect(page.getByPlaceholder(/Kode \(SUP-01\)/i)).toBeVisible({ timeout: 15_000 });
      await page.getByPlaceholder(/Kode \(SUP-01\)/i).fill(`SQ${ts}`);
      await page.getByPlaceholder(/Nama pemasok/i).fill(`PT Pemasok Uji QA ${ts}`);
      await page.getByRole('button', { name: /^Tambah$/i }).click();
      await expect(page.getByText(/Pemasok baru ditambahkan/i)).toBeVisible({ timeout: 15_000 });
      await humanPause(page, 600);
    }

    const invEnums = await findVisibleRawEnumTokens(page);
    expect(invEnums, `Token enum mentah di /inventory: ${invEnums.join(', ')}`).toEqual([]);

    // 2. Pet Hotel & Grooming Lifecycle Penuh pada Pawtopia Pet Hotel
    await page.context().clearCookies();
    await loginViaUi(page, 'owner@pawtopia.test', DEMO_PASSWORD, /\/org\/pawtopia-hotel\//);
    await visitAndAuditPage(page, '/org/pawtopia-hotel/pet-services', telemetry);

    // Progres Grooming (Check-In -> Mulai Grooming -> Selesai)
    const groomAction = page
      .getByRole('button', { name: /Check-In|Mulai Grooming|Selesai/i })
      .first();
    if (await groomAction.isVisible()) {
      await groomAction.click();
      await humanPause(page, 700);
    }

    // Pindah ke Tab Boarding & Kamar
    await page.getByRole('tab', { name: /Boarding & Kamar/i }).click();
    await expect(page.getByRole('heading', { name: 'Kamar Penitipan Hewan' })).toBeVisible({
      timeout: 15_000,
    });
    await humanPause(page, 500);

    // Buat reservasi baru Wajib DP 50.000 untuk menguji Gerbang DP -> Konfirmasi DP -> Check-In -> Laporan -> Check-Out
    await page.getByRole('link', { name: /Reservasi Baru/i }).click();
    await page.waitForURL(/\/pet-services\/reservations\/new/, {
      timeout: 15_000,
      waitUntil: 'commit',
    });
    const triggers = page.locator('main button[role="combobox"]');
    await expect(triggers.first()).toBeVisible({ timeout: 15_000 });
    const trigCount = await triggers.count();
    for (let i = 0; i < Math.min(trigCount, 2); i += 1) {
      await triggers.nth(i).click();
      const opts = page.getByRole('option');
      await expect(opts.first()).toBeVisible({ timeout: 10_000 });
      const optCount = await opts.count();
      let clicked = false;
      for (let j = 0; j < optCount; j += 1) {
        const txt = (await opts.nth(j).innerText()).trim();
        if (txt && !/^Pilih\b/i.test(txt)) {
          await opts.nth(j).click();
          clicked = true;
          break;
        }
      }
      if (!clicked) await opts.first().click();
    }
    const dtInputs = page.locator('input[type="datetime-local"]');
    if ((await dtInputs.count()) >= 2) {
      await dtInputs.nth(0).fill(localDateTimeOffset(2));
      await dtInputs.nth(1).fill(localDateTimeOffset(50));
    }
    const dpCheck = page.locator('input[type="checkbox"]').first();
    if ((await dpCheck.count()) > 0 && !(await dpCheck.isChecked())) {
      await dpCheck.check();
    }
    const dpAmountInput = page.getByPlaceholder(/Contoh: 100000/i);
    await expect(dpAmountInput).toBeVisible({ timeout: 10_000 });
    await dpAmountInput.fill('50000');
    await page.getByRole('button', { name: /Simpan|Buat Reservasi/i }).click();
    await page.waitForURL(/\/pet-services$/, { timeout: 20_000, waitUntil: 'commit' });

    await page.getByRole('tab', { name: /Boarding & Kamar/i }).click();
    await expect(page.getByText(/Menunggu DP/i).first()).toBeVisible({ timeout: 15_000 });
    await humanPause(page, 600);

    // Uji Gerbang DP: coba Check-In sebelum DP lunas -> harus DITOLAK dengan pesan error
    const unpaidCard = page
      .locator('div.rounded-xl.border')
      .filter({ hasText: /Menunggu DP/i })
      .first();
    await unpaidCard.getByRole('button', { name: /^Check-In$/i }).click();
    await expect(page.getByText(/Pilih kamar kosong/i)).toBeVisible({ timeout: 10_000 });
    await selectFirstValidComboboxOption(page, '[role="dialog"] button[role="combobox"]');
    await page.getByRole('button', { name: /Konfirmasi Check-In/i }).click();
    await expect(page.locator('[role="dialog"]').getByText(/DP|deposit|uang muka/i)).toBeVisible({
      timeout: 15_000,
    });
    await humanPause(page, 700);
    await page
      .locator('[role="dialog"]')
      .getByRole('button', { name: /^Batal$/i })
      .click();

    // Konfirmasi DP Lunas -> Check-In berhasil!
    await unpaidCard.getByRole('button', { name: /Konfirmasi DP/i }).click();
    await expect(page.getByText(/Pembayaran DP Pet Hotel dikonfirmasi lunas/i)).toBeVisible({
      timeout: 15_000,
    });
    await humanPause(page, 600);

    const paidCheckInBtn = page
      .locator('div.rounded-xl.border')
      .filter({ hasText: /DP Lunas/i })
      .first()
      .getByRole('button', { name: /^Check-In$/i });
    await paidCheckInBtn.click();
    await selectFirstValidComboboxOption(page, '[role="dialog"] button[role="combobox"]');
    await page.getByRole('button', { name: /Konfirmasi Check-In/i }).click();
    await expect(page.getByRole('button', { name: /Catat Laporan/i }).first()).toBeVisible({
      timeout: 15_000,
    });
    await humanPause(page, 700);

    // Catat Laporan Harian -> Check-Out agar kamar kembali kosong
    await page
      .getByRole('button', { name: /Catat Laporan/i })
      .first()
      .click();
    await expect(page.getByText(/Catat Laporan & Foto Harian/i)).toBeVisible({ timeout: 10_000 });
    await page
      .getByPlaceholder(/Makan lahap pagi dan sore/i)
      .fill('Nafsu makan sangat lahap, minum cukup, feses normal.');
    await page.getByPlaceholder(/Tulis aktivitas/i).fill('Aktif bermain di area indoor.');
    await page.getByRole('button', { name: /Simpan Laporan/i }).click();
    await expect(page.getByText(/Laporan & foto harian berhasil disimpan/i)).toBeVisible({
      timeout: 15_000,
    });
    await humanPause(page, 600);

    await page
      .getByRole('button', { name: /Check-Out/i })
      .first()
      .click();
    await humanPause(page, 800);

    assertNoCriticalErrors(telemetry, 'Batch 6B');
  });
});
