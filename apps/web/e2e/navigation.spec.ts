import { expect, test } from '@playwright/test';

import { openMenu } from './menu';

// Menu dari admin (ADR 0017). Data: seed Demo A (header id & en). Demo B tanpa menu.
test.describe('Menu navigasi situs', () => {
  test('header: item, sub-menu tanpa JavaScript, halaman aktif ditandai', async ({ page }) => {
    await page.goto('/tentang');
    await openMenu(page);
    const nav = page.getByTestId('site-nav');
    await expect(nav).toHaveAttribute('aria-label', 'Menu utama');
    await expect(nav.getByRole('link', { name: 'Tentang kami' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    // Sub-menu tertutup sampai dibuka.
    await expect(nav.getByRole('link', { name: 'Tips' })).toBeHidden();
    await nav.locator('summary', { hasText: 'Blog' }).click();
    await expect(nav.getByRole('link', { name: 'Tips' })).toHaveAttribute(
      'href',
      '/blog/category/tips',
    );
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await nav.getByRole('link', { name: 'Tips' }).click();
    await expect(page).toHaveURL(/\/blog\/category\/tips$/);
  });

  test('bahasa Inggris: menu sendiri, alamat diberi /en', async ({ page }) => {
    await page.goto('/en/');
    await openMenu(page);
    const nav = page.getByTestId('site-nav');
    await expect(nav).toHaveAttribute('aria-label', 'Main menu');
    await expect(nav.getByRole('link', { name: 'About us' })).toHaveAttribute(
      'href',
      '/en/tentang',
    );
    await expect(nav.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  });

  test('situs tanpa menu: tidak ada nav kosong', async ({ page }) => {
    await page.goto('http://situs-b.localhost:4329/');
    await expect(page.getByTestId('site-nav')).toHaveCount(0);
    await expect(page.getByTestId('footer-nav')).toHaveCount(0);
  });
});

// Header modern (tugas 22): ☰ di layar sempit (Popover API, tanpa JavaScript), baris biasa di layar lebar.
test.describe('Header: menu ☰, bahasa ID | EN, ikon mode warna', () => {
  test('layar sempit: ☰ membuka & menutup panel; layar lebar: menu langsung tampil', async ({
    page,
  }) => {
    await page.goto('/');
    const button = page.getByTestId('menu-button');
    const panel = page.getByTestId('site-menu');
    const narrow = (page.viewportSize()?.width ?? 0) < 768;
    if (narrow) {
      await expect(button).toBeVisible();
      await expect(button).toHaveAccessibleName('Buka menu');
      await expect(page.getByTestId('site-nav')).toBeHidden();
      await button.click();
      await expect(page.getByTestId('site-nav')).toBeVisible();
      await expect(page.getByTestId('theme-toggle')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(panel).toBeHidden();
      await button.click();
      await panel.getByRole('button', { name: 'Tutup menu' }).click();
      await expect(panel).toBeHidden();
    } else {
      await expect(button).toBeHidden();
      await expect(page.getByTestId('site-nav')).toBeVisible();
      await expect(page.getByTestId('theme-toggle')).toBeVisible();
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('pemilih bahasa ringkas: ID aktif, EN tautan bernama "English"', async ({ page }) => {
    await page.goto('/');
    await openMenu(page);
    const lang = page.getByTestId('lang-switcher');
    await expect(lang).toHaveText(/ID\s*EN/);
    await expect(lang.locator('[aria-current="true"]')).toHaveText('ID');
    await expect(lang.getByRole('link', { name: 'English' })).toHaveText('EN');
  });

  test('mode warna berupa tombol ikon dengan nama yang terbaca', async ({ page }) => {
    await page.goto('/');
    await openMenu(page);
    const toggle = page.getByTestId('theme-toggle');
    for (const name of ['Sistem', 'Terang', 'Gelap']) {
      const btn = toggle.getByRole('button', { name });
      await expect(btn).toBeVisible();
      await expect(btn.locator('svg')).toHaveCount(1);
      const box = await btn.boundingBox();
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(38);
    }
  });
});
