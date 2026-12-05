import { expect, test } from '@playwright/test';

import { accessToken } from './auth';

// Halaman AI (ADR 0028). E2E memakai penyedia AI palsu (APP_ENV=test, scripts/e2e-env.mjs):
// tanpa jaringan dan tanpa biaya. Situs Demo A: modul `ai` menyala; Demo B: mati.

test.describe('AI per situs', () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ 'cf-access-jwt-assertion': await accessToken() });
  });

  test('status, uji coba, dan pemakaian bertambah', async ({ page }, info) => {
    await page.goto('/sites/demo-a');
    const menu = page.getByRole('navigation', { name: 'Menu Situs Demo A' });
    await menu.getByRole('link', { name: 'AI', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'AI' })).toBeVisible();
    await expect(page.getByTestId('ai-service')).toHaveText('Aktif');
    await expect(page.getByTestId('ai-module')).toContainText('Menyala');
    const usage = async () =>
      Number(/(\d+) dari/.exec((await page.getByTestId('ai-usage').textContent()) ?? '')?.[1]);
    const before = await usage();

    const question = `Halo dari ${info.project.name}`;
    await page.getByLabel('Pertanyaan').fill(question);
    await page.getByRole('button', { name: 'Kirim ke AI' }).click();
    await expect(page.getByTestId('ai-answer')).toContainText(`[AI tes:test] ${question}`);
    await expect(page.getByLabel('Pertanyaan')).toHaveValue(question);
    expect(await usage()).toBeGreaterThan(before);
  });

  test('modul mati: form nonaktif dan arahan ke Pengaturan', async ({ page }) => {
    await page.goto('/sites/demo-b/ai');
    await expect(page.getByTestId('ai-module')).toContainText('Mati');
    await expect(page.getByRole('note')).toContainText('Pengaturan → Modul');
    await expect(page.getByRole('button', { name: 'Kirim ke AI' })).toBeDisabled();

    // Permintaan langsung tetap ditolak di server.
    const res = await page.request.post('/sites/demo-b/ai', {
      form: { prompt: 'Halo' },
      headers: { origin: new URL(page.url()).origin },
    });
    expect(res.status()).toBe(422);
    expect(await res.text()).toContain('Fitur AI dimatikan untuk situs ini');
  });
});
