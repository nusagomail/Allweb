import { expect, test, type Page } from '@playwright/test';

import { accessToken } from './auth';

// Pesanan di admin (ADR 0037). Pesanan dibuat lewat situs publik lokal (port 4329, database
// sama) memakai gateway SIMULASI, lalu dilihat/dibatalkan di admin.
const WEB = 'http://localhost:4329';

/** Beli Kopi Pesisir (stok tidak dilacak) atas nama `buyer`; kembalikan nomor pesanan. */
async function placeOrder(
  page: Page,
  buyer: string,
  pay: boolean,
  method = 'Simulasi (uji coba)',
): Promise<string> {
  await page.goto(`${WEB}/shop/kopi-pesisir`);
  await page.getByTestId('add-to-cart').getByLabel('Jumlah').fill('2');
  await page.getByTestId('add-to-cart').getByRole('button').click();
  await page.getByTestId('to-checkout').click();
  const form = page.getByTestId('checkout-form');
  await form.getByLabel('Nama lengkap').fill(buyer);
  await form.getByLabel('Email').fill('pembeli@example.com');
  await form.getByLabel('Nomor telepon/WhatsApp').fill('0812-3456-7890');
  await form.getByLabel('Alamat pengiriman').fill('Jl. Pantai No. 1, Pangandaran');
  await form.getByRole('radio', { name: method }).check();
  await page.getByTestId('place-order').click();
  const heading =
    method === 'Simulasi (uji coba)'
      ? await page.getByTestId('fake-gateway').locator('h1').textContent()
      : await page.getByTestId('order').locator('h1').textContent();
  const number = /([2-9A-Z]{4}-[2-9A-Z]{4})/.exec(heading ?? '')?.[1];
  if (!number) throw new Error(`nomor pesanan tidak ditemukan: ${String(heading)}`);
  if (pay) await page.getByRole('button', { name: 'Bayar (simulasi)' }).click();
  return number;
}

