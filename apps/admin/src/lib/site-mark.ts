/**
 * Warna identitas tiap situs di admin (ADR 0041): kotak inisial berwarna di pemilih situs,
 * daftar situs, dan ringkasan, supaya pemilik selalu tahu situs mana yang sedang dikelola.
 * Warnanya dipilih dari palet tetap (kontras teks putih ≥ 4.5:1), ditentukan dari slug.
 */
export const SITE_HUES = 8;

export function siteHue(slug: string): number {
  let h = 1;
  for (const ch of slug) {
    h = Math.imul((h ^ (ch.codePointAt(0) ?? 0)) >>> 0, 0x5bd1e995) >>> 0;
    h = (h ^ (h >>> 15)) >>> 0;
  }
  return h % SITE_HUES;
}

/** Inisial 1–2 huruf dari nama situs ("Situs Demo A" → "SA", "Kopi" → "K"). */
export function siteInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] ?? '?';
  const last = words.length > 1 ? (words.at(-1)?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}
