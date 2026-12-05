import { expect, test, type Page } from '@playwright/test';

// Gerak & transisi (ADR 0025): CSS saja, mati bila "kurangi gerakan".

const animationOf = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => getComputedStyle(el).animationName);

test.describe('Animasi & transisi', () => {
  test('bagian beranimasi: efek saat digulir, konten tetap terbaca', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    const block = page.locator('[data-block="animated_section"]');
    await expect(block.getByRole('heading', { name: 'Bergerak secukupnya' })).toBeAttached();
    expect(await animationOf(page, '[data-block="animated_section"] .copy')).toBe('reveal-fade-up');
    expect(await animationOf(page, '[data-block="animated_section"] .points > li')).toBe(
      'reveal-fade-up',
    );
    // Setelah digulir ke tengah layar, konten tampil penuh.
    await block.locator('.points').scrollIntoViewIfNeeded();
    await page.evaluate(() => {
      window.scrollBy(0, window.innerHeight / 3);
    });
    await expect
      .poll(() =>
        page
          .locator('[data-block="animated_section"] .copy')
          .evaluate((el) => Number(getComputedStyle(el).opacity)),
      )
      .toBe(1);
  });

  test('"kurangi gerakan": tidak ada animasi sama sekali', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    expect(await animationOf(page, '[data-block="animated_section"] .copy')).toBe('none');
    expect(await animationOf(page, '[data-block="animated_section"] .points > li')).toBe('none');
    const opacity = await page
      .locator('[data-block="animated_section"] .copy')
      .evaluate((el) => getComputedStyle(el).opacity);
    expect(opacity).toBe('1');
  });

  test('transisi antar halaman: header diberi nama view transition (dua tema)', async ({
    page,
  }) => {
    await page.goto('/');
    expect(
      await page
        .locator('header.vt-header')
        .evaluate((el) => getComputedStyle(el).viewTransitionName),
    ).toBe('site-header');
    // Aturan @view-transition hanya di dalam media query no-preference.
    const hasRule = await page.evaluate(() =>
      [...document.styleSheets].some((sheet) =>
        [...sheet.cssRules].some((r) => r.cssText.includes('@view-transition')),
      ),
    );
    expect(hasRule).toBe(true);

    await page.goto('http://situs-b.localhost:4329/');
    expect(
      await page
        .locator('header.vt-header')
        .evaluate((el) => getComputedStyle(el).viewTransitionName),
    ).toBe('site-header');
  });
});
