/**
 * Redirect 301/302 per situs (tabel `redirects`, dikelola di admin tugas 15).
 * Dicek hanya saat path tidak ditemukan, supaya halaman normal tidak menambah query.
 */
import { redirectInputSchema, redirects, type SiteScope } from '@allweb/db';
import { asc, eq } from 'drizzle-orm';

import { failure, zodIssues, type ValidationResult } from './editing';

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

// ---- Kelola redirect dari admin (ADR 0017) --------------------------------------

export type Redirect = typeof redirects.$inferSelect;

export async function listRedirects(scope: SiteScope): Promise<Redirect[]> {
  return scope.findMany(redirects, undefined, { orderBy: [asc(redirects.fromPath)] });
}

/** Path asal dicocokkan persis dengan path request: tanpa `?`/`#`, tanpa `/` di akhir. */
const normalizeFrom = (path: string): string =>
  path.length > 1 ? path.replace(/\/+$/, '') || '/' : path;

const internalPath = (to: string): string | null =>
  /^\/(?!\/)/.test(to) ? normalizeFrom(to.replace(/[?#].*$/, '')) : null;

/**
 * Tambah redirect. Ditolak bila: input tidak valid, path asal beranda atau mengandung
 * `?`/`#`, path asal sudah punya redirect, atau membentuk lingkaran (A→B→A).
 */
export async function createRedirect(
  scope: SiteScope,
  input: unknown,
): Promise<ValidationResult<Redirect>> {
  const parsed = redirectInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
  const fromPath = normalizeFrom(parsed.data.fromPath);
  const { toPath, code } = parsed.data;
  if (/[?#]/.test(fromPath)) return failure('Alamat lama tidak boleh berisi ? atau #', 'fromPath');
  if (fromPath === '/' || /^\/[a-z]{2}$/.test(fromPath))
    return failure('Beranda tidak bisa dialihkan', 'fromPath');
  if (internalPath(toPath) === fromPath) return failure('Redirect ke dirinya sendiri', 'toPath');

  const existing = await listRedirects(scope);
  if (existing.some((r) => r.fromPath === fromPath))
    return failure('Alamat lama ini sudah punya redirect', 'fromPath');
  const next = new Map(existing.map((r) => [r.fromPath, r.toPath]));
  let hop = internalPath(toPath);
  for (let i = 0; hop !== null && i < 50; i++) {
    if (hop === fromPath)
      return failure('Redirect ini membuat putaran (alamat saling mengalihkan)', 'toPath');
    const to = next.get(hop);
    hop = to === undefined ? null : internalPath(to);
  }

  const [row] = await scope.insert(redirects, {
    id: crypto.randomUUID(),
    fromPath,
    toPath,
    code,
  });
  return row ? { ok: true, value: row } : failure('Gagal menyimpan redirect');
}

export async function deleteRedirect(scope: SiteScope, id: string): Promise<Redirect | null> {
  const [row] = await scope.delete(redirects, eq(redirects.id, id));
  return row ?? null;
}
