import { expect, test, type Page } from '@playwright/test';

// Keranjang → checkout → transfer bank / COD / gateway SIMULASI → status pesanan (ADR 0036,
// 0039). Demo A (seed lokal) menyalakan transfer bank + COD dengan rekening contoh.
// Hanya membeli "Kopi Pesisir" (stok tidak dilacak) supaya tes toko lain yang memeriksa
// angka stok tidak terpengaruh, dan ketiga viewport bisa berjalan paralel.
const B = 'http://situs-b.localhost:4329';

const BUYER = {
  name: 'Sari Wulandari',
  email: 'sari@example.com',
  phone: '0812-3456-7890',
  address: 'Jl. Pantai No. 1, Pangandaran, Jawa Barat',
};

async function addKopi(page: Page, quantity: number, prefix = '') {
  await page.goto(`${prefix}/shop/kopi-pesisir`);
  const form = page.getByTestId('add-to-cart');
  await form.getByLabel(prefix ? 'Quantity' : 'Jumlah').fill(String(quantity));
  await form.getByRole('button').click();
  await expect(page).toHaveURL(new RegExp(`${prefix}/shop/cart$`));
}

async function fillBuyer(page: Page, method: string) {
  await page.getByTestId('to-checkout').click();
  await expect(page).toHaveURL(/\/shop\/checkout$/);
  const form = page.getByTestId('checkout-form');
  await form.getByLabel('Nama lengkap').fill(BUYER.name);
  await form.getByLabel('Email').fill(BUYER.email);
  await form.getByLabel('Nomor telepon/WhatsApp').fill(BUYER.phone);
  await form.getByLabel('Alamat pengiriman').fill(BUYER.address);
  await form.getByRole('radio', { name: method }).check();
  await page.getByTestId('place-order').click();
}

