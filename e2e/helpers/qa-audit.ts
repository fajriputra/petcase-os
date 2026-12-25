import * as crypto from 'node:crypto';
import { expect, type Page, type Response } from '@playwright/test';

export const API_BASE_URL = process.env['E2E_API_URL'] ?? 'http://localhost:3011/api/v1';
export const DEMO_PASSWORD = process.env['E2E_DEMO_PASSWORD'] ?? 'PetCare#2026';
export const HUMAN_PACE = process.env['E2E_HUMAN_PACE'] === 'true';

/** Valid 1x1 emerald PNG buffer (magic bytes valid untuk uji unggah gambar QRIS/bukti bayar/foto). */
export const MINIMAL_VALID_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

export async function humanPause(page: Page, ms = 650): Promise<void> {
  if (HUMAN_PACE) {
    await page.waitForTimeout(ms);
  }
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function decodeBase32(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/=+$/, '').replace(/\s+/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error(`Karakter Base32 tidak valid: ${ch}`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** Generate RFC 6238 TOTP 6-digit code identik dengan backend apps/api/src/common/security/crypto.util.ts. */
export function generateTotpCode(secretBase32: string, timestampMs = Date.now()): string {
  const counter = Math.floor(timestampMs / 1000 / 30);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', decodeBase32(secretBase32)).update(counterBuf).digest();
  const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;
  const binCode =
    (((hmac[offset] ?? 0) & 0x7f) << 24) |
    (((hmac[offset + 1] ?? 0) & 0xff) << 16) |
    (((hmac[offset + 2] ?? 0) & 0xff) << 8) |
    ((hmac[offset + 3] ?? 0) & 0xff);
  return String(binCode % 1_000_000).padStart(6, '0');
}

export interface PageTelemetry {
  pageErrors: string[];
  consoleErrors: string[];
  serverErrors: Array<{ status: number; url: string; method: string }>;
  guestAuthCalls: Array<{ status: number; url: string }>;
}

export function attachQaTelemetry(
  page: Page,
  options?: { trackGuestAuth?: boolean },
): PageTelemetry {
  const telemetry: PageTelemetry = {
    pageErrors: [],
    consoleErrors: [],
    serverErrors: [],
    guestAuthCalls: [],
  };

  page.on('pageerror', (err) => {
    telemetry.pageErrors.push(err.message);
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (!text.includes('Failed to load resource: the server responded with a status of 4')) {
        telemetry.consoleErrors.push(text);
      }
    }
  });

  page.on('response', (res: Response) => {
    const status = res.status();
    const url = res.url();
    if (status >= 500) {
      telemetry.serverErrors.push({ status, url, method: res.request().method() });
    }
    if (
      options?.trackGuestAuth &&
      (url.includes('/api/v1/me') || url.includes('/api/v1/auth/refresh'))
    ) {
      telemetry.guestAuthCalls.push({ status, url });
    }
  });

  return telemetry;
}

export function assertNoCriticalErrors(telemetry: PageTelemetry, label: string): void {
  expect(
    telemetry.serverErrors,
    `[${label}] Ditemukan response HTTP >= 500: ${JSON.stringify(telemetry.serverErrors)}`,
  ).toEqual([]);
  expect(
    telemetry.pageErrors,
    `[${label}] Ditemukan uncaught pageerror: ${JSON.stringify(telemetry.pageErrors)}`,
  ).toEqual([]);
}

/**
 * Audit bebas token enum mentah ber-underscore di tampilan pengguna (di luar elemen <code>/<pre>/font-mono).
 */
export async function findVisibleRawEnumTokens(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const rawEnumPattern = /\b[A-Z]{2,}_[A-Z0-9_]{2,}\b/g;
    const allowedCodeWords = new Set(['QRIS_DYNAMIC', 'QRIS_STATIC']);
    const found = new Set<string>();

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      const parent = node.parentElement;
      if (parent) {
        const tag = parent.tagName.toLowerCase();
        const isHidden =
          tag === 'script' ||
          tag === 'style' ||
          tag === 'noscript' ||
          tag === 'code' ||
          tag === 'pre' ||
          tag === 'option' ||
          parent.classList.contains('font-mono') ||
          getComputedStyle(parent).display === 'none' ||
          getComputedStyle(parent).visibility === 'hidden';
        if (!isHidden) {
          const text = node.textContent ?? '';
          const matches = text.match(rawEnumPattern);
          if (matches) {
            for (const m of matches) {
              if (!allowedCodeWords.has(m)) {
                found.add(m);
              }
            }
          }
        }
      }
      node = walker.nextNode();
    }
    return Array.from(found);
  });
}

