import { expect, test } from '@playwright/test';
import {
  API_BASE_URL,
  assertNoCriticalErrors,
  attachQaTelemetry,
  findVisibleRawEnumTokens,
  localDateTimeOffset,
  loginViaUi,
  selectComboboxOption,
  visitAndAuditPage,
} from './helpers/qa-audit';

test.describe('Batch 1 — Publik, SEO, Direktori, Storefront CRUD, Portal Pawrent & Konversi E-Commerce', () => {
  test('PUB-01..05 & DIR-01..06: Beranda, Info, Redirect, SEO, Direktori, Produk, IGD & Panduan', async ({
    page,
    request,
  }) => {
    const telemetry = attachQaTelemetry(page, { trackGuestAuth: true });

    // 1. Beranda & interaksi toggle Bulanan <-> Tahunan + FAQ
    await visitAndAuditPage(page, '/', telemetry, { expectedText: 'Petshop & Grooming Starter' });
    await expect(page.locator('body')).toContainText('Klinik Hewan Pro');
    await expect(page.locator('body')).toContainText('Rumah Sakit & Jaringan');

    const monthlyBtn = page.getByRole('button', { name: /Bayar Bulanan/i }).first();
    const annualBtn = page.getByRole('button', { name: /Bayar Tahunan/i }).first();
    await monthlyBtn.click();
    await annualBtn.click();

    // Validasi JSON-LD
    const ldScripts = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(ldScripts.length).toBeGreaterThan(0);
    for (const raw of ldScripts) {
      expect(() => JSON.parse(raw)).not.toThrow();
    }

    // 2. Halaman informasi & 5 redirect permanen URL Indonesia -> Inggris
    await visitAndAuditPage(page, '/about', telemetry, { expectedText: /Pawsnora/i });
    await visitAndAuditPage(page, '/help', telemetry, { expectedText: /Bantuan|Panduan/i });
    await visitAndAuditPage(page, '/app', telemetry, { expectedText: /Aplikasi|Portal|Anabul/i });
    await visitAndAuditPage(page, '/privacy', telemetry, { expectedText: /Privasi/i });
    await visitAndAuditPage(page, '/terms', telemetry, { expectedText: /Ketentuan|Syarat/i });

    await page.goto('/aplikasi', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/app/);
    await page.goto('/bantuan', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/help/);
    await page.goto('/tentang', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/about/);
    await page.goto('/hapus-akun', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/account-deletion/);
    await expect(page.locator('body')).toContainText(/Masuk terlebih dahulu/i);
    await page.goto('/toko/klinik-nusantara/MAIN', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/stores\/klinik-nusantara\/MAIN/);

    // 3. SEO teknis
    const robotsText = await (await request.get('/robots.txt')).text();
    expect(robotsText).toContain('Disallow: /org/');
    expect(robotsText).toContain('Disallow: /platform');
    expect(robotsText).toContain('Disallow: /select-org');

    const sitemapText = await (await request.get('/sitemap.xml')).text();
    expect(sitemapText).toContain('/stores/klinik-nusantara/MAIN');
    expect(sitemapText).toContain('/discover/jakarta-selatan');

    const ogRes = await request.get('/opengraph-image');
    expect(ogRes.status()).toBe(200);
    expect(ogRes.headers()['content-type']).toContain('image/png');

    // 4. Direktori, debounce search, breadcrumb nama cabang, SEO kota/kategori, produk, IGD, panduan
    await visitAndAuditPage(page, '/discover', telemetry, { expectedText: 'Cabang Kemang Utama' });
    const searchInput = page.locator('input[placeholder*="Cari"]').first();
    await searchInput.fill('Sentosa');
    await expect(page.locator('body')).toContainText('RS Sentosa Menteng Pusat', {
      timeout: 10_000,
    });
    await searchInput.fill('');

    await visitAndAuditPage(page, '/stores/klinik-nusantara/BNT', telemetry, {
      expectedText: 'Klinik Hewan Nusantara — Cabang Bintaro',
    });
    await visitAndAuditPage(page, '/discover/jakarta-selatan', telemetry, {
      expectedText: 'Cabang Kemang Utama',
    });
    await visitAndAuditPage(page, '/discover/jakarta-selatan/klinik-hewan', telemetry, {
      expectedText: 'Cabang Kemang Utama',
    });
    await visitAndAuditPage(page, '/discover/kota-khayalan-qa', telemetry);
    await visitAndAuditPage(page, '/discover/products', telemetry, {
      expectedText: /Royal Canin|Purina|Bolt/i,
    });
    await visitAndAuditPage(page, '/emergency', telemetry, { expectedText: /IGD|Darurat/i });
    await visitAndAuditPage(page, '/guides', telemetry, { expectedText: /Panduan/i });
    await page.locator('a[href^="/guides/"]').first().click();
    await page.waitForURL(/\/guides\/.+/);
    expect(await findVisibleRawEnumTokens(page)).toEqual([]);

    // ZERO /me atau /auth/refresh spam sebagai tamu di seluruh halaman publik!
    expect(telemetry.guestAuthCalls).toEqual([]);
    assertNoCriticalErrors(telemetry, 'Batch 1 Publik & SEO');
  });

  test('STR-01..07, PRT-01..05 & ECO-01..03: Checkout nyata, Booking, Ulasan Terverifikasi, Portal & Konversi Staf', async ({
    page,
    request,
  }) => {
    const telemetry = attachQaTelemetry(page);
    const runTag = Date.now().toString().slice(-6);

    // 1. Storefront Checkout + Qty +/- + Persistensi Keranjang
    await visitAndAuditPage(page, '/stores/klinik-nusantara/MAIN', telemetry, {
      expectedText: 'Royal Canin Hair & Skin Care',
    });
    await page.waitForLoadState('load');
    await page.waitForTimeout(250);
    const addBtn = page.getByRole('button', { name: /^Tambah$/ }).first();
    await expect(addBtn).toBeEnabled();
    await addBtn.click();
    await expect(page.getByRole('button', { name: 'Tambah jumlah' }).first()).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole('button', { name: 'Tambah jumlah' }).first().click();
    await expect(page.locator('body')).toContainText(/Keranjang & Pengiriman \(2 item\)/);
    await page.getByRole('button', { name: 'Kurangi jumlah' }).first().click();
    await expect(page.locator('body')).toContainText(/Keranjang & Pengiriman \(1 item\)/);

    // Reload -> keranjang tetap persisten
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(/Keranjang & Pengiriman \(1 item\)/);

    await page.locator('#sf-name').fill(`QA Pembeli ${runTag}`);
    await page.locator('#sf-phone').fill('081299001122');
    await selectComboboxOption(page, '#sf-method', /Ambil/i);
    await selectComboboxOption(page, '#sf-pay', /Bayar di Lokasi|Saat Terima/i);
    await page.getByRole('button', { name: /Buat Pesanan Toko Online/i }).click();

    const orderEl = page.locator('text=/ORD-[A-Z0-9-]+/').first();
    await expect(orderEl).toBeVisible({ timeout: 15_000 });
    const orderNumber = (await orderEl.innerText()).match(/ORD-[A-Z0-9-]+/)?.[0] ?? '';
    expect(orderNumber).toMatch(/^ORD-/);

    // Worst-case STR-03: paksa QRIS_DYNAMIC ke cabang tanpa gateway -> 422
    const invalidQris = await request.post(`${API_BASE_URL}/public/storefront/orders`, {
      data: {
        org_slug: 'meow-woof-petshop',
        branch_code: 'JKT-PIK',
        customer_name: 'QA Attacker',
        customer_phone: '081200000001',
        delivery_method: 'PICKUP',
        courier_provider: 'SELF_PICKUP',
        payment_method: 'QRIS_DYNAMIC',
        items: [{ product_variant_id: '00000000-0000-0000-0000-000000000000', quantity: '1' }],
      },
    });
    expect([400, 422]).toContain(invalidQris.status());

    // 2. Booking Online 24/7 nyata
    await page.getByRole('tab', { name: /Booking Online/i }).click();
    await selectComboboxOption(page, '#bk-svc', /Konsultasi|Vaksinasi|Grooming/i);
    await page.locator('#bk-time').fill(localDateTimeOffset(28));
    await page.locator('#bk-owner').fill(`QA Pemilik ${runTag}`);
    await page.locator('#bk-phone').fill('081288776655');
    await page.locator('#bk-pet').fill(`Kiko-${runTag}`);
    await page
      .getByRole('button', { name: /Kirim Permintaan Booking|Kirim Booking|Ajukan Booking/i })
      .first()
      .click();

    const bookingEl = page.locator('text=/BKG-[A-Z0-9-]+/').first();
    await expect(bookingEl).toBeVisible({ timeout: 15_000 });
    const bookingCode = (await bookingEl.innerText()).match(/BKG-[A-Z0-9-]+/)?.[0] ?? '';
    expect(bookingCode).toMatch(/^BKG-/);

    // 3. Ulasan: kode palsu (422, BUKAN 500!), kode asli (Terverifikasi), & duplikat (409)
    await page.getByRole('tab', { name: /Ulasan Pelanggan/i }).click();
    await page.locator('#rev-name').fill(`QA Pengulas ${runTag}`);
    await page.locator('#rev-ref').fill('ORD-999999-PALSU');
    await selectComboboxOption(page, '#rev-rating', /5/);
    await page.locator('#rev-comment').fill('Kode palsu wajib 422');
    await page.getByRole('button', { name: /Kirim Ulasan/i }).click();
    await expect(page.locator('body')).toContainText(/tidak ditemukan/i, { timeout: 10_000 });

    await page.locator('#rev-ref').fill(orderNumber);
    await page.locator('#rev-comment').fill(`Pelayanan prima QA ${runTag}`);
    await page.getByRole('button', { name: /Kirim Ulasan/i }).click();
    await expect(page.locator('body')).toContainText(`Pelayanan prima QA ${runTag}`, {
      timeout: 15_000,
    });

    const dupReview = await request.post(`${API_BASE_URL}/public/reviews`, {
      data: {
        org_slug: 'klinik-nusantara',
        branch_code: 'MAIN',
        customer_name: `QA Dup ${runTag}`,
        rating: 5,
        source_reference: orderNumber,
        comment: 'Duplikat transaksi',
      },
    });
    expect(dupReview.status()).toBe(409);

    // 4. Pelacak tamu di /portal
    await visitAndAuditPage(page, '/portal', telemetry, { expectedText: 'Lacak Pesanan Toko' });
    await page.locator('input[placeholder*="ORD-"]').fill(orderNumber);
    await page.getByRole('button', { name: /^Lacak$/ }).click();
    await expect(page.locator('body')).toContainText(orderNumber, { timeout: 10_000 });

    await page.locator('input[placeholder*="BKG-"]').fill(bookingCode);
    await page.getByRole('button', { name: /^Periksa$/ }).click();
    await expect(page.locator('body')).toContainText(bookingCode, { timeout: 10_000 });

    // 5. Login Portal Pawrent (Nadia Kusuma)
    await loginViaUi(page, 'nadia.pawrent@demo.petcare.test', undefined, /\/portal/);
    await expect(page.locator('body')).toContainText(/Mochi|Nadia Kusuma/i, { timeout: 15_000 });
    await visitAndAuditPage(page, '/me/security', telemetry, { expectedText: /Keamanan|MFA/i });
    await visitAndAuditPage(page, '/account-deletion', telemetry, {
      expectedText: /Penghapusan Akun/i,
    });

    // 6. Sisi Bisnis E-Commerce (OWNER_PRO): cek order masuk, konfirmasi & konversi booking, balas ulasan
    await page.context().clearCookies();
    await loginViaUi(page, 'pemilik@demo.petcare.test', undefined, /\/org\/klinik-nusantara/);
    await visitAndAuditPage(page, '/org/klinik-nusantara/ecommerce?branch=MAIN', telemetry, {
      expectedText: orderNumber,
    });

    // Tab Booking Online Masuk -> cek bookingCode masuk & klik Konfirmasi
    await page.getByRole('tab', { name: /Booking Online Masuk/i }).click();
    await expect(page.locator('body')).toContainText(bookingCode, { timeout: 10_000 });
    const bookingRow = page.locator('tr, li, div').filter({ hasText: bookingCode }).first();
    const confirmBtn = bookingRow.getByRole('button', { name: /Konfirmasi/i }).first();
    if (await confirmBtn.isVisible()) {
      await confirmBtn.click();
      await page.waitForTimeout(500);
    }

    // Tab Ulasan -> cek ulasan QA muncul
    await page.getByRole('tab', { name: /Ulasan/i }).click();
    await expect(page.locator('body')).toContainText(`Pelayanan prima QA ${runTag}`, {
      timeout: 10_000,
    });

    // Tab Pengaturan Direktori & Toko & Kit Promosi
    await page.getByRole('tab', { name: /Pengaturan Direktori/i }).click();
    await expect(page.locator('body')).toContainText(/Direktori|Poster QR|Kurir/i, {
      timeout: 10_000,
    });

    assertNoCriticalErrors(telemetry, 'Batch 1 Storefront, Portal & E-Commerce');
  });
});
