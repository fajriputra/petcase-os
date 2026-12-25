import { defineConfig } from '@playwright/test';

const BASE_URL = process.env['E2E_BASE_URL'] ?? 'http://localhost:3010';
const HEADLESS = process.env['E2E_HEADLESS'] === 'true';
const SLOW_MO = Number(process.env['E2E_SLOW_MO'] ?? (HEADLESS ? '0' : '45'));

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: Number(process.env['E2E_TIMEOUT_MS'] ?? '300000'),
  expect: {
    timeout: 15_000,
  },
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['json', { outputFile: 'test-results/uat-results.json' }],
  ],
  outputDir: 'test-results',
  use: {
    baseURL: BASE_URL,
    channel: 'chrome',
    headless: HEADLESS,
    viewport: { width: 1280, height: 720 },
    actionTimeout: 15_000,
    navigationTimeout: 25_000,
    video: {
      mode: 'on',
      size: { width: 1280, height: 720 },
    },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: {
      slowMo: SLOW_MO,
    },
  },
});