test.describe('Admin: pesanan toko', () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ 'cf-access-jwt-assertion': await accessToken() });
  });

  test('pesanan menunggu bayar: cari, lihat detail, batalkan (tercatat di aktivitas)', async ({
    page,
  }, info) => {
    const buyer = `Pembeli ${info.project.name} ${String(info.retry)} ${String(Date.now() % 1_000_000)}`;
    const number = await placeOrder(page, buyer, false);

    await page.goto('/sites/demo-a/shop');
    await page.getByTestId('orders-link').click();
    await expect(page.locator('h1')).toHaveText('Pesanan');
    await page.getByLabel('Cari').fill(buyer);
    await page.getByRole('button', { name: 'Cari' }).click();
    const list = page.getByTestId('order-list');
    await expect(list.locator('li')).toHaveCount(1);
    await expect(list).toContainText(number);
    await expect(list.getByTestId('order-status')).toHaveText('Menunggu bayar');
    await expect(list).toContainText('2 barang');

    await list.getByRole('link', { name: number }).click();
    await expect(page.locator('h1')).toHaveText(`Pesanan ${number}`);
    await expect(page.getByTestId('order-total')).toHaveText('Rp 170.000');
    await expect(page.getByTestId('order-item')).toContainText('Kopi Pesisir 250 g');
    await expect(page.getByTestId('order-buyer')).toContainText(buyer);
    await expect(page.getByTestId('order-buyer')).toContainText('Jl. Pantai No. 1');
    await expect(page.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute(
      'href',
      'https://wa.me/6281234567890',
    );
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    await page.getByText('Batalkan pesanan ini…').click();
    await page.getByRole('button', { name: `Ya, batalkan pesanan ${number}` }).click();
    await expect(page.getByRole('status')).toContainText('Pesanan dibatalkan');
    await expect(page.getByTestId('order-status')).toHaveText('Dibatalkan');
    await expect(page.getByText('Batalkan pesanan ini…')).toHaveCount(0);

    await page.goto('/sites/demo-a/activity');
    await expect(page.locator('main')).toContainText('Membatalkan pesanan');
  });

  test('pesanan lunas: tampil di tab Lunas, tidak bisa dibatalkan', async ({ page }, info) => {
    const buyer = `Lunas ${info.project.name} ${String(info.retry)} ${String(Date.now() % 1_000_000)}`;
    const number = await placeOrder(page, buyer, true);

    await page.goto(`/sites/demo-a/shop/orders?status=paid&q=${encodeURIComponent(buyer)}`);
    await expect(page.getByRole('link', { name: 'Lunas', exact: false }).first()).toHaveAttribute(
      'aria-current',
      'page',
    );
    const list = page.getByTestId('order-list');
    await expect(list).toContainText(number);
    await list.getByRole('link', { name: number }).click();
    await expect(page.getByTestId('order-status')).toHaveText('Lunas');
    await expect(page.locator('main')).toContainText('Simulasi (bukan uang sungguhan)');
    await expect(page.getByText('Batalkan pesanan ini…')).toHaveCount(0);

    // Tab "Menunggu bayar" dengan pencarian yang sama: kosong.
    await page.goto(`/sites/demo-a/shop/orders?status=pending&q=${encodeURIComponent(buyer)}`);
    await expect(page.getByTestId('orders-empty')).toBeVisible();
  });

  test('transfer bank: admin menandai lunas (tercatat di aktivitas)', async ({ page }, info) => {
    const buyer = `Transfer ${info.project.name} ${String(info.retry)} ${String(Date.now() % 1_000_000)}`;
    const number = await placeOrder(page, buyer, false, 'Transfer bank');

    await page.goto(`/sites/demo-a/shop/orders?q=${encodeURIComponent(buyer)}`);
    await page.getByTestId('order-list').getByRole('link', { name: number }).click();
    await expect(page.locator('main')).toContainText('Transfer bank');
    await page.getByText('Tandai pesanan ini lunas…').click();
    await page.getByRole('button', { name: `Ya, pesanan ${number} sudah dibayar` }).click();
    await expect(page.getByRole('status')).toContainText('Pesanan ditandai lunas');
    await expect(page.getByTestId('order-status')).toHaveText('Lunas');
    await expect(page.getByText('Tandai pesanan ini lunas…')).toHaveCount(0);
    await expect(page.getByText('Batalkan pesanan ini…')).toHaveCount(0);

    await page.goto('/sites/demo-a/activity');
    await expect(page.locator('main')).toContainText('Menandai pesanan lunas');
  });

  test('pengaturan pembayaran: validasi & tampil di halaman', async ({ page }) => {
    await page.goto('/sites/demo-a/shop');
    await page.getByTestId('payments-link').click();
    await expect(page.locator('h1')).toHaveText('Pembayaran');
    await expect(page.getByTestId('payment-state')).toContainText('transfer bank');
    const form = page.getByTestId('payment-form');
    await expect(form.getByLabel('Bank', { exact: true }).first()).toHaveValue('Bank Contoh');
    // Nomor WhatsApp dikosongkan padahal transfer menyala → ditolak, isian tetap.
    await form.getByLabel('Nomor WhatsApp untuk konfirmasi').fill('');
    await form.getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByRole('alert')).toContainText('Nomor WhatsApp wajib diisi');
    await expect(form.getByLabel('Bank', { exact: true }).first()).toHaveValue('Bank Contoh');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('situs tanpa modul toko & pesanan tak dikenal → 404', async ({ page }) => {
    expect((await page.goto('/sites/demo-b/shop/orders'))?.status()).toBe(404);
    expect((await page.goto('/sites/demo-b/shop/payments'))?.status()).toBe(404);
    expect(
      (await page.goto('/sites/demo-a/shop/orders/00000000-0000-4000-8000-000000000999'))?.status(),
    ).toBe(404);
  });
});
