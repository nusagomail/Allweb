import { defineConfig, devices } from '@playwright/test';

const PORT = 4329;
// Opsional: pakai Chromium yang sudah terpasang di mesin (mis. container dev).
const executablePath = process.env['PW_CHROMIUM_PATH'];
const launchOptions = executablePath ? { executablePath } : {};

/**
 * Tes E2E di 3 viewport (BLUEPRINT §15): HP, tablet, desktop.
 * Semua memakai Chromium supaya CI cukup memasang satu browser.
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
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'], launchOptions },
    },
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
  // D1 lokal (migrasi + seed dua situs demo), build produksi, lalu jalankan di workerd.
  // --ignore-lock: tetap di foreground (Astro 7 otomatis ke background bila mendeteksi agen AI).
  webServer: {
    command: `([ -f .dev.vars ] || cp .dev.vars.example .dev.vars) && pnpm db:local && pnpm build && pnpm exec astro preview --ignore-lock --port ${String(PORT)}`,
    url: `http://localhost:${String(PORT)}`,
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
    env: { ASTRO_TELEMETRY_DISABLED: '1', WRANGLER_SEND_METRICS: 'false' },
  },
});
