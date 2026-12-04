import { expect, test } from '@playwright/test';

import { accessToken } from './auth';

// Pesan masuk (ADR 0017). Data contoh: e2e/seed-audit.sql (satu pesan per viewport).
test.describe('Pesan masuk', () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ 'cf-access-jwt-assertion': await accessToken() });
  });

  test('buka → dibaca → arsip → kembalikan → hapus', async ({ page }, info) => {
    const name = `Penguji ${info.project.name}`;
    let dialogs = 0;
    page.on('dialog', (d) => {
      dialogs++;
      void d.dismiss();
    });

    // Inbox gabungan memuat pesan dari semua situs.
    await page.goto('/inbox');
    await expect(page.getByTestId('inbox')).toContainText(name);
    await expect(page.getByTestId('inbox')).toContainText('Situs Demo A');

    await page.goto('/sites/demo-a/inbox');
    await page.getByRole('link', { name: new RegExp(name) }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Pesan dari ${name}`);
    await expect(page.getByTestId('message-status')).toHaveText('Sudah dibaca');
    // Isi pesan dari publik tampil sebagai teks (tag HTML tidak dijalankan).
    await expect(page.getByTestId('message-body')).toContainText('<script>alert(1)</script>');
    await expect(page.getByRole('link', { name: 'Balas lewat email' })).toHaveAttribute(
      'href',
      new RegExp(`^mailto:${info.project.name}@example\\.com\\?subject=`),
    );
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    const detail = page.url();

    await page.getByRole('button', { name: 'Tandai belum dibaca' }).click();
    await expect(page.getByTestId('inbox')).toContainText(name);
    await page.goto(detail);

    await page.getByRole('button', { name: 'Arsipkan' }).click();
    await expect(page.getByRole('status')).toHaveText('Pesan dipindah ke arsip.');
    await expect(page.getByTestId('inbox').or(page.getByTestId('inbox-empty'))).not.toContainText(
      name,
    );
    await page.getByRole('link', { name: 'Arsip', exact: true }).click();
    await expect(page.getByTestId('inbox')).toContainText(name);

    await page.goto(detail);
    await page.getByRole('button', { name: 'Kembalikan ke kotak masuk' }).click();
    await expect(page.getByTestId('message-status')).toHaveText('Sudah dibaca');

    await page.getByText('Hapus permanen').click();
    await page.getByRole('button', { name: 'Ya, hapus pesan' }).click();
    await expect(page.getByRole('status')).toHaveText('Pesan dihapus permanen.');
    expect((await page.goto(detail))?.status()).toBe(404);
    expect(dialogs).toBe(0);

    await page.goto('/sites/demo-a/activity');
    await expect(page.getByTestId('activity')).toContainText('Mengarsipkan pesan');
    await expect(page.getByTestId('activity')).toContainText('Menghapus pesan');
  });

  test('pesan situs lain tidak bisa dibuka lewat situs ini', async ({ page }) => {
    expect((await page.goto('/sites/demo-a/inbox/e2e-msg-b'))?.status()).toBe(404);
    await page.goto('/sites/demo-b/inbox');
    await expect(page.getByTestId('inbox')).toContainText('Pengunjung situs B');
    await expect(page.getByTestId('inbox')).not.toContainText('Penguji');
  });
});
