/**
 * Simpan pilihan mode warna admin di cookie, lalu kembali ke halaman asal (tanpa JS).
 * Cek Origin sudah dilakukan middleware untuk semua request non-GET.
 */
import { readFormLimited } from '@allweb/core/security';
import type { APIRoute } from 'astro';

import { safeReturnPath } from '../lib/paths';
import { ADMIN_THEME_COOKIE, parseAdminTheme } from '../lib/theme';

const ONE_YEAR = 60 * 60 * 24 * 365;

export const POST: APIRoute = async ({ request, cookies, redirect, url }) => {
  const form = await readFormLimited(request, 2048);
  const raw = form?.get('theme');
  const theme = parseAdminTheme(typeof raw === 'string' ? raw : null);
  if (theme === 'system') {
    cookies.delete(ADMIN_THEME_COOKIE, { path: '/' });
  } else {
    cookies.set(ADMIN_THEME_COOKIE, theme, {
      path: '/',
      maxAge: ONE_YEAR,
      httpOnly: true,
      sameSite: 'lax',
      secure: url.protocol === 'https:',
    });
  }
  return redirect(safeReturnPath(form?.get('return')), 303);
};
