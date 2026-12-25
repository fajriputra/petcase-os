import { expect, test } from '@playwright/test';
import {
  DEMO_PASSWORD,
  assertNoCriticalErrors,
  attachQaTelemetry,
  findVisibleRawEnumTokens,
  humanPause,
  loginViaUi,
  selectFirstValidComboboxOption,
  visitAndAuditPage,
} from './helpers/qa-audit';

test.describe('Batch 7 — Klinis Lengkap, Laboratorium, Farmasi, Rawat Inap, IGD, Bedah & AI', () => {
  test('7A. Klinis (SOAP Finalize + Amandemen, Vaksin, Rujukan, Pulang) + Lab (Sampel -> Parameter -> Verifikasi & Kunci) + Farmasi', async ({
    page,
  }) => {
    const telemetry = attachQaTelemetry(page);
    const ts = Date.now().toString().slice(-5);

    await loginViaUi(page, 'direktur@rs-sentosa.test', DEMO_PASSWORD, /\/org\/rs-hewan-sentosa\//);

    // 1. Klinis: Buat Kunjungan -> Simpan SOAP -> Finalisasi -> Tambah Amandemen Medis
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/clinical/encounters/new', telemetry);
    await selectFirstValidComboboxOption(page, '#enc-pet');
    await page.locator('#enc-cc').fill(`Kontrol klinis & amandemen QA ${ts}`);
    await page.getByRole('button', { name: /Buka catatan pemeriksaan/i }).click();
    await page.waitForURL(/\/clinical\/encounters\/[0-9a-f-]+/, {
      timeout: 20_000,
      waitUntil: 'commit',
    });
    await humanPause(page, 600);

    const textareas = page.locator('textarea');
    const taCount = await textareas.count();
    if (taCount >= 4) {
      await textareas.nth(0).fill('Pemilik melaporkan nafsu makan baik pasca terapi awal.');
      await textareas.nth(1).fill('Suhu 38.4 C, mukosa pink, auskultasi jantung & paru bersih.');
      await textareas.nth(2).fill('Pemulihan stabil tanpa tanda komplikasi.');
      await textareas.nth(3).fill('Lanjutkan vitamin harian dan kontrol 14 hari lagi.');
    }
    const saveDraftBtn = page.getByRole('button', { name: /Simpan draf|Simpan SOAP/i }).first();
    if (await saveDraftBtn.isVisible()) {
      await saveDraftBtn.click();
      await humanPause(page, 600);
    }

    const finalizeBtn = page.getByRole('button', { name: /^Finalisasi$/i }).first();
    if (await finalizeBtn.isVisible()) {
      await finalizeBtn.click();
      const attestCheckbox = page.getByRole('checkbox', {
        name: /Saya menyatakan bahwa seluruh catatan klinis/i,
      });
      await expect(attestCheckbox).toBeVisible({ timeout: 10_000 });
      await attestCheckbox.check();
      await page.getByRole('button', { name: /Kunci & finalisasi sekarang/i }).click();
      await expect(page.getByRole('button', { name: /Tambah amandemen/i })).toBeVisible({
        timeout: 15_000,
      });
      await humanPause(page, 600);

      // Tambah amandemen pasca-finalisasi (rekam asli tetap tidak tertimpa)
      await page.getByRole('button', { name: /Tambah amandemen/i }).click();
      await page.locator('#am-reason').fill('Tambahan hasil observasi berat badan terbaru');
      await page
        .locator('#am-content')
        .fill(`Berat badan stabil 4.3 kg saat penimbangan ulang (#${ts}).`);
      await page.getByRole('button', { name: /Simpan amandemen/i }).click();
      await expect(page.getByText(/Catatan amandemen medis berhasil ditambahkan/i)).toBeVisible({
        timeout: 15_000,
      });
      await humanPause(page, 600);
    }

    // 2. Registrasi Vaksinasi, Surat Rujukan, & Ringkasan Pulang
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/clinical/vaccinations', telemetry);
    await selectFirstValidComboboxOption(page, '#vac-pet');
    await page.locator('#vac-name').fill(`Felocell 4 QA ${ts}`);
    await page.locator('#vac-batch').fill(`LOT-QA-${ts}`);
    await page.locator('#vac-notes').fill('Suhu tubuh normal 38.3 C, tanpa reaksi alergi.');
    await page.getByRole('button', { name: /Simpan Catatan Vaksinasi/i }).click();
    await expect(page.getByText(/Catatan vaksinasi berhasil disimpan/i)).toBeVisible({
      timeout: 15_000,
    });
    await humanPause(page, 600);

    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/clinical/referrals', telemetry);
    await selectFirstValidComboboxOption(page, '#ref-pet');
    await page.locator('#ref-to').fill('RSH Pendidikan — Spesialis Ortopedi');
    await page.locator('#ref-reason').fill(`Evaluasi radiologi lanjutan QA #${ts}`);
    await page
      .locator('#ref-summary')
      .fill('Pasien stabil, membutuhkan foto X-Ray proyeksi lateral.');
    await page.getByRole('button', { name: /Terbitkan Surat Rujukan/i }).click();
    await expect(page.getByText(/Surat rujukan klinis berhasil diterbitkan/i)).toBeVisible({
      timeout: 15_000,
    });
    await humanPause(page, 600);

    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/clinical/discharges', telemetry);
    await selectFirstValidComboboxOption(page, '#dis-pet');
    await page.locator('#dis-diag').fill('Gastritis ringan — kondisi membaik dan aktif.');
    await page.locator('#dis-care').fill('Berikan pakan gastrointestinal 3x sehari porsi kecil.');
    await page.getByRole('button', { name: /Simpan Ringkasan Pulang/i }).click();
    await expect(page.getByText(/Ringkasan pulang pasien berhasil diterbitkan/i)).toBeVisible({
      timeout: 15_000,
    });
    await humanPause(page, 600);

    // 3. Laboratorium Penuh: Order -> Catat Sampel -> Tambah Parameter Hasil -> Verifikasi & Kunci Permanen
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/laboratory/new', telemetry);
    await selectFirstValidComboboxOption(page, 'main button[role="combobox"]');
    const panelInput = page.locator('input[name*="panel"], input[id*="panel"]').first();
    if (await panelInput.isVisible()) {
      await panelInput.fill(`Hematologi Lengkap QA ${ts}`);
    }
    await page.getByRole('button', { name: /Buat Order|Simpan Order/i }).click();
    await page.waitForURL(/\/laboratory\/[0-9a-f-]+/, { timeout: 20_000, waitUntil: 'commit' });
    await expect(page.locator('#smp-type')).toBeVisible({ timeout: 15_000 });

    await page.locator('#smp-type').fill('Darah EDTA 2 mL');
    await page.locator('#smp-note').fill('Diambil dari vena sefalika tanpa hemolisis');
    await page.getByRole('button', { name: /Catat Sampel/i }).click();
    await expect(page.getByText(/Sampel laboratorium berhasil dicatat/i)).toBeVisible({
      timeout: 15_000,
    });
    await humanPause(page, 500);

    await page.locator('#res-code').fill('WBC');
    await page.locator('#res-name').fill('Leukosit (Sel Darah Putih)');
    await page.locator('#res-val').fill('11.4');
    await page.locator('#res-unit').fill('10^9/L');
    await page.locator('#res-ref').fill('5.5 - 19.5');
    await page.getByRole('button', { name: /Tambah Parameter Hasil/i }).click();
    await expect(page.getByText(/Parameter hasil laboratorium berhasil ditambahkan/i)).toBeVisible({
      timeout: 15_000,
    });
    await humanPause(page, 500);

    await page.getByRole('button', { name: /Verifikasi & Kunci Hasil/i }).click();
    await page.getByRole('button', { name: /Ya, verifikasi & kunci/i }).click();
    await expect(page.getByText(/terverifikasi dan dikunci secara permanen/i)).toBeVisible({
      timeout: 15_000,
    });
    await humanPause(page, 700);

    // 4. Farmasi: Audit semua tab & otorisasi resep bila ada
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/pharmacy', telemetry);
    const authRxBtn = page.getByRole('button', { name: /Otorisasi resep/i }).first();
    if (await authRxBtn.isVisible()) {
      await authRxBtn.click();
      await expect(page.getByText(/Resep disetujui/i)).toBeVisible({ timeout: 15_000 });
      await humanPause(page, 500);
    }
    for (const tabLabel of [/MAR/i, /Katalog Obat/i, /Kedaluwarsa/i]) {
      const tab = page.getByRole('tab', { name: tabLabel });
      if (await tab.isVisible()) {
        await tab.click();
        await humanPause(page, 450);
      }
    }

    const rawEnums = await findVisibleRawEnumTokens(page);
    expect(rawEnums, `Token enum mentah di Batch 7A: ${rawEnums.join(', ')}`).toEqual([]);
    assertNoCriticalErrors(telemetry, 'Batch 7A');
  });

  test('7B. Rawat Inap (Admisi -> Vital -> Pulang), IGD Triase, Rawat Inap Lanjutan, Bedah 8-Langkah (Pre-Op Gate) & AI', async ({
    page,
  }) => {
    const telemetry = attachQaTelemetry(page);
    const ts = Date.now().toString().slice(-5);

    await loginViaUi(page, 'direktur@rs-sentosa.test', DEMO_PASSWORD, /\/org\/rs-hewan-sentosa\//);

    // 1. Rawat Inap: Pendaftaran Baru -> Catat Tanda Vital -> Selesaikan Rawat Inap (Discharge)
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/hospital/admissions/new', telemetry);
    const admCombos = page.locator('main button[role="combobox"]');
    await selectFirstValidComboboxOption(page, 'main button[role="combobox"]');
    // Pilih tempat tidur tersedia bila ada (combobox ke-3 di dalam main)
    if ((await admCombos.count()) >= 3) {
      await admCombos.nth(2).click();
      const bedOpts = page.getByRole('option');
      if ((await bedOpts.count()) > 0) {
        await bedOpts.first().click();
      } else {
        await page.keyboard.press('Escape');
      }
    }
    await page
      .locator('textarea')
      .first()
      .fill(`Observasi infus & pemantauan pasca-dehidrasi QA ${ts}`);
    await page.getByRole('button', { name: /Daftarkan rawat inap/i }).click();
    await page.waitForURL(/\/org\/rs-hewan-sentosa\/hospital$/, {
      timeout: 20_000,
      waitUntil: 'commit',
    });
    await humanPause(page, 600);

    // Buka Rekam Rawat terbaru -> catat tanda vital -> selesaikan rawat inap
    await page
      .getByRole('link', { name: /Buka Rekam Rawat/i })
      .first()
      .click();
    await page.waitForURL(/\/hospital\/admissions\/[0-9a-f-]+/, {
      timeout: 15_000,
      waitUntil: 'commit',
    });
    await expect(page.getByText(/Pemantauan Tanda Vital/i)).toBeVisible({ timeout: 15_000 });
    await page.getByPlaceholder('38.5').fill('38.4');
    await page.getByRole('button', { name: /^Catat$/i }).click();
    await expect(page.getByText('38.4')).toBeVisible({ timeout: 15_000 });
    await humanPause(page, 600);

    await page.getByRole('button', { name: /Selesaikan Rawat Inap/i }).click();
    await expect(page.getByText(/Pulang|Selesai/i).first()).toBeVisible({ timeout: 15_000 });
    await humanPause(page, 600);

    // 2. Kasus Gawat Darurat (IGD & Triase)
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/hospital/emergency/new', telemetry);
    await selectFirstValidComboboxOption(page, 'main button[role="combobox"]');
    await page
      .locator('textarea')
      .first()
      .fill(`Tersedak benda asing — triase gawat darurat QA ${ts}`);
    await page.getByRole('button', { name: /Simpan kasus IGD/i }).click();
    await page.waitForURL(/\/org\/rs-hewan-sentosa\/hospital$/, {
      timeout: 20_000,
      waitUntil: 'commit',
    });
    await page.getByRole('tab', { name: /IGD|Darurat/i }).click();
    await expect(page.getByText(`triase gawat darurat QA ${ts}`)).toBeVisible({ timeout: 15_000 });
    await humanPause(page, 600);

    // 3. Rawat Inap Lanjutan (ICU / Bank Darah / Radiologi)
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/hospital-advanced', telemetry);
    const advTabs = page.getByRole('tab');
    const advTabCount = await advTabs.count();
    for (let i = 0; i < advTabCount; i += 1) {
      await advTabs.nth(i).click();
      await humanPause(page, 450);
    }

    // 4. Bedah 8-Langkah & Gerbang Pra-Op: buat operasi -> uji gerbang blokir sebelum checklist -> lengkapi checklist
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/surgery/new', telemetry);
    await selectFirstValidComboboxOption(page, 'main button[role="combobox"]');
    const procInput = page
      .locator('main input[name*="procedure"], main input[placeholder*="prosedur"], main input')
      .first();
    if (await procInput.isVisible()) {
      await procInput.fill(`Sterilisasi Ovariohisterektomi QA ${ts}`);
    }
    await page.getByRole('button', { name: /Jadwalkan|Simpan/i }).click();
    await page.waitForURL(/\/org\/rs-hewan-sentosa\/surgery/, {
      timeout: 20_000,
      waitUntil: 'commit',
    });
    await humanPause(page, 500);

    const openSurgeryLink = page.getByRole('link', { name: /Buka|Detail|Sterilisasi/i }).first();
    if (await openSurgeryLink.isVisible()) {
      await openSurgeryLink.click();
      await page.waitForURL(/\/surgery\/[0-9a-f-]+/, { timeout: 15_000, waitUntil: 'commit' });
      await expect(page.getByRole('button', { name: /Mulai Pembedahan/i })).toBeVisible({
        timeout: 15_000,
      });

      // Uji Gerbang Pra-Op: klik Mulai Pembedahan sebelum melengkapi checklist -> harus muncul alert blokir
      await page.getByRole('button', { name: /Mulai Pembedahan/i }).click();
      await expect(
        page.locator('[role="alert"], .text-danger-600, .border-danger-500').first(),
      ).toBeVisible({
        timeout: 10_000,
      });
      await humanPause(page, 700);

      // Lengkapi Periksa Pra-Op
      await page.getByRole('button', { name: /Lengkapi Periksa Pra-Op/i }).click();
      await expect(page.getByText(/Daftar periksa: [1-9]/i)).toBeVisible({ timeout: 15_000 });
      await humanPause(page, 600);
    }

    // 5. Asisten AI & Demand Forecasting (/intelligence)
    await visitAndAuditPage(page, '/org/rs-hewan-sentosa/intelligence', telemetry);
    const aiTabs = page.getByRole('tab');
    const aiTabCount = await aiTabs.count();
    for (let i = 0; i < aiTabCount; i += 1) {
      await aiTabs.nth(i).click();
      await humanPause(page, 500);
    }
    const forecastBtn = page.getByRole('button', { name: /Hitung|Prediksi|Jalankan/i }).first();
    if (await forecastBtn.isVisible()) {
      await forecastBtn.click();
      await humanPause(page, 800);
    }

    assertNoCriticalErrors(telemetry, 'Batch 7B');
  });
});
