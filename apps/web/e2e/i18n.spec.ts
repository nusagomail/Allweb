import { expect, test } from '@playwright/test';

import { openMenu } from './menu';

// Seed lokal: Demo A (localhost) default id + en; Demo B (situs-b.localhost) default en + id.
const B = 'http://situs-b.localhost:4329';

test.describe('i18n: / = bahasa default situs, /<kode>/ = bahasa lain', () => {
  test('Demo A: / berbahasa Indonesia, /en/ berbahasa Inggris', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'id');
    await expect(page.locator('h1')).toHaveText('Situs cepat, rapi, dan mudah dikelola');

    await openMenu(page);
    await page.getByTestId('lang-switcher').getByRole('link', { name: 'English' }).click();
    await expect(page).toHaveURL(/\/en\/$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('h1')).toHaveText('Fast, tidy, easy-to-manage sites');
    await expect(page.getByTestId('site-name')).toHaveText('Situs Demo A');
  });

  test('Demo B (default en): / Inggris, /id/ Indonesia', async ({ page }) => {
    await page.goto(`${B}/`);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('h1')).toHaveText('Welcome to Demo B');
    await page.goto(`${B}/id/`);
    await expect(page.locator('html')).toHaveAttribute('lang', 'id');
    await expect(page.locator('h1')).toHaveText('Selamat datang di Demo B');
  });

  test('prefix bahasa default dialihkan 301 ke URL tanpa prefix', async ({ page }) => {
    const res = await page.goto('/id/?x=1');
    expect(page.url()).toMatch(/:4329\/\?x=1$/);
    expect((await res?.request().redirectedFrom()?.response())?.status()).toBe(301);
  });

  test('/en tanpa garis miring dialihkan ke /en/', async ({ page }) => {
    await page.goto('/en');
    await expect(page).toHaveURL(/\/en\/$/);
  });

  test('halaman tak dikenal → 404 dalam bahasa yang benar', async ({ page }) => {
    const id = await page.goto('/tidak-ada');
    expect(id?.status()).toBe(404);
    await expect(page.getByTestId('not-found')).toHaveText('Halaman tidak ditemukan');

    const en = await page.goto('/en/missing');
    expect(en?.status()).toBe(404);
    await expect(page.getByTestId('not-found')).toHaveText('Page not found');

    // Bahasa yang tidak dikenal bukan bahasa: path biasa → 404.
    expect((await page.goto('/fr/'))?.status()).toBe(404);
  });
});
