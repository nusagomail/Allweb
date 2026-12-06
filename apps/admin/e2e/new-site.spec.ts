import { expect, test } from '@playwright/test';

import { accessToken } from './auth';

// Wizard situs baru + domain (ADR 0018). Setiap viewport membuat situsnya sendiri.
const WEB = 'http://localhost:4329';

test.describe('Situs baru & domain', () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ 'cf-access-jwt-assertion': await accessToken() });
  });

  test('wizard → situs draf + domain + checklist → kelola domain', async ({
    page,
    request,
  }, info) => {
    test.setTimeout(60_000);
    const n = String(Date.now() % 1_000_000);
    const name = `Situs Uji ${info.project.name} ${n}`;
    const slug = `situs-uji-${info.project.name}-${n}`;
    const host = `uji-${info.project.name}-${n}.localhost`;

    await page.goto('/');
    await page.getByRole('main').getByRole('link', { name: 'Situs baru' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Buat situs baru');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    // Domain milik situs lain ditolak; isian tetap ada.
    await page.getByLabel('Nama situs').fill(name);
    await page.getByLabel('Domain situs').fill('situs-b.localhost');
    await page.getByRole('button', { name: 'Buat situs (draf)' }).click();
    await expect(page.getByRole('alert')).toContainText('Situs Demo B');
    await expect(page.getByLabel('Nama situs')).toHaveValue(name);

    await page.getByRole('checkbox', { name: 'Bahasa Inggris' }).uncheck();
    await page.getByLabel('Domain situs').fill(`https://${host.toUpperCase()}/`);
    await page.getByRole('button', { name: 'Buat situs (draf)' }).click();

    await expect(page).toHaveURL(new RegExp(`/sites/${slug}/domains\\?created=1$`));
    await expect(page.getByRole('status')).toContainText(`“${name}” dibuat sebagai draf`);
    const row = page.locator(`[data-hostname="${host}"]`);
    await expect(row).toContainText('utama');
    await expect(page.getByRole('region', { name: /Langkah menyambungkan/ })).toContainText(
      'allweb-staging',
    );

    // Situs publik: draf → 404, tetapi cek koneksi domain menjawab id situs.
    const pub = (path: string) =>
      request.get(`${WEB}${path}`, { headers: { host: `${host}:4329` } });
    expect((await pub('/')).status()).toBe(404);
    expect(await (await pub('/.well-known/allweb-site')).text()).toMatch(/^[0-9a-f-]{36}$/);

    // Domain kedua → jadikan utama → hapus domain pertama.
    const second = `www2-${host}`;
    await page.getByLabel('Domain', { exact: true }).fill(second);
    await page.getByRole('button', { name: 'Tambah domain' }).click();
    await expect(page.getByRole('status')).toContainText('Domain ditambahkan');
    await page
      .locator(`[data-hostname="${second}"]`)
      .getByRole('button', { name: 'Jadikan utama' })
      .click();
    await expect(page.getByRole('status')).toHaveText('Domain utama diganti.');
    await expect(page.locator(`[data-hostname="${second}"]`)).toContainText('utama');
    await row.getByText('Hapus', { exact: true }).click();
    await row.getByRole('button', { name: 'Ya, hapus' }).click();
    await expect(page.getByRole('status')).toHaveText('Domain dihapus dari situs ini.');
    await expect(page.locator(`[data-hostname="${host}"]`)).toHaveCount(0);

    // Domain lokal tidak bisa dihubungi lewat https → belum tersambung.
    await page.getByRole('button', { name: 'Cek koneksi domain' }).click();
    await expect(page.getByTestId('domain-check')).not.toHaveText('Tersambung ✓');

    // Ringkasan: checklist persiapan, domain sudah selesai.
    await page.goto(`/sites/${slug}`);
    const setup = page.getByTestId('setup-checklist');
    await expect(setup.locator('[data-done="ya"]')).toContainText('domain');
    await expect(setup.getByRole('link', { name: 'Aktifkan situs' })).toBeVisible();
    await page.goto(`/sites/${slug}/pages`);
    await expect(page.getByTestId('page-list')).toContainText('Beranda');

    await page.goto('/activity');
    await expect(page.getByTestId('activity')).toContainText('Membuat situs');
  });

  test('alamat admin "new" dan alamat yang sudah dipakai ditolak', async ({ page }) => {
    await page.goto('/sites/new');
    await page.getByLabel('Nama situs').fill('Apa saja');
    await page.getByLabel('Alamat admin (opsional)').fill('new');
    await page.getByRole('button', { name: 'Buat situs (draf)' }).click();
    await expect(page.getByRole('alert')).toContainText('tidak boleh dipakai');
    await page.getByLabel('Alamat admin (opsional)').fill('demo-a');
    await page.getByRole('button', { name: 'Buat situs (draf)' }).click();
    await expect(page.getByRole('alert')).toContainText('sudah dipakai');
  });
});
