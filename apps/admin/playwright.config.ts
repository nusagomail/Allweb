import { defineConfig, devices } from '@playwright/test';

const PORT = 4330;
// Opsional: pakai Chromium yang sudah terpasang di mesin (mis. container dev).
const executablePath = process.env['PW_CHROMIUM_PATH'];
const launchOptions = executablePath ? { executablePath } : {};

/**
 * Tes E2E admin di 3 viewport (BLUEPRINT §15). Login Cloudflare Access ditiru dengan token
 * yang ditandatangani kunci tes lokal (ADR 0014, scripts/e2e-env.mjs).
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${String(PORT)}`,
    trace: 'off',
    launchOptions,
  },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'], launchOptions } },
    {
      name: 'tablet',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 820, height: 1180 },
        isMobile: true,
        hasTouch: true,
        launchOptions,
      },
    },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, launchOptions },
    },
  ],
  // Kunci tes baru + D1 lokal (migrasi + seed), build, lalu jalankan di workerd.
  // Server dipakai ulang hanya di laptop; kunci di e2e/.auth harus cocok dengan server itu.
  webServer: {
    command: `node scripts/e2e-env.mjs && pnpm db:local && pnpm build && pnpm exec astro preview --ignore-lock --port ${String(PORT)}`,
    // Tanpa token server menjawab 403; Playwright menganggap itu sudah siap.
    url: `http://localhost:${String(PORT)}/`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: { ASTRO_TELEMETRY_DISABLED: '1', WRANGLER_SEND_METRICS: 'false' },
  },
});