async function checkout(page: Page) {
  await fillBuyer(page, 'Simulasi (uji coba)');
  await expect(page.getByTestId('fake-gateway')).toBeVisible();
}

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe('Toko: keranjang & checkout (gateway simulasi)', () => {
  test('keranjang: tambah, ubah jumlah, hapus; halaman tidak di-cache & noindex', async ({
    page,
  }) => {
    await addKopi(page, 2);
    const res = await page.reload();
    expect(res?.headers()['cache-control']).toBe('private, no-store');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    const line = page.getByTestId('cart-line');
    await expect(line).toHaveCount(1);
    await expect(line).toContainText('Kopi Pesisir 250 g');
    await expect(page.getByTestId('cart-subtotal')).toHaveText('Rp 170.000');
    await noHorizontalScroll(page);

    // Tambah lagi dari halaman produk → digabung pada baris yang sama.
    await addKopi(page, 1);
    await expect(page.getByTestId('cart-subtotal')).toHaveText('Rp 255.000');

    await line.getByLabel('Jumlah').fill('1');
    await line.getByRole('button', { name: 'Perbarui' }).click();
    await expect(page.getByTestId('cart-subtotal')).toHaveText('Rp 85.000');

    await page.getByTestId('cart-line').getByRole('button', { name: /Hapus/ }).click();
    await expect(page.getByTestId('cart-empty')).toBeVisible();
  });

  test('pilihan varian: stok habis tidak bisa dipilih; produk habis tidak bisa dibeli', async ({
    page,
  }) => {
    await page.goto('/shop/kaos-pantai');
    const select = page.getByTestId('add-to-cart').getByLabel('Pilih varian');
    await expect(select.locator('option', { hasText: 'Ukuran S' })).toBeDisabled();
    await expect(select).toHaveValue('demo-a-variant-kaos-pantai-l');
    await page.goto('/shop/tas-anyaman');
    await expect(page.getByTestId('add-to-cart').getByRole('button')).toBeDisabled();
  });

  test('bayar lunas: pesanan tercatat, keranjang dikosongkan', async ({ page }) => {
    await addKopi(page, 2);
    await checkout(page);
    await expect(page.getByTestId('fake-amount')).toHaveText('Rp 170.000');
    await page.getByRole('button', { name: 'Bayar (simulasi)' }).click();

    await expect(page).toHaveURL(/\/shop\/order\/[0-9a-f-]{36}\?t=/);
    await expect(page.getByTestId('order-status')).toHaveText('Lunas');
    await expect(page.getByTestId('order-total')).toHaveText('Rp 170.000');
    await expect(page.getByTestId('order')).toContainText(BUYER.address);
    await expect(page.getByTestId('pay-now')).toHaveCount(0);
    await noHorizontalScroll(page);

    // Token salah → tidak bisa dilihat orang lain.
    const url = new URL(page.url());
    url.searchParams.set('t', 'x'.repeat(43));
    expect((await page.goto(url.href))?.status()).toBe(404);

    await page.goto('/shop/cart');
    await expect(page.getByTestId('cart-empty')).toBeVisible();
  });

  test('transfer bank: rekening & konfirmasi WhatsApp tampil, tanpa halaman gateway', async ({
    page,
  }) => {
    await addKopi(page, 2);
    await page.getByTestId('to-checkout').click();
    const methods = page.getByTestId('payment-methods');
    await expect(methods.getByRole('radio')).toHaveCount(3);
    await expect(methods.getByRole('radio', { name: 'Transfer bank' })).toBeChecked();
    await page.goto('/shop/cart');
    await fillBuyer(page, 'Transfer bank');

    await expect(page).toHaveURL(/\/shop\/order\/[0-9a-f-]{36}\?t=/);
    await expect(page.getByTestId('order-status')).toHaveText('Menunggu pembayaran');
    await expect(page.getByTestId('order-method')).toHaveText('Transfer bank');
    const info = page.getByTestId('payment-instructions');
    await expect(info).toContainText('Transfer Rp 170.000');
    await expect(info.getByTestId('bank-account')).toContainText('123 456 7890');
    await expect(info.getByTestId('bank-account')).toContainText('PT Contoh Demo');
    const number = /Pesanan (\S+)/.exec((await page.locator('h1').textContent()) ?? '')?.[1] ?? '';
    const wa = await page.getByTestId('confirm-whatsapp').getAttribute('href');
    expect(wa).toMatch(/^https:\/\/wa\.me\/6281234567890\?text=/);
    expect(decodeURIComponent(wa ?? '')).toContain(`pesanan ${number} sebesar Rp 170.000`);
    await expect(page.getByTestId('pay-now')).toHaveCount(0);
    await noHorizontalScroll(page);

    await page.goto('/shop/cart');
    await expect(page.getByTestId('cart-empty')).toBeVisible();
  });

  test('COD: catatan bayar tunai & konfirmasi WhatsApp, tanpa rekening', async ({ page }) => {
    await addKopi(page, 1);
    await fillBuyer(page, 'Bayar di tempat (COD)');
    await expect(page.getByTestId('order-method')).toHaveText('Bayar di tempat (COD)');
    const info = page.getByTestId('payment-instructions');
    await expect(info).toContainText('Siapkan Rp 85.000');
    await expect(info.getByTestId('bank-account')).toHaveCount(0);
    expect(
      decodeURIComponent((await page.getByTestId('confirm-whatsapp').getAttribute('href')) ?? ''),
    ).toContain('(bayar di tempat)');
  });

  test('batal di gateway: status dibatalkan, tombol bayar hilang', async ({ page }) => {
    await addKopi(page, 1);
    await checkout(page);
    // Kembali ke halaman status sebelum membayar: tombol "Bayar sekarang" tersedia.
    const gatewayUrl = page.url();
    await page.getByRole('link', { name: 'Kembali ke halaman pesanan' }).click();
    await expect(page.getByTestId('order-status')).toHaveText('Menunggu pembayaran');
    await expect(page.getByTestId('pay-now')).toBeVisible();

    await page.goto(gatewayUrl);
    await page.getByRole('button', { name: 'Batalkan pesanan' }).click();
    await expect(page.getByTestId('order-status')).toHaveText('Dibatalkan');
    await expect(page.getByTestId('pay-now')).toHaveCount(0);
  });

  test('data pembeli tidak valid ditolak server; keranjang kosong tidak bisa checkout', async ({
    page,
  }) => {
    await addKopi(page, 1);
    await page.getByTestId('to-checkout').click();
    // Lewati validasi browser untuk menguji validasi server.
    await page.getByTestId('checkout-form').evaluate((f) => {
      (f as HTMLFormElement).noValidate = true;
    });
    await page.getByTestId('place-order').click();
    await expect(page).toHaveURL(/\/shop\/checkout\?notice=invalid$/);
    // Metode yang tidak tersedia ditolak.
    await page.getByTestId('checkout-form').evaluate((f) => {
      const form = f as HTMLFormElement;
      form.noValidate = true;
      for (const r of form.querySelectorAll<HTMLInputElement>('input[name=method]'))
        r.value = 'paypal';
    });
    await page.getByTestId('place-order').click();
    await expect(page).toHaveURL(/\/shop\/checkout\?notice=invalid$/);
    await expect(page.getByTestId('shop-notice')).toContainText('belum lengkap');

    await page.goto('/shop/cart');
    await page.getByTestId('cart-line').getByRole('button', { name: /Hapus/ }).click();
    await page.goto('/shop/checkout');
    await expect(page.getByTestId('checkout-form')).toHaveCount(0);
  });

  test('bahasa Inggris: keranjang & checkout tetap di /en', async ({ page }) => {
    await addKopi(page, 1, '/en');
    await expect(page.locator('h1')).toHaveText('Cart');
    await expect(page.getByTestId('cart-subtotal')).toHaveText('IDR 85,000');
    await page.getByTestId('to-checkout').click();
    await expect(page).toHaveURL(/\/en\/shop\/checkout$/);
    await expect(page.locator('h1')).toHaveText('Checkout');
  });

  test('situs tanpa modul toko: keranjang & checkout 404', async ({ page }) => {
    expect((await page.goto(`${B}/shop/cart`))?.status()).toBe(404);
    expect((await page.goto(`${B}/shop/checkout`))?.status()).toBe(404);
    // Dari browser (nama *.localhost hanya dikenal browser), origin sama → lolos cek CSRF.
    const status = await page.evaluate(async () => {
      const res = await fetch('/api/shop/cart', {
        method: 'POST',
        body: new URLSearchParams({ action: 'add', variantId: 'x', quantity: '1' }),
        redirect: 'manual',
      });
      return res.status;
    });
    expect(status).toBe(404);
  });

  test('gateway simulasi: referensi asing → 404', async ({ request }) => {
    expect(
      (await request.get('/api/shop/fake-gateway?ref=fake_000000000000000000000000')).status(),
    ).toBe(404);
    expect((await request.get('/api/shop/fake-gateway?ref=<script>')).status()).toBe(404);
  });
});