/**
 * Login melalui UI /auth/login (menunggu hidrasi React penuh via disabled={!isHydrated}).
 */
export async function loginViaUi(
  page: Page,
  email: string,
  password: string = DEMO_PASSWORD,
  expectedUrlPattern: RegExp = /\/(org\/|select-org|portal|platform|onboarding)/,
): Promise<void> {
  await page.goto('/auth/login', { waitUntil: 'domcontentloaded' });
  const submitBtn = page.getByRole('button', { name: /^Masuk$/ });
  await expect(submitBtn).toBeEnabled({ timeout: 20_000 });
  const emailInput = page.locator('input[name="email"]');
  const passwordInput = page.locator('input[name="password"]');
  await emailInput.fill(email);
  await passwordInput.fill(password);
  await expect(emailInput).toHaveValue(email);
  await expect(passwordInput).toHaveValue(password);
  await submitBtn.click();
  await page.waitForURL(expectedUrlPattern, { timeout: 25_000, waitUntil: 'commit' });
  await page.locator('main, h1, h2').first().waitFor({ state: 'visible', timeout: 15_000 });
  await humanPause(page, 600);
}

/**
 * Pilih opsi dari komponen Combobox/Select kustom Pawsnora berbasis cmdk Popover.
 */
export async function selectComboboxOption(
  page: Page,
  triggerSelector: string,
  optionLabel: string | RegExp,
  searchText?: string,
): Promise<void> {
  const trigger = page.locator(triggerSelector).first();
  await expect(trigger).toBeVisible({ timeout: 15_000 });
  await trigger.click();
  if (searchText) {
    const searchInput = page.locator('[cmdk-input], input[placeholder*="Cari"]').last();
    if (await searchInput.isVisible({ timeout: 2_000 }).catch(() => false)) {
      await searchInput.fill(searchText);
    }
  }
  const option = page.getByRole('option', { name: optionLabel }).first();
  await expect(option).toBeVisible({ timeout: 10_000 });
  await option.click();
}

/**
 * Pilih opsi valid pertama (non-placeholder) dari sebuah Combobox/Select kustom.
 */
export async function selectFirstValidComboboxOption(
  page: Page,
  triggerSelector: string,
): Promise<string> {
  const trigger = page.locator(triggerSelector).first();
  await expect(trigger).toBeVisible({ timeout: 15_000 });
  await trigger.click();
  const options = page.getByRole('option');
  await expect(options.first()).toBeVisible({ timeout: 10_000 });
  const count = await options.count();
  for (let i = 0; i < count; i += 1) {
    const opt = options.nth(i);
    const label = (await opt.innerText()).trim();
    if (label && !/^Pilih\b/i.test(label) && !/^Semua\b/i.test(label)) {
      await opt.click();
      return label;
    }
  }
  const fallback = (await options.first().innerText()).trim();
  await options.first().click();
  return fallback;
}

/**
 * Format datetime-local (YYYY-MM-DDTHH:mm) pada offset jam tertentu dari sekarang.
 */
export function localDateTimeOffset(hoursFromNow: number): string {
  const d = new Date(Date.now() + hoursFromNow * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Kunjungi rute cepat tanpa menunggu networkidle (aman untuk halaman SSE realtime),
 * pastikan konten utama tampil, nol error 500, nol crash JS, dan nol underscore mentah.
 */
export async function visitAndAuditPage(
  page: Page,
  url: string,
  telemetry: PageTelemetry,
  options?: { expectedText?: string | RegExp; skipRawEnumCheck?: boolean },
): Promise<void> {
  const res = await page.goto(url, { waitUntil: 'domcontentloaded' });
  if (res) {
    expect(res.status(), `Route ${url} mengembalikan status ${res.status()}`).toBeLessThan(500);
  }
  await page.locator('h1, h2, main').first().waitFor({ state: 'visible', timeout: 15_000 });

  if (options?.expectedText) {
    await expect(page.locator('body')).toContainText(options.expectedText, { timeout: 15_000 });
  }

  const bodyText = await page.locator('body').innerText();
  expect(bodyText, `Route ${url} menampilkan Next.js Application Error`).not.toContain(
    'Application error: a client-side exception',
  );
  expect(bodyText, `Route ${url} menampilkan 500 Internal Server Error`).not.toContain(
    'Internal Server Error',
  );

  if (!options?.skipRawEnumCheck) {
    const rawEnums = await findVisibleRawEnumTokens(page);
    expect(
      rawEnums,
      `Route ${url} membocorkan token enum ber-underscore di tampilan UI: ${rawEnums.join(', ')}`,
    ).toEqual([]);
  }

  assertNoCriticalErrors(telemetry, url);
  await humanPause(page, 550);
}
