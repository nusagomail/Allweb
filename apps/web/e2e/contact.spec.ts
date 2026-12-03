import { expect, test, type Page } from '@playwright/test';

// Widget Turnstile asli diganti skrip tiruan: mengisi token seperti widget uji Cloudflare
// (kunci uji `1x000…AA` di .dev.vars → token dummy). Tidak ada jaringan ke Cloudflare.
const DUMMY_TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';

async function fakeTurnstile(page: Page, token = DUMMY_TOKEN): Promise<void> {
  await page.route('https://challenges.cloudflare.com/**', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `document.querySelectorAll('.cf-turnstile').forEach((el) => {
        const i = document.createElement('input');
        i.type = 'hidden'; i.name = 'cf-turnstile-response'; i.value = ${JSON.stringify(token)};
        el.appendChild(i);
      });`,
    }),
  );
}

// Tiap tes memakai "IP" sendiri supaya batas 5 kiriman/menit tidak saling mengganggu.
// (Di Cloudflare header ini diisi Cloudflare sendiri, tidak bisa dipalsukan pengunjung.)
let ipCounter = 0;
async function ownIp(page: Page): Promise<void> {
  ipCounter += 1;
  const worker = test.info().parallelIndex % 250;
  await page.setExtraHTTPHeaders({
    'cf-connecting-ip': `10.${String(worker)}.${String(ipCounter % 250)}.1`,
  });
}

async function fill(page: Page, labels: { name: string; email: string; message: string }) {
  const form = page.locator('[data-block="contact_form"] form');
  await form.getByLabel(labels.name).fill('Budi Santoso');
  await form.getByLabel(labels.email).fill('budi@example.com');
  await form.getByLabel(labels.message).fill('Halo, saya ingin bertanya soal layanan Anda.');
  return form;
}

test.describe('Form kontak', () => {
  test('kirim pesan → kembali ke form dengan pesan sukses', async ({ page }) => {
    await ownIp(page);
    await fakeTurnstile(page);
    await page.goto('/');
    const form = await fill(page, { name: 'Nama', email: 'Email', message: 'Pesan' });
    await expect(form.locator('input[name="cf-turnstile-response"]')).toHaveValue(DUMMY_TOKEN);
    await form.getByRole('button', { name: 'Kirim pesan' }).click();

    await expect(page).toHaveURL(/\/\?contact=sent&form=kontak#kontak$/);
    const status = page.getByRole('status');
    await expect(status).toHaveText('Terima kasih! Pesan Anda sudah terkirim.');
    await expect(status).toBeInViewport();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('bahasa Inggris: tetap di /en/ dengan pesan berbahasa Inggris', async ({ page }) => {
    await ownIp(page);
    await fakeTurnstile(page);
    await page.goto('/en/');
    const form = await fill(page, { name: 'Name', email: 'Email', message: 'Message' });
    await form.getByLabel(/Phone/).fill('+62 812 3456 7890');
    await form.getByRole('button', { name: 'Send message' }).click();
    await expect(page).toHaveURL(/\/en\/\?contact=sent&form=kontak#kontak$/);
    await expect(page.getByRole('status')).toHaveText('Thank you! Your message has been sent.');
  });

  test('verifikasi keamanan gagal → pesan error, tidak tersimpan', async ({ page }) => {
    await ownIp(page);
    await fakeTurnstile(page, 'token-palsu');
    await page.goto('/');
    const form = await fill(page, { name: 'Nama', email: 'Email', message: 'Pesan' });
    await form.getByRole('button', { name: 'Kirim pesan' }).click();
    await expect(page).toHaveURL(/contact=captcha/);
    await expect(page.getByRole('alert')).toContainText('Verifikasi keamanan gagal');
  });

  test('isian wajib dicek browser sebelum dikirim', async ({ page }) => {
    await ownIp(page);
    await fakeTurnstile(page);
    await page.goto('/');
    const form = page.locator('[data-block="contact_form"] form');
    await form.getByRole('button', { name: 'Kirim pesan' }).click();
    await expect(page).toHaveURL(/\/$/);
    expect(
      await form.getByLabel('Nama').evaluate((el: HTMLInputElement) => el.validity.valid),
    ).toBe(false);
  });

  test('kolom jebakan bot tidak terlihat dan tidak bisa difokus', async ({ page }) => {
    await page.route('https://challenges.cloudflare.com/**', (route) => route.abort());
    await page.goto('/');
    const trap = page.locator('input[name="website"]');
    await expect(trap).toHaveAttribute('tabindex', '-1');
    await expect(trap).not.toBeInViewport();
  });

  test('status palsu di URL diabaikan', async ({ page }) => {
    await page.route('https://challenges.cloudflare.com/**', (route) => route.abort());
    await page.goto('/?contact=<b>x</b>&form=kontak');
    await expect(page.locator('[data-contact-status]')).toHaveCount(0);
  });

  test('POST dari situs lain ditolak (cek Origin)', async ({ request }) => {
    const res = await request.post('/api/contact', {
      headers: { origin: 'https://evil.example' },
      form: { name: 'x' },
      maxRedirects: 0,
    });
    expect(res.status()).toBe(403);
  });
});
