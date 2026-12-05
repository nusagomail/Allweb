import { expect, test } from '@playwright/test';

import { accessToken } from './auth';

// Live chat (ADR 0033): pengunjung di situs publik (port 4329) ↔ admin, realtime lewat
// Durable Object yang sama. Dua "perangkat" = dua konteks browser terpisah.
const SITE = 'http://localhost:4329';

test.describe('Live chat admin', () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ 'cf-access-jwt-assertion': await accessToken() });
  });

  test('pengunjung ↔ admin realtime, tutup, hapus', async ({ page, browser }, info) => {
    test.setTimeout(90_000);
    const name = `Tamu chat ${info.project.name} ${String(info.retry)}-${String(Date.now() % 100_000)}`;

    // Perangkat pengunjung.
    const visitorContext = await browser.newContext({
      extraHTTPHeaders: { 'cf-connecting-ip': `10.7.0.${String(info.parallelIndex + 1)}` },
    });
    const visitor = await visitorContext.newPage();
    await visitor.goto(SITE);
    await expect(
      visitor.locator('astro-island:not([ssr]):has([data-testid="chat-widget"])'),
    ).toHaveCount(1);
    await visitor.getByRole('button', { name: 'Tanya kami' }).click();
    await visitor.getByTestId('chat-handoff').click();
    const panel = visitor.getByTestId('chat-panel');
    await panel.getByLabel('Nama (opsional)').fill(name);
    await panel.getByPlaceholder('Tulis pesan…').fill('Halo, apakah ada yang online?');
    await panel.getByRole('button', { name: 'Mulai chat' }).click();
    const visitorLog = visitor.getByTestId('live-log');
    await expect(visitorLog).toContainText('Halo, apakah ada yang online?');

    // Admin: inbox gabungan & per situs menandai "baru".
    await page.goto('/chat');
    await expect(page.getByTestId('chat-link')).toContainText('baru');
    await expect(page.getByTestId('chat-list')).toContainText(name);
    await page.goto('/sites/demo-a/chat');
    await page.getByRole('link', { name: new RegExp(name) }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Chat dengan ${name}`);
    const adminLog = page.getByTestId('agent-log');
    await expect(adminLog).toContainText('Halo, apakah ada yang online?');
    await expect(page.getByTestId('agent-status')).toHaveText('Pengunjung sedang online');

    // Pengunjung melihat admin online; balasan admin muncul tanpa muat ulang.
    await expect(visitor.getByTestId('live-status')).toHaveText('Admin sedang online.');
    const reply = page.getByLabel('Balasan');
    await reply.fill('Halo! Ada yang bisa kami bantu?');
    await reply.press('Enter');
    await expect(adminLog).toContainText('Halo! Ada yang bisa kami bantu?');
    await expect(visitorLog).toContainText('Halo! Ada yang bisa kami bantu?');
    await expect(visitorLog).toContainText('Admin');

    // Pesan pengunjung muncul di admin tanpa muat ulang. Isi selalu teks biasa.
    const box = visitor.getByTestId('chat-panel').getByLabel('Pesan Anda');
    await box.fill('<b>tebal?</b>');
    await box.press('Enter');
    await expect(adminLog).toContainText('<b>tebal?</b>');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    // Tutup → pengunjung diberi tahu & bisa mulai percakapan baru.
    await page.getByRole('button', { name: 'Tutup percakapan' }).click();
    await expect(page.getByTestId('chat-status')).toHaveText('Ditutup');
    await expect(visitor.getByTestId('live-status')).toHaveText('Percakapan ini sudah ditutup.');
    await expect(
      visitor.getByTestId('chat-panel').getByRole('button', { name: 'Mulai percakapan baru' }),
    ).toBeVisible();

    // Hapus permanen (tercatat di aktivitas).
    const detail = page.url();
    await page.getByText('Hapus permanen').click();
    await page.getByRole('button', { name: 'Ya, hapus percakapan' }).click();
    await expect(page.getByRole('status')).toHaveText('Percakapan dihapus permanen.');
    expect((await page.goto(detail))?.status()).toBe(404);
    await page.goto('/sites/demo-a/activity');
    await expect(page.getByTestId('activity')).toContainText('Menghapus percakapan chat');
    await visitorContext.close();
  });

  test('WebSocket admin ditolak tanpa login Access', async ({ browser }) => {
    const anon = await browser.newContext();
    const page = await anon.newPage();
    // Halaman 403 tetap memberi origin yang sama untuk mencoba WebSocket.
    await page.goto('/');
    const result = await page.evaluate(
      () =>
        new Promise<string>((resolve) => {
          const ws = new WebSocket(
            `ws://${location.host}/sites/demo-a/chat/00000000-0000-4000-8000-000000000001/socket`,
            ['allweb-chat.v1'],
          );
          ws.onopen = () => {
            resolve('open');
          };
          ws.onerror = () => {
            resolve('ditolak');
          };
        }),
    );
    expect(result).toBe('ditolak');
    await anon.close();
  });

  test('pengaturan: modul live chat & nomor WhatsApp', async ({ page }) => {
    await page.goto('/sites/demo-a/settings');
    await expect(
      page.getByRole('form', { name: 'Modul' }).getByRole('checkbox', { name: /Live chat/ }),
    ).toBeChecked();
    const form = page.getByRole('form', { name: 'Live chat' });
    await form.getByLabel('Nomor WhatsApp (opsional)').fill('abc');
    await form.getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByRole('alert')).toContainText('Nomor WhatsApp');
  });
});
