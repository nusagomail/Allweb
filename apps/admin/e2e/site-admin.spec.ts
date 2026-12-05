import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

import { accessToken } from './auth';

// Navigasi, redirect, dan pengaturan situs (ADR 0017) di Situs Demo B
// (bahasa utama Inggris, host situs-b.localhost). Situs publik lokal: port 4329.
const WEB = 'http://localhost:4329';
const HOST = 'situs-b.localhost:4329';
const publicGet = (request: APIRequestContext, path: string) =>
  request.get(`${WEB}${path}`, { headers: { host: HOST }, maxRedirects: 0 });

const noOverflow = async (page: Page) => {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
};

// Tes paralel per viewport memakai menu yang berbeda supaya tidak saling menimpa.
const MENUS = {
  mobile: { locale: 'id', location: 'header', title: 'Menu atas (header)', home: '/id/' },
  tablet: { locale: 'id', location: 'footer', title: 'Menu bawah (footer)', home: '/id/' },
  desktop: { locale: 'en', location: 'footer', title: 'Menu bawah (footer)', home: '/' },
} as const;

test.describe('Admin situs: navigasi, redirect, pengaturan', () => {
  test.beforeEach(async ({ context }) => {
    await context.setExtraHTTPHeaders({ 'cf-access-jwt-assertion': await accessToken() });
  });

  test('navigasi: tambah item + sub-menu → tampil di situs → kosongkan', async ({
    page,
    request,
  }, info) => {
    const menu = MENUS[info.project.name as keyof typeof MENUS];
    page.on('dialog', (d) => void d.accept());
    await page.goto(`/sites/demo-b/navigation?locale=${menu.locale}`);
    const form = page.getByRole('form', { name: menu.title });
    // Editor menu adalah island: tunggu hidup sebelum diklik (tanpa ini kadang klik hilang).
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);

    // Alamat tidak aman ditolak server.
    await form.getByRole('button', { name: '+ Tambah item' }).click();
    await form.getByLabel('Teks menu').fill('Bahaya');
    await form.getByLabel('Alamat tujuan').fill('javascript:alert(1)');
    await form.getByRole('button', { name: /^Simpan/ }).click();
    await expect(page.getByRole('alert')).toContainText('Item 1 (alamat)');

    const editor = page.getByRole('form', { name: menu.title });
    await editor.getByLabel('Alamat tujuan').fill('/layanan-uji');
    await editor.getByLabel('Teks menu').fill(`Layanan ${info.project.name}`);
    await editor.getByRole('button', { name: /Tambah sub-menu/ }).click();
    await editor.getByLabel('Teks menu').nth(1).fill('Kontak uji');
    await editor.getByLabel('Alamat tujuan').nth(1).fill('/kontak-uji');
    await noOverflow(page);
    await editor.getByRole('button', { name: /^Simpan/ }).click();
    await expect(page.getByRole('status')).toContainText('disimpan');

    const prefix = menu.locale === 'id' ? '/id' : '';
    const html = await (await publicGet(request, menu.home)).text();
    expect(html).toContain(`href="${prefix}/layanan-uji"`);
    expect(html).toContain(`Layanan ${info.project.name}`);
    expect(html).toContain(`href="${prefix}/kontak-uji"`);

    // Kosongkan lagi.
    const saved = page.getByRole('form', { name: menu.title });
    await saved.getByRole('button', { name: /^Hapus Layanan/ }).click();
    await saved.getByRole('button', { name: /^Simpan/ }).click();
    await expect(page.getByRole('status')).toContainText('disimpan');
    expect(await (await publicGet(request, menu.home)).text()).not.toContain(
      `Layanan ${info.project.name}`,
    );
  });

  test('redirect: tambah → berlaku di situs → ganda/putaran ditolak → hapus', async ({
    page,
    request,
  }, info) => {
    const from = `/lama-${info.project.name}-${String(Date.now() % 1_000_000)}`;
    await page.goto('/sites/demo-b/redirects');
    await page.getByLabel('Alamat lama').fill(from);
    await page.getByLabel('Alamat baru').fill(`${from}-baru`);
    await page.getByRole('button', { name: 'Tambah redirect' }).click();
    await expect(page.getByRole('status')).toHaveText('Redirect ditambahkan.');
    await noOverflow(page);

    const res = await publicGet(request, from);
    expect(res.status()).toBe(301);
    expect(res.headers()['location']).toBe(`${from}-baru`);

    await page.getByLabel('Alamat lama').fill(`${from}/`);
    await page.getByLabel('Alamat baru').fill('/');
    await page.getByRole('button', { name: 'Tambah redirect' }).click();
    await expect(page.getByRole('alert')).toContainText('sudah punya redirect');
    await page.getByLabel('Alamat lama').fill(`${from}-baru`);
    await page.getByLabel('Alamat baru').fill(from);
    await page.getByRole('button', { name: 'Tambah redirect' }).click();
    await expect(page.getByRole('alert')).toContainText('putaran');

    const row = page.locator(`[data-from="${from}"]`);
    await row.getByText('Hapus', { exact: true }).click();
    await row.getByRole('button', { name: 'Ya, hapus' }).click();
    await expect(page.getByRole('status')).toHaveText('Redirect dihapus.');
    expect((await publicGet(request, from)).status()).toBe(404);

    await page.goto('/sites/demo-b/activity');
    await expect(page.getByTestId('activity')).toContainText('Menambah redirect');
  });

  test('pengaturan: isian salah ditolak tanpa mengubah apa pun', async ({ page }) => {
    await page.goto('/sites/demo-b/settings');
    await noOverflow(page);
    const languages = page.getByRole('form', { name: 'Bahasa' });
    await languages.getByRole('checkbox', { name: 'Bahasa Inggris' }).uncheck();
    await languages.getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByRole('alert')).toContainText('Bahasa utama harus termasuk');
    // Isian dari form yang gagal tetap terlihat.
    await expect(
      page.getByRole('form', { name: 'Bahasa' }).getByRole('checkbox', { name: 'Bahasa Inggris' }),
    ).not.toBeChecked();

    const contact = page.getByRole('form', { name: 'Formulir kontak' });
    await contact.evaluate((f) => {
      (f as HTMLFormElement).noValidate = true;
    });
    await contact.getByLabel('Email penerima pemberitahuan').fill('bukan-email');
    await contact.getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByRole('alert')).toContainText('Email penerima');

    await page.goto('/sites/demo-b/settings');
    await expect(
      page.getByRole('form', { name: 'Bahasa' }).getByRole('checkbox', { name: 'Bahasa Inggris' }),
    ).toBeChecked();
  });

  test('pengaturan: ubah nama & SEO → tampil di situs → kembalikan', async ({
    page,
    request,
  }, info) => {
    // Mengubah data situs bersama: cukup di satu viewport.
    test.skip(info.project.name !== 'desktop', 'hanya desktop');
    test.setTimeout(90_000);
    const general = () => page.getByRole('form', { name: 'Umum' });
    await page.goto('/sites/demo-b/settings');
    await general().getByLabel('Nama situs').fill('Situs Demo B (uji)');
    await general().getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByRole('status')).toContainText('“Umum” disimpan');

    const seo = page.getByRole('form', { name: 'SEO & mesin pencari' });
    await seo.getByLabel('Deskripsi situs (Bahasa Inggris)').fill('Deskripsi uji otomatis.');
    await seo.getByRole('radio', { name: /Blokir semua robot AI/ }).check();
    await seo.getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByRole('status')).toContainText('disimpan');
    await expect(
      page.getByRole('form', { name: 'SEO & mesin pencari' }).getByRole('radio', {
        name: /Blokir semua robot AI/,
      }),
    ).toBeChecked();

    // Situs publik menyimpan data situs di memori ±30 detik.
    await expect
      .poll(async () => (await publicGet(request, '/')).text(), { timeout: 60_000 })
      .toContain('Situs Demo B (uji)');
    const html = await (await publicGet(request, '/')).text();
    expect(html).toContain('Deskripsi uji otomatis.');

    // Kembalikan.
    await general().getByLabel('Nama situs').fill('Situs Demo B');
    await general().getByRole('button', { name: 'Simpan' }).click();
    const reset = page.getByRole('form', { name: 'SEO & mesin pencari' });
    await reset.getByLabel('Deskripsi situs (Bahasa Inggris)').fill('');
    await reset.getByRole('radio', { name: /Selektif/ }).check();
    await reset.getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByRole('status')).toContainText('disimpan');
  });
});
