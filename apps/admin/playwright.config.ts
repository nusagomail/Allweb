import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { defineConfig, devices } from '@playwright/test';

const PORT = 4330;
// Opsional: pakai Chromium yang sudah terpasang di mesin (mis. container dev).
const executablePath = process.env['PW_CHROMIUM_PATH'];
const launchOptions = executablePath ? { executablePath } : {};

// Dev registry wrangler TERSENDIRI per run: admin menjangkau Durable Object live chat milik Worker
// web lewat registry ini (ADR 0033). Registry bawaan bisa berisi entri `allweb` dari server yang baru
// dimatikan (mis. E2E web tepat sebelumnya); entri itu dianggap hidup 90 detik dan menahan server web
// baru mendaftar, sehingga admin menyambung ke alamat mati. Folder baru menghindari sisa run lain.
const devRegistry = mkdtempSync(join(tmpdir(), 'allweb-e2e-registry-'));
const serverEnv = {
  ASTRO_TELEMETRY_DISABLED: '1',
  WRANGLER_SEND_METRICS: 'false',
  CLOUDFLARE_DEV_REGISTRY_PATH: devRegistry,
};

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
  webServer: [
    // Situs publik (data lokal + seed, sama seperti tes apps/web): tujuan tautan pratinjau.
    // Dijalankan lebih dulu; D1/KV/R2 lokal dipakai bersama admin (ADR 0015).
    {
      command:
        '([ -f .dev.vars ] || cp .dev.vars.example .dev.vars) && pnpm db:local && pnpm build && pnpm exec astro preview --ignore-lock --port 4329',
      cwd: '../web',
      url: 'http://localhost:4329',
      reuseExistingServer: !process.env['CI'],
      timeout: 180_000,
      env: serverEnv,
    },
    // Admin: kunci tes baru, contoh audit log, build, lalu jalankan di workerd.
    {
      command: `node scripts/e2e-env.mjs && pnpm db:e2e && pnpm build && pnpm exec astro preview --ignore-lock --port ${String(PORT)}`,
      // Tanpa token server menjawab 403; Playwright menganggap itu sudah siap.
      url: `http://localhost:${String(PORT)}/`,
      reuseExistingServer: false,
      timeout: 180_000,
      env: serverEnv,
    },
  ],
});
