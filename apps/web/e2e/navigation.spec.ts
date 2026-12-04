import { expect, test } from '@playwright/test';

// Menu dari admin (ADR 0017). Data: seed Demo A (header id & en). Demo B tanpa menu.
test.describe('Menu navigasi situs', () => {
  test('header: item, sub-menu tanpa JavaScript, halaman aktif ditandai', async ({ page }) => {
    await page.goto('/tentang');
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
