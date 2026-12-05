import { expect, test, type Page } from '@playwright/test';

// Chatbot (ADR 0032). Lokal memakai AI palsu + pencari statis (.dev.vars: AI_TEST_MODE=1):
// tanpa jaringan & biaya. Demo A: modul AI menyala; Demo B: mati.
const PORT = 4329;
const at = (host: string, path = '/') => `http://${host}:${String(PORT)}${path}`;

// "IP" sendiri per tes supaya batas 10 pertanyaan/menit tidak saling mengganggu.
let ipCounter = 0;
async function ownIp(page: Page): Promise<void> {
  ipCounter += 1;
  await page.setExtraHTTPHeaders({
    'cf-connecting-ip': `10.9.${String(test.info().parallelIndex % 250)}.${String(ipCounter % 250)}`,
  });
}

test.describe('Chatbot situs', () => {
  test('buka → tanya → jawaban + sumber → tutup dengan Esc', async ({ page }) => {
    await ownIp(page);
    const violations: string[] = [];
    page.on('console', (m) => {
      if (/Content.Security.Policy/i.test(m.text())) violations.push(m.text());
    });
    await page.goto('/');
    const launcher = page.getByRole('button', { name: 'Tanya kami' });
    await expect(launcher).toBeVisible();
    // Island harus sudah hidup sebelum diklik.
    await expect(
      page.locator('astro-island:not([ssr]):has([data-testid="chat-widget"])'),
    ).toHaveCount(1);
    await launcher.click();
    await expect(launcher).toHaveAttribute('aria-expanded', 'true');
    const panel = page.getByTestId('chat-panel');
    await expect(panel.getByRole('heading', { name: 'Tanya tentang Situs Demo A' })).toBeVisible();
    const box = panel.getByLabel('Pertanyaan Anda');
    await expect(box).toBeFocused();

    await box.fill('Jam berapa toko buka?');
    await box.press('Enter');
    const log = page.getByTestId('chat-log');
    await expect(log).toContainText('Jam berapa toko buka?');
    await expect(log).toContainText('[AI tes:chatbot]');
    await expect(log.getByRole('link', { name: 'Situs Demo A' })).toHaveAttribute('href', '/');

    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(launcher).toBeFocused();

    // Widget tidak membuat halaman melebar di layar kecil.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    expect(violations).toEqual([]);
  });

  test('bahasa Inggris memakai label Inggris', async ({ page }) => {
    await page.goto('/en/');
    await expect(page.getByRole('button', { name: 'Ask us' })).toBeVisible();
  });

  test('situs tanpa modul AI: chatbot tidak ada & API menolak', async ({ page }) => {
    await page.goto(at('situs-b.localhost'));
    await expect(page.getByTestId('site-name')).toHaveText('Situs Demo B');
    // Demo B hanya punya live chat (ADR 0033), bukan chatbot.
    await expect(page.getByRole('button', { name: 'Chat with us' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ask us' })).toHaveCount(0);
    // Dari dalam halaman (hostname *.localhost hanya dikenali browser).
    const status = await page.evaluate(async () => {
      const r = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question: 'Halo semua', locale: 'en' }),
      });
      return r.status;
    });
    expect(status).toBe(503);
  });

  test('API: hanya JSON dari situs sendiri, isian dicek, tanpa cache', async ({ page }) => {
    await ownIp(page);
    await page.goto('/');
    const ok = await page.request.post('/api/chat', {
      data: { question: 'Apa layanan Anda?', locale: 'id' },
    });
    expect(ok.status()).toBe(200);
    expect(ok.headers()['cache-control']).toBe('no-store');
    const body = (await ok.json()) as { answer: string; sources: { path: string }[] };
    expect(body.answer).toContain('[AI tes:chatbot]');
    expect(body.sources[0]?.path).toBe('/');

    const bad = await page.request.post('/api/chat', { data: { question: 'x', locale: 'id' } });
    expect(bad.status()).toBe(422);
    const form = await page.request.post('/api/chat', {
      form: { question: 'Apa layanan Anda?', locale: 'id' },
    });
    expect(form.status()).toBe(403);
    const foreign = await page.request.post('/api/chat', {
      data: { question: 'Apa layanan Anda?', locale: 'id' },
      headers: { origin: 'https://jahat.example' },
    });
    expect(foreign.status()).toBe(403);
    expect((await page.request.get('/api/chat')).status()).toBe(405);
  });
});
