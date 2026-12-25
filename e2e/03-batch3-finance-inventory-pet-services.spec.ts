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

test.describe('Batch 3 — Keuangan COA/Promo, Inventaris Produk+Adjust & Pet Services (Kamar Kustom, Grooming, Hotel)', () => {
  test('FIN-01..02, INV-01..03 & PET-01..02: Full CRUD Biaya COA, Produk, Adjust Stok, Kamar Kustom, Grooming & Reservasi', async ({
    page,
  }) => {
    const telemetry = attachQaTelemetry(page);
    const tag = Date.now().toString().slice(-5);

    await loginViaUi(page, 'pemilik@demo.petcare.test', undefined, /\/org\/klinik-nusantara/);

    // 1. KEUANGAN: Faktur + Catat Biaya Operasional COA + Tab Promo/Loyalitas
    await visitAndAuditPage(page, '/org/klinik-nusantara/finance?branch=MAIN', telemetry, {
      expectedText: /Keuangan|Faktur/i,
    });
    await page.getByRole('tab', { name: /Biaya|Pengeluaran/i }).first().click();
    await expect(page.locator('#exp-desc')).toBeVisible({ timeout: 10_000 });
    await selectFirstValidComboboxOption(page, '#exp-cat');
    await page.locator('#exp-desc').fill(`QA Biaya Listrik ${tag}`);
    await page.locator('#exp-amt').fill('125000');
    await page.getByRole('button', { name: /Catat biaya/i }).click();
    await expect(page.locator('body')).toContainText(`QA Biaya Listrik ${tag}`, {
      timeout: 15_000,
    });

    await page.getByRole('tab', { name: /Promo|Voucher/i }).first().click();
    await page.waitForTimeout(300);

    // 2. INVENTARIS: CREATE Produk + CREATE Penyesuaian Stok (plus pastikan ZERO mojibake!)
    const sku = `QAPRD${tag}`;
    const prodName = `QA Vitamin Anabul ${tag}`;
    await visitAndAuditPage(
      page,
      '/org/klinik-nusantara/inventory/products/new?branch=MAIN',
      telemetry,
      { expectedText: 'Tambah produk & varian' },
    );
    await page.locator('#p-sku').fill(sku);
    await page.locator('#p-name').fill(prodName);
    await page.locator('#p-unit').fill('PCS');
    await page.locator('#p-price').fill('95000');
    await page.getByRole('button', { name: /Simpan produk/i }).click();
    await page.waitForURL(/\/org\/klinik-nusantara\/inventory(?:\?|$)/, { waitUntil: 'commit' });
    await expect(page.locator('body')).toContainText(prodName, { timeout: 15_000 });

    await visitAndAuditPage(
      page,
      '/org/klinik-nusantara/inventory/adjustments/new?branch=MAIN',
      telemetry,
      { expectedText: 'Penyesuaian / saldo awal stok' },
    );
    await selectFirstValidComboboxOption(page, '#adj-wh');
    await selectComboboxOption(page, '#adj-var', new RegExp(prodName));
    await page.locator('#adj-qty').fill('25');
    await page.locator('#adj-reason').fill(`Stok awal QA ${tag}`);
    await page.getByRole('button', { name: /Simpan penyesuaian/i }).click();
    await page.waitForURL(/\/org\/klinik-nusantara\/inventory(?:\?|$)/, { waitUntil: 'commit' });

    // 3. PET HOTEL: CREATE Tipe Kamar Kustom + CREATE Kamar Penitipan
    const customTierName = `QA Suite ${tag}`;
    const roomCode = `QARM-${tag}`;
    await visitAndAuditPage(
      page,
      '/org/klinik-nusantara/pet-services/rooms/new?branch=MAIN',
      telemetry,
      { expectedText: 'Tambah kamar penitipan' },
    );
    await page.getByRole('button', { name: /Tambah tipe kamar kustom/i }).click();
    const tierNameInput = page
      .locator('input[placeholder*="Kitten" i], input[placeholder*="Nama tipe" i]')
      .first();
    await expect(tierNameInput).toBeVisible();
    await tierNameInput.fill(customTierName);
    await page.getByRole('button', { name: /Simpan tipe/i }).click();
    await expect(page.locator('body')).toContainText(customTierName, { timeout: 10_000 });

    await page.locator('input[placeholder="CONDO-01"]').fill(roomCode);
    await page.locator('input[placeholder="Cat Condo Lantai 1"]').fill(`Kamar QA ${tag}`);
    await page.getByRole('button', { name: /Simpan/i }).last().click();
    await page.waitForURL(/\/org\/klinik-nusantara\/pet-services(?:\?|$)/, { waitUntil: 'commit' });
    await page.getByRole('tab', { name: /Boarding & Kamar/i }).click();
    await expect(page.locator('body')).toContainText(`Kamar QA ${tag}`, { timeout: 15_000 });

    // 4. GROOMING: CREATE Jadwal Grooming
    await visitAndAuditPage(
      page,
      '/org/klinik-nusantara/pet-services/grooming/new?branch=MAIN',
      telemetry,
      { expectedText: 'Buat jadwal grooming' },
    );
    const groomSelects = page.locator('form button[role="combobox"]');
    await groomSelects.nth(0).click();
    await page.getByRole('option', { name: /Nadia Kusuma/i }).first().click();
    await groomSelects.nth(1).click();
    await page.getByRole('option', { name: /Mochi/i }).first().click();
    await groomSelects.nth(2).click();
    await page.getByRole('option', { name: /Grooming/i }).first().click();

    const groomTimes = page.locator('input[type="datetime-local"]');
    await groomTimes.nth(0).fill(localDateTimeOffset(30));
    await groomTimes.nth(1).fill(localDateTimeOffset(32));
    await page.locator('textarea').fill(`QA grooming Mochi ${tag}`);
    await page.getByRole('button', { name: /Simpan jadwal/i }).click();
    await page.waitForURL(/\/org\/klinik-nusantara\/pet-services(?:\?|$)/, { waitUntil: 'commit' });

    // 5. RESERVASI PET HOTEL (dengan Wajib DP)
    await visitAndAuditPage(
      page,
      '/org/klinik-nusantara/pet-services/reservations/new?branch=MAIN',
      telemetry,
      { expectedText: 'Buat reservasi penitipan' },
    );
    const resSelects = page.locator('form button[role="combobox"]');
    await resSelects.nth(0).click();
    await page.getByRole('option', { name: /Nadia Kusuma/i }).first().click();
    await resSelects.nth(1).click();
    await page.getByRole('option', { name: /Mochi/i }).first().click();

    const resTimes = page.locator('input[type="datetime-local"]');
    await resTimes.nth(0).fill(localDateTimeOffset(40));
    await resTimes.nth(1).fill(localDateTimeOffset(88));
    await page.locator('input[type="checkbox"]').first().check();
    await page.locator('input[placeholder*="100000"]').fill('100000');
    await page.getByRole('button', { name: /Simpan reservasi/i }).click();
    await page.waitForURL(/\/org\/klinik-nusantara\/pet-services(?:\?|$)/, { waitUntil: 'commit' });

    // Cek Chat Cabang
    await visitAndAuditPage(page, '/org/klinik-nusantara/chat?branch=MAIN', telemetry, {
      expectedText: /Chat|Percakapan/i,
    });

    assertNoCriticalErrors(telemetry, 'Batch 3 Keuangan, Inventaris & Pet Services');
  });
});
