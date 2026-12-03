/**
 * Redirect 301/302 per situs (tabel `redirects`, dikelola di admin tugas 15).
 * Dicek hanya saat path tidak ditemukan, supaya halaman normal tidak menambah query.
 */
import { redirects, type SiteScope } from '@allweb/db';
import { eq } from 'drizzle-orm';

export interface RedirectTarget {
  location: string;
  status: 301 | 302;
}

/** Tujuan redirect yang aman: path internal atau URL http(s) absolut. */
function safeLocation(to: string): string | null {
  if (/^\/(?!\/)/.test(to)) return to;
  try {
    const url = new URL(to);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Cari redirect untuk path request (lengkap dengan prefix bahasa). Bila tidak ada dan path
 * berakhiran `/` (bukan beranda), arahkan 301 ke versi tanpa garis miring (ADR 0008/0010).
 */
export async function findRedirect(
  scope: SiteScope,
  pathname: string,
  search = '',
): Promise<RedirectTarget | null> {
  const row = await scope.findFirst(redirects, eq(redirects.fromPath, pathname));
  const location = row ? safeLocation(row.toPath) : null;
  if (row && location) return { location, status: row.code === 302 ? 302 : 301 };
  if (pathname.length > 1 && pathname.endsWith('/') && !/^\/[a-z]{2}\/$/.test(pathname)) {
    return { location: `${pathname.replace(/\/+$/, '')}${search}`, status: 301 };
  }
  return null;
}
