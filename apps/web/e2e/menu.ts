import { expect, type Page } from '@playwright/test';

/**
 * Di layar sempit (< 48rem) menu, pilihan bahasa, dan mode warna ada di panel ☰ (popover).
 * Buka panelnya kalau tombol ☰ terlihat; di layar lebar tidak melakukan apa-apa.
 */
export async function openMenu(page: Page): Promise<void> {
  const button = page.getByTestId('menu-button');
  if (await button.isVisible()) {
    await button.click();
    await expect(page.getByTestId('site-menu')).toBeVisible();
  }
}
