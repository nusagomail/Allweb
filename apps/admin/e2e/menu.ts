import type { Page } from '@playwright/test';

/**
 * Di HP & tablet menu samping tersembunyi di balik tombol "Buka menu" (popover, ADR 0041).
 * Buka bila tombolnya terlihat; di desktop menu selalu tampil.
 */
export async function openMenu(page: Page): Promise<void> {
  const button = page.getByRole('button', { name: 'Buka menu' });
  if (await button.isVisible()) {
    await button.click();
    await page.locator('#sidebar:popover-open').waitFor();
  }
}
