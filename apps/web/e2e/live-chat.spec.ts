import { expect, test, type Page } from '@playwright/test';

// Live chat (ADR 0033) dari sisi pengunjung. Demo A: chatbot + live chat (alih ke admin);
// Demo B: live chat saja + WhatsApp. Balasan admin realtime dites di E2E apps/admin.
const PORT = 4329;
const at = (host: string, path = '/') => `http://${host}:${String(PORT)}${path}`;

// "IP" sendiri per tes supaya batas 10 percakapan/menit tidak saling mengganggu.
let ipCounter = 0;
async function ownIp(page: Page): Promise<void> {
  ipCounter += 1;
  await page.setExtraHTTPHeaders({
    'cf-connecting-ip': `10.8.${String(test.info().parallelIndex % 250)}.${String(ipCounter % 250)}`,
  });
}

async function widgetReady(page: Page): Promise<void> {
  await expect(
    page.locator('astro-island:not([ssr]):has([data-testid="chat-widget"])'),
  ).toHaveCount(1);
}

test.describe('Live chat pengunjung', () => {
  test('mulai chat → pesan tersimpan → berlanjut setelah pindah halaman', async ({
    page,
  }, info) => {
    await ownIp(page);
    const violations: string[] = [];
    page.on('console', (m) => {
      if (/Content.Security.Policy/i.test(m.text())) violations.push(m.text());
    });
    await page.goto(at('situs-b.localhost'));
    await widgetReady(page);
    const launcher = page.getByRole('button', { name: 'Chat with us' });
    await launcher.click();
    const panel = page.getByTestId('chat-panel');
    await expect(panel.getByRole('heading', { name: 'Chat with Situs Demo B' })).toBeVisible();
    // Pilihan WhatsApp dengan teks awal.
    await expect(panel.getByRole('link', { name: 'Chat on WhatsApp' })).toHaveAttribute(
      'href',
      /^https:\/\/wa\.me\/6281234567890\?text=Hello%20Situs%20Demo%20B/,
    );

    const first = `Halo dari ${info.project.name}`;
    await panel.getByLabel('Name (optional)').fill(`Tamu ${info.project.name}`);
    await panel.getByPlaceholder('Write a message…').fill(first);
    await panel.getByRole('button', { name: 'Start chat' }).click();

    const log = page.getByTestId('live-log');
    await expect(log).toContainText(first);
    await expect(page.getByTestId('live-status')).toHaveText(/reply as soon as possible/);
    const box = panel.getByLabel('Your message');
    await box.fill('Pesan kedua');
    await box.press('Enter');
    await expect(log).toContainText('Pesan kedua');

    // Pindah halaman: percakapan dilanjutkan (riwayat dari server).
    await page.goto(at('situs-b.localhost', '/id/'));
    await widgetReady(page);
    await page.getByRole('button', { name: 'Chat dengan kami' }).click();
    await expect(page.getByTestId('live-log')).toContainText(first);
    await expect(page.getByTestId('live-log')).toContainText('Pesan kedua');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    expect(violations).toEqual([]);
  });

  test('dari chatbot → "Bicara dengan admin": riwayat chatbot ikut', async ({ page }) => {
    await ownIp(page);
    await page.goto('/');
    await widgetReady(page);
    await page.getByRole('button', { name: 'Tanya kami' }).click();
    const panel = page.getByTestId('chat-panel');
    const question = panel.getByLabel('Pertanyaan Anda');
    await question.fill('Berapa ongkos kirim?');
    await question.press('Enter');
    await expect(page.getByTestId('chat-log')).toContainText('[AI tes:chatbot]');

    await page.getByTestId('chat-handoff').click();
    await expect(panel.getByRole('heading', { name: 'Chat dengan Situs Demo A' })).toBeVisible();
    await panel.getByPlaceholder('Tulis pesan…').fill('Saya mau bicara dengan orang');
    await panel.getByRole('button', { name: 'Mulai chat' }).click();
    const log = page.getByTestId('live-log');
    await expect(log).toContainText('Saya mau bicara dengan orang');
    // Riwayat chatbot tersimpan di percakapan (terlihat juga oleh admin).
    await expect(log).toContainText('Berapa ongkos kirim?');
    await expect(log).toContainText('[AI tes:chatbot]');

    // Bisa kembali ke chatbot.
    await panel.getByRole('button', { name: 'Kembali ke asisten' }).click();
    await expect(page.getByTestId('chat-log')).toBeVisible();
  });

  test('keamanan: JSON saja, isian dicek, token salah ditolak', async ({ page }) => {
    await ownIp(page);
    await page.goto('/');
    const result = await page.evaluate(async () => {
      const post = (body: string, type = 'application/json') =>
        fetch('/api/live-chat', { method: 'POST', headers: { 'content-type': type }, body });
      const form = await post('message=hai', 'application/x-www-form-urlencoded');
      const empty = await post(JSON.stringify({ locale: 'id', message: '   ' }));
      const ok = await post(JSON.stringify({ locale: 'id', message: 'tes keamanan' }));
      const created: { id: string; token: string } = await ok.json();
      const tryConnect = (protocols: string[]) =>
        new Promise<string>((resolve) => {
          const ws = new WebSocket(
            `ws://${location.host}/api/live-chat/socket?c=${created.id}`,
            protocols,
          );
          ws.onopen = () => {
            ws.close();
            resolve('open');
          };
          ws.onerror = () => {
            resolve('ditolak');
          };
        });
      return {
        form: form.status,
        empty: empty.status,
        ok: ok.status,
        cache: ok.headers.get('cache-control'),
        tokenLength: created.token.length,
        wrongToken: await tryConnect(['allweb-chat.v1', `token.${'A'.repeat(43)}`]),
        noToken: await tryConnect(['allweb-chat.v1']),
        rightToken: await tryConnect(['allweb-chat.v1', `token.${created.token}`]),
      };
    });
    expect(result).toEqual({
      form: 403,
      empty: 422,
      ok: 201,
      cache: 'no-store',
      tokenLength: 43,
      wrongToken: 'ditolak',
      noToken: 'ditolak',
      rightToken: 'open',
    });
  });
});
