/** Path kembali setelah aksi form: hanya path lokal admin (cegah open redirect). */
export function safeReturnPath(value: unknown): string {
  if (typeof value !== 'string') return '/';
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/';
  if (value.length > 512 || Array.from(value).some((c) => c.charCodeAt(0) < 0x20)) return '/';
  return value;
}

export const sitePath = (slug: string, sub = ''): string =>
  `/sites/${encodeURIComponent(slug)}/${sub}`;
